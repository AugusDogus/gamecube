#!/bin/sh
# bootstrap: build the self-hosted gamecube compiler.
#
# Stage 0: bootstrap/gc0.ts (TypeScript) compiles compiler/gamecube.gamecube.
# Stage 1: that binary compiles compiler/gamecube.gamecube, i.e. itself.
# Stage 2: the self-compiled binary compiles itself again.
# All three must write byte-identical C. The stage 2 binary becomes compiler/gamecube.
set -eu
cd "$(dirname "$0")"
src=compiler/gamecube.gamecube
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

stage() { printf '\n== %s\n' "$*"; }
same() {
  cmp -s "$1" "$2" || {
    printf 'bootstrap: %s and %s differ, so the compiler does not reproduce itself.\n' "$1" "$2" >&2
    printf 'compiler/gamecube was left unchanged. Compare them with: diff %s %s\n' "$1" "$2" >&2
    trap - EXIT
    exit 1
  }
}

stage "Stage 0: TypeScript compiles the gamecube compiler"
bun bootstrap/gc0.ts "$src" > "$work/stage0.c"
cc -O0 -o "$work/stage1" "$work/stage0.c" # -O0 builds fast, and stage 1 only runs once

stage "Stage 1: the gamecube compiler compiles itself"
"$work/stage1" < "$src" > "$work/stage1.c"
same "$work/stage0.c" "$work/stage1.c"
echo "C output matches stage 0. Burning the real compiler (cc -O1, about a minute)..."
cc -O1 -o "$work/stage2" "$work/stage1.c"

stage "Stage 2: the self-compiled compiler compiles itself again"
"$work/stage2" < "$src" > "$work/stage2.c"
same "$work/stage1.c" "$work/stage2.c"

mv "$work/stage2" compiler/gamecube
stage "Nintendo! compiler/gamecube is self-hosted. TypeScript is no longer needed."
