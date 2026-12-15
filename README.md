<h1 align="center">gamecube</h1>

<p align="center">A programming language with four words. Its compiler is written in gamecube.</p>

<p align="center"><img src="logo.png" width="480" alt="A gamecube program shaped like the Nintendo GameCube logo"></p>

<p align="center"><sub>The logo is a real program, <a href="examples/logo/gamecube.gamecube">examples/logo</a>. It prints <code>gamecube</code>.</sub></p>

## Rules

1. The file is named `gamecube.gamecube`.
2. It starts with `Nintendo`.
3. The only words are `GameCube`, `game cube`, `dolphin` and `Nintendo`.
4. Every instruction is two words and a `Nintendo`.

| Instruction                    | brainf\*\*k |
| ------------------------------ | ----------- |
| `GameCube GameCube Nintendo`   | `>`         |
| `GameCube game cube Nintendo`  | `<`         |
| `GameCube dolphin Nintendo`    | `+`         |
| `game cube GameCube Nintendo`  | `-`         |
| `game cube game cube Nintendo` | `.`         |
| `game cube dolphin Nintendo`   | `,`         |
| `dolphin GameCube Nintendo`    | `[`         |
| `dolphin game cube Nintendo`   | `]`         |
| `dolphin dolphin Nintendo`     | `[-]`       |

You get 24 MB of RAM. Leave it and your Memory Card is corrupted.

## Build

```sh
./bootstrap.sh                               # needs bun and cc, about 30 seconds
./gc --run examples/hello/gamecube.gamecube  # Hello World!
```

`gc` compiles gamecube to C, then hands it to `cc`. The compiler, [`compiler/gamecube.gamecube`](compiler/gamecube.gamecube), is about 46,000 instructions written by hand. `bootstrap/gc0.ts` builds it once, then it has to compile itself to the same C twice. `bun test` checks both compilers agree byte for byte.

More programs are in [`examples/`](examples).
