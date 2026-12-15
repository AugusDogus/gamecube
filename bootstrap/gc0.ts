// Stage 0: the bootstrap gamecube compiler, written in TypeScript.
//
// It exists only to compile compiler/gamecube.gamecube the very first time
// (see ../bootstrap.sh). After that, gamecube compiles itself. It must behave
// exactly like the self-hosted compiler: same C out, same errors, same order.
//
// Usage: bun bootstrap/gc0.ts path/to/gamecube.gamecube > gamecube.c

export const SOUNDS = ["GameCube", "game cube", "dolphin"] as const;
export type Sound = (typeof SOUNDS)[number];

/** The whole instruction set: two sounds, then Nintendo. Each becomes one C macro. */
export const INSTRUCTIONS = {
  "GameCube GameCube": "R", // move right
  "GameCube game cube": "L", // move left
  "GameCube dolphin": "I", // add 1
  "game cube GameCube": "D", // subtract 1
  "game cube game cube": "O", // print
  "game cube dolphin": "G", // read
  "dolphin GameCube": "B", // loop
  "dolphin game cube": "E", // end loop
  "dolphin dolphin": "Z", // set to 0
} as const satisfies Record<`${Sound} ${Sound}`, string>;

// Kept short: the self-hosted compiler prints every byte of this by hand.
export const PRELUDE = `#include <stdio.h>
#include <stdlib.h>
unsigned char m[25165824];size_t p;
void x(void){fflush(stdout);fputs("\\nThe Memory Card in Slot A is corrupted: the pointer swam outside the 24 MB of RAM.\\n",stderr);exit(1);}
#define R if(++p>=sizeof m)x();
#define L if(p--==0)x();
#define I ++m[p];
#define D --m[p];
#define O putchar(m[p]);
#define G {int c=getchar();m[p]=c==EOF?0:c;}
#define B while(m[p]){
#define E }
#define Z m[p]=0;
int main(void){
`;

export const EPILOGUE = "return 0;\n}\n";
export const HEADER = "An error has occurred.";
export const BOOKLET = "Turn the power off and refer to the gc Instruction Booklet (README.md).";
const FILE = "gamecube.gamecube";

type Pos = { line: number; col: number };
type Tok = { word: Sound | "Nintendo"; pos: Pos };
type Parser =
  | { at: "opening" }
  | { at: "first" }
  | { at: "second"; a: Sound; aPos: Pos }
  | { at: "seal"; a: Sound; b: Sound; bPos: Pos };

export type GcError = { where: string; message: string; fix: string };
export type Result<T> = { ok: true; value: T } | { ok: false; error: GcError };

const at = (pos: Pos) => `${FILE}:${pos.line}:${pos.col}`;
const fail = (where: string, message: string, fix: string): Result<never> => ({ ok: false, error: { where, message, fix } });

export const formatError = (e: GcError) => `${HEADER}\n${e.where}: ${e.message}\n${e.fix}\n${BOOKLET}\n`;

/** Whitespace-separated words with 1-based positions. Bytes, not characters, like the self-hosted compiler. */
function* words(text: string): Generator<{ text: string; pos: Pos }> {
  const lines = text.split("\n");
  for (const [i, line] of lines.entries()) {
    for (const m of line.matchAll(/[^\t\v\f\r ]+/g)) {
      yield { text: m[0], pos: { line: i + 1, col: m.index + 1 } };
    }
  }
}

const isWholeWord = (text: string): text is "GameCube" | "dolphin" | "Nintendo" =>
  text === "GameCube" || text === "dolphin" || text === "Nintendo";

