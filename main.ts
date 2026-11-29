// EMBERYARD hand-in: copies game/ and screenshots/ from this repository into
// the output directory and writes output/dossier.json with buildDossier from
// vendor/makefun-game.ts.
//
// Node 22+, standard library only, no build step, no install. The repository
// root is derived from import.meta.url: the grader runs this program in a
// fresh container with a read-only repo mount and cwd=/, so process.cwd()
// must never be used to locate the repository. Outside the grader, the env
// var MAKEFUN_OUTPUT_DIR stands in for /output (default /output).
//
// The copy is deterministic: directory entries are copied in code-unit path
// order, so two runs write byte-identical output. buildDossier runs against
// the copied output directory, so dossier.json is byte for byte what the
// gate rebuilds from the same files.

import { copyFileSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The repository root: the directory holding this file, wherever the
// process was started from and however the repo is mounted.
const repoRoot: string = dirname(fileURLToPath(import.meta.url));

// The output directory: /output under the grader, MAKEFUN_OUTPUT_DIR outside it.
const outputDir: string = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps for this bounty (RULES.txt: game/ at most 993 entries and
// 48 MiB, paths at most 1000 bytes; screenshots at most 4, each at most
// 256 KiB; the dossier text at most 163840 bytes).
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Code-unit order, the same on every machine (localeCompare is not). */
function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Copy a directory tree in sorted order. Directories are created before
 * their contents, entries are visited in code-unit name order, and anything
 * that is not a plain file or directory (a symlink, a socket) is refused:
 * game/ and screenshots/ hold plain files and directories only.
 */
function copyTreeSorted(srcDir: string, dstDir: string): void {
  mkdirSync(dstDir, { recursive: true });
  const entries = readdirSync(srcDir, { withFileTypes: true }).sort((a, b) => byCodeUnit(a.name, b.name));
  for (const entry of entries) {
    const src = join(srcDir, entry.name);
    const dst = join(dstDir, entry.name);
    const st = lstatSync(src);
    if (st.isDirectory()) {
      copyTreeSorted(src, dst);
    } else if (st.isFile()) {
      copyFileSync(src, dst);
    } else {
      throw new Error(`copyTreeSorted: ${src}: not a plain file or directory`);
    }
  }
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });

  // Start from a clean output: a previous run's game/, screenshots/ or
  // dossier.json must not leak into this one. Only these three known paths
  // inside the output directory are removed, never the directory itself.
  rmSync(join(outputDir, 'game'), { recursive: true, force: true });
  rmSync(join(outputDir, 'screenshots'), { recursive: true, force: true });
  rmSync(join(outputDir, 'dossier.json'), { force: true });

  copyTreeSorted(join(repoRoot, 'game'), join(outputDir, 'game'));
  copyTreeSorted(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));

  const dossier: Uint8Array = buildDossier(outputDir, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
}

main();
