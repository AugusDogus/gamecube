import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const COMPILER = join(ROOT, "compiler", "gamecube");
const SOURCE = join(ROOT, "compiler", "gamecube.gamecube");
const MARKER = "An error has occurred.\n";

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  for (const example of ["hello", "fizzbuzz", "logo"]) rmSync(join(ROOT, "examples", example, "gamecube"), { force: true });
});

beforeAll(() => {
  if (!existsSync(COMPILER)) throw new Error(`${COMPILER} is missing. Run ./bootstrap.sh first, then rerun the tests.`);
});

const disc = (source: string | Buffer): string => {
  const dir = mkdtempSync(join(tmpdir(), "gc-test-"));
  dirs.push(dir);
  const path = join(dir, "gamecube.gamecube");
  writeFileSync(path, source);
  return path;
};

/** Stage 0 (TypeScript): C on stdout, or the error on stderr. */
const stage0 = (path: string) => {
  const r = Bun.spawnSync(["bun", join(ROOT, "bootstrap", "gc0.ts"), path]);
  return r.exitCode === 0 ? { c: r.stdout.toString("latin1") } : { error: r.stderr.toString("latin1") };
};

/** The self-hosted compiler: C on stdout, with any error appended from the marker line on. */
const selfHosted = (path: string) => {
  const out = Bun.spawnSync([COMPILER], { stdin: Bun.file(path) }).stdout.toString("latin1");
  const at = out.startsWith(MARKER) ? 0 : out.indexOf(`\n${MARKER}`);
  return at === -1 ? { c: out } : { error: out.slice(at === 0 ? 0 : at + 1) };
};

const VALID: Record<string, string> = {
  "empty program": "Nintendo",
  "every instruction": [
    "Nintendo",
    "GameCube GameCube Nintendo GameCube game cube Nintendo GameCube dolphin Nintendo",
    "game cube GameCube Nintendo game cube game cube Nintendo game cube dolphin Nintendo",
    "dolphin GameCube Nintendo dolphin dolphin Nintendo dolphin game cube Nintendo",
  ].join("\n"),
  "game and cube on different lines": "Nintendo\ngame\n\n   cube GameCube Nintendo",
  "CRLF and tabs": "Nintendo\r\n\tGameCube\tdolphin\vNintendo\f\r\n",
  "nested loops": "Nintendo dolphin GameCube Nintendo dolphin GameCube Nintendo dolphin game cube Nintendo dolphin game cube Nintendo",
};

const ERRORS: Record<string, string | Buffer> = {
  "blank disc": "",
  "only whitespace": "  \n\t\n",
  "missing opening Nintendo": "GameCube dolphin Nintendo",
  "opens with game cube": "\n  game cube Nintendo",
  "opening error beats a later bad word": "GameCube banana",
  "too much Nintendo": "Nintendo Nintendo",
  "Nintendo too early": "Nintendo GameCube Nintendo",
  "missing seal": "Nintendo GameCube dolphin dolphin",
  "missing seal at end": "Nintendo\nGameCube\n   dolphin",
  "half instruction": "Nintendo\n  dolphin",
  "game at end": "Nintendo game",
  "game then another word": "Nintendo game dolphin",
  "game then a bad word": "Nintendo game banana",
  "game then cubed": "Nintendo game cubed",
  "lonely cube": "Nintendo   cube",
  "bad word": "Nintendo GameCube banana Nintendo",
  "bad word that starts like a real one": "Nintendo Gam",
  "real word with extra letters": "Nintendo GameCubes",
  "gamecube in one word": "Nintendo gamecube",
  "cubed": "Nintendo\n\n   cubed",
  "lowercase nintendo": "nintendo",
  "non-ASCII word": Buffer.from("Nintendo ゲーム", "utf8"),
  "bad word at end of disc": "Nintendo dolphinX",
  "loop closed but never opened": "Nintendo dolphin game cube Nintendo",
  "syntax error beats a loop error": "Nintendo dolphin game cube Nintendo GameCube",
  "two loops never closed": "Nintendo dolphin GameCube Nintendo dolphin GameCube Nintendo",
  "twelve loops never closed": `Nintendo ${"dolphin GameCube Nintendo ".repeat(12)}`,
  "big line and column numbers": `Nintendo${"\n".repeat(1234)}${" ".repeat(105)}banana`,
};

describe("self-hosted compiler agrees with stage 0", () => {
  for (const [name, source] of Object.entries(VALID)) {
    test(`valid: ${name}`, () => {
      const path = disc(source);
      const expected = stage0(path);
      expect(expected.c).toBeDefined();
      expect(selfHosted(path)).toEqual(expected);
    });
  }

  for (const [name, source] of Object.entries(ERRORS)) {
    test(`error: ${name}`, () => {
      const path = disc(source);
      const expected = stage0(path);
      expect(expected.error).toBeDefined();
      expect(selfHosted(path)).toEqual(expected);
    });
  }

  test("compiles itself to the same C as stage 0", () => {
    expect(selfHosted(SOURCE)).toEqual(stage0(SOURCE));
  });
});

describe("gc driver", () => {
  const gc = (...args: string[]) => Bun.spawnSync([join(ROOT, "gc"), ...args], { stdin: "pipe" });

  test("runs hello world", () => {
    const r = gc("--run", join(ROOT, "examples", "hello", "gamecube.gamecube"));
    expect(r.stdout.toString()).toBe("Hello World!\n");
  });

  test("runs fizzbuzz", () => {
    const r = gc("--run", join(ROOT, "examples", "fizzbuzz", "gamecube.gamecube"));
    const fizzbuzz = (n: number) => (n % 15 === 0 ? "FizzBuzz" : n % 3 === 0 ? "Fizz" : n % 5 === 0 ? "Buzz" : `${n}`);
    expect(r.stdout.toString()).toBe(Array.from({ length: 100 }, (_, i) => `${fizzbuzz(i + 1)}\n`).join(""));
  });

  test("the logo says gamecube", () => {
    const r = gc("--run", join(ROOT, "examples", "logo", "gamecube.gamecube"));
    expect(r.stdout.toString()).toBe("gamecube\n");
  });

  test("reports compile errors on stderr", () => {
    const path = disc("Nintendo banana");
    const r = gc(path);
    expect(r.exitCode).toBe(1);
    expect(r.stderr.toString()).toBe(stage0(path).error ?? "");
  });

  test("rejects other file names", () => {
    const r = gc("hello.gc");
    expect(r.exitCode).toBe(1);
    expect(r.stderr.toString()).toContain("Disc Read Error");
  });

  test("pointer swimming off the tape corrupts the memory card", () => {
    const r = gc("--run", disc("Nintendo GameCube game cube Nintendo"));
    expect(r.stderr.toString()).toContain("The Memory Card in Slot A is corrupted");
  });
});