/** Compile latin1-decoded gamecube source to C. Reports the first error in source order. */
export function compile(source: string): Result<string> {
  // The self-hosted compiler reads byte 0 as the end of the disc, so we do too.
  const text = source.split("\0")[0] ?? "";
  const body: string[] = [];
  const loops = { depth: 0, underflow: false };
  let parser: Parser = { at: "opening" };
  let pendingGame: Pos | undefined;

  const feed = (parser: Parser, tok: Tok): Result<Parser> => {
    switch (parser.at) {
      case "opening":
        if (tok.word !== "Nintendo") {
          return fail(at(tok.pos), `the program started with "${tok.word}" instead of "Nintendo".`, `Put "Nintendo" at the very top. Every disc has to say hi first.`);
        }
        return { ok: true, value: { at: "first" } };
      case "first":
        if (tok.word === "Nintendo") {
          return fail(at(tok.pos), `found a "Nintendo" where an instruction should start.`, `Too much Nintendo. Each instruction is two words, then one Nintendo.`);
        }
        return { ok: true, value: { at: "second", a: tok.word, aPos: tok.pos } };
      case "second":
        if (tok.word === "Nintendo") {
          return fail(at(tok.pos), `"${parser.a}" was followed by "Nintendo" too early.`, `Instructions are two words long, then Nintendo. You only gave one.`);
        }
        return { ok: true, value: { at: "seal", a: parser.a, b: tok.word, bPos: tok.pos } };
      case "seal": {
        if (tok.word !== "Nintendo") {
          return fail(at(tok.pos), `missing "Nintendo" after "${parser.a} ${parser.b}".`, `Every instruction must end with Nintendo. It's the semicolon of quality.`);
        }
        const letter = INSTRUCTIONS[`${parser.a} ${parser.b}`];
        if (letter === "B") loops.depth++;
        if (letter === "E" && !loops.underflow) {
          if (loops.depth === 0) loops.underflow = true;
          else loops.depth--;
        }
        body.push(`${letter}\n`);
        return { ok: true, value: { at: "first" } };
      }
    }
  };

  for (const w of words(text)) {
    let tok: Tok;
    if (w.text === "cube") {
      if (pendingGame === undefined) {
        return fail(at(w.pos), `"cube" showed up without a "game" in front of it.`, `Write "game cube". A lonely cube is not a word here.`);
      }
      tok = { word: "game cube", pos: pendingGame };
      pendingGame = undefined;
    } else if (pendingGame !== undefined) {
      return fail(at(pendingGame), `"game" was not followed by "cube".`, `A game without a cube is just a game. Write "game cube".`);
    } else if (w.text === "game") {
      pendingGame = w.pos;
      continue;
    } else if (isWholeWord(w.text)) {
      tok = { word: w.text, pos: w.pos };
    } else {
      return fail(at(w.pos), `found "${w.text}", which is not a word in gamecube.`, `The only words are: GameCube, game cube, dolphin, Nintendo. Capitalization matters.`);
    }
    const fed = feed(parser, tok);
    if (!fed.ok) return fed;
    parser = fed.value;
  }

  if (pendingGame !== undefined) {
    return fail(at(pendingGame), `"game" was not followed by "cube".`, `A game without a cube is just a game. Write "game cube".`);
  }
  switch (parser.at) {
    case "opening":
      return fail(FILE, "the disc is blank.", `Every program starts with "Nintendo". Even an empty one.`);
    case "second":
      return fail(at(parser.aPos), `"${parser.a}" is half an instruction and the file ended.`, `Instructions are two words long. Add one more word and a Nintendo.`);
    case "seal":
      return fail(at(parser.bPos), `missing "Nintendo" after "${parser.a} ${parser.b}".`, `Every instruction must end with Nintendo. It's the semicolon of quality.`);
    case "first":
      break;
  }
  if (loops.underflow) {
    return fail(FILE, `a "dolphin game cube" closed a loop that never opened.`, `Every "dolphin game cube" needs a "dolphin GameCube" before it.`);
  }
  if (loops.depth > 0) {
    return fail(FILE, `${loops.depth} "dolphin GameCube" loop(s) never closed.`, `Add a matching "dolphin game cube Nintendo" for each one.`);
  }
  return { ok: true, value: PRELUDE + body.join("") + EPILOGUE };
}

if (import.meta.main) {
  const [path, ...extra] = process.argv.slice(2);
  if (path === undefined || extra.length > 0) {
    process.stderr.write("usage: bun bootstrap/gc0.ts path/to/gamecube.gamecube > gamecube.c\n");
    process.exit(2);
  }
  const source = Buffer.from(await Bun.file(path).arrayBuffer()).toString("latin1");
  const result = compile(source);
  if (!result.ok) {
    process.stderr.write(Buffer.from(formatError(result.error), "latin1"));
    process.exit(1);
  }
  process.stdout.write(result.value);
}
