// Tumbleworks — physics sandbox entrypoint.
//
// This script stages the finished game into the grading output folder and
// then asks the vendor helper to assemble the submission dossier from what
// was staged. It is deliberately small: gather, copy, check, dossier, done.
//
// Run from the repository root, e.g. `node main.ts`. The destination is
// /output unless MAKEFUN_OUTPUT_DIR points somewhere else (handy for a
// local dry run, where it stands in for /output).

import { buildDossier } from "./vendor/makefun-game.ts";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function die(message: string): never {
  console.error(`[main] FATAL: ${message}`);
  process.exit(1);
}

function countFilesIn(dir: string): number {
  // Counts regular files directly inside `dir` (no recursion: screenshots
  // live flat in their folder). Missing folder means zero, not an exception.
  if (!existsSync(dir)) {
    return 0;
  }
  let total = 0;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isFile()) {
      total += 1;
    }
  }
  return total;
}

type CopyTally = { files: number; bytes: number };

// Walks `from` depth-first, visiting entries in sorted order so the copy is
// deterministic, and mirrors every file byte-for-byte into `to`. Folders are
// recreated as needed; nothing is transformed along the way.
function mirrorTree(from: string, to: string, tally: CopyTally): void {
  mkdirSync(to, { recursive: true });
  const entries = readdirSync(from).sort();
  for (const name of entries) {
    const src = join(from, name);
    const dst = join(to, name);
    const info = statSync(src);
    if (info.isDirectory()) {
      mirrorTree(src, dst, tally);
    } else if (info.isFile()) {
      copyFileSync(src, dst);
      tally.files += 1;
      tally.bytes += info.size;
    }
    // Anything else (symlinks, sockets, ...) is skipped on purpose: the
    // game ships as plain files only, and a stray special file should not
    // silently ride into the submission.
  }
}

// ---------------------------------------------------------------------------
// Main flow
// ---------------------------------------------------------------------------

async function run(): Promise<void> {
  const repoRoot = process.cwd();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR
    ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
    : "/output";

  const gameDir = join(repoRoot, "game");
  const shotsDir = join(repoRoot, "screenshots");

  // Guard rails first: a submission without a playable entry page, or
  // without enough screenshots to show it off, is not worth staging.
  if (!existsSync(join(gameDir, "index.html"))) {
    die("game/index.html is missing — nothing playable to submit.");
  }
  const shotCount = countFilesIn(shotsDir);
  if (shotCount < 3) {
    die(
      `only ${shotCount} screenshot(s) found in screenshots/ — at least 3 are required.`,
    );
  }
  console.log(`[main] found ${shotCount} screenshot(s); staging into ${outDir}`);

  // Stage the payload.
  mkdirSync(outDir, { recursive: true });
  const tally: CopyTally = { files: 0, bytes: 0 };
  mirrorTree(gameDir, join(outDir, "game"), tally);
  mirrorTree(shotsDir, join(outDir, "screenshots"), tally);
  console.log(
    `[main] copied ${tally.files} file(s), ${tally.bytes} byte(s) into ${outDir}`,
  );

  // Let the vendor helper build the dossier from the staged output. It
  // hands the dossier back as raw bytes (a Uint8Array of JSON text) rather
  // than writing a file, so this entrypoint writes dossier.json itself.
  // A plain string return is accepted too, for safety; anything else is
  // logged and treated as "already written by the helper".
  const dossierResult: unknown = await buildDossier(outDir, {
    text_max_bytes: 400000,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 48 * 1024 * 1024,
    game_path_max_bytes: 1000,
  });

  const dossierPath = join(outDir, "dossier.json");
  if (typeof dossierResult === "string") {
    writeFileSync(dossierPath, dossierResult, "utf8");
    console.log(
      `[main] dossier built: ${dossierResult.length} char(s), wrote ${dossierPath}`,
    );
  } else if (dossierResult instanceof Uint8Array) {
    writeFileSync(dossierPath, dossierResult);
    console.log(
      `[main] dossier built: ${dossierResult.byteLength} byte(s), wrote ${dossierPath}`,
    );
  } else {
    console.log(`[main] dossier built: ${JSON.stringify(dossierResult)}`);
  }

  // Prove the file reads back cleanly as JSON before declaring success.
  let dossierRaw: string;
  try {
    dossierRaw = readFileSync(dossierPath, "utf8");
    JSON.parse(dossierRaw);
  } catch (error) {
    die(
      `dossier.json did not parse back as JSON: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
  const dossierBytes = Buffer.byteLength(dossierRaw, "utf8");
  console.log(`[main] dossier.json verified: parses OK, ${dossierBytes} byte(s)`);

  // One-line summary for the build log.
  console.log(
    `[main] SUMMARY files=${tally.files} bytes=${tally.bytes} dossier_bytes=${dossierBytes} out=${outDir}`,
  );
}

run().catch((error: unknown) => {
  die(error instanceof Error ? error.message : String(error));
});
