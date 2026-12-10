// main.ts — the entry's program (Node 22, standard library only).
//
// It hands the game in: copies this directory's game/ and screenshots/
// beside it into the output directory and writes /output/dossier.json with
// the vendored make.fun game library. The output directory is
// $MAKEFUN_OUTPUT_DIR, or /output when that is unset; there is no fallback
// to a relative ./output. The output directory itself is only ever created
// (mkdirSync, recursive); it is never deleted or emptied.
//
// Run it locally the way the grader runs it, with a stand-in output dir:
//   MAKEFUN_OUTPUT_DIR=/tmp/out1 node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The caps the scorer's gate holds an entry to. Only text_max_bytes shapes
// the dossier's bytes; the rest refuse an entry the scorer would refuse:
// more than 4 screenshots or one over 256 KiB, more than 993 files under
// game/ or 48 MiB of game files in all, or a game path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- what buildDossier refused, spelled out in full ----
// buildDossier stops at the first refusal it meets. This walks the same
// trees the way it does and lists every refusal, so a local run shows all
// of them at once instead of one at a time.

function isDirectory(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function dossierRefusals(dir: string, root: 'game', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const treeDir = join(dir, root);
  if (!isDirectory(treeDir)) {
    found.push(`dossier: ${root}/ is missing or not a directory`);
    return found;
  }
  const files: { path: string; bytes: number }[] = [];
  const directories: string[] = [];
  let entries = 0;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let listing: ReturnType<typeof readdirSync>;
    try {
      listing = readdirSync(rel === '' ? treeDir : join(treeDir, rel), { withFileTypes: true });
    } catch {
      found.push(`dossier: ${root}/${rel} cannot be read`);
      continue;
    }
    for (const e of listing) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        found.push(`dossier cap: ${root}/${path} is a path of ${n(Buffer.byteLength(path))} bytes (max ${n(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
      }
      entries++;
      const st = lstatSync(join(treeDir, path));
      if (st.isDirectory()) {
        directories.push(path);
        stack.push(path);
      } else if (st.isFile()) {
        files.push({ path, bytes: st.size });
      } else {
        found.push(`dossier: ${root}/${path} is a symbolic link or special file`);
      }
    }
  }
  if (entries > (caps.game_max_files ?? Infinity)) {
    found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(caps.game_max_files ?? 0)})`);
  }
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  if (total > (caps.game_max_bytes ?? Infinity)) {
    found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(caps.game_max_bytes ?? 0)})`);
  }
  const index = files.find((f) => f.path === 'index.html');
  if (directories.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
  else if (index === undefined) found.push(`dossier: ${root}/index.html is missing`);
  else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    let shots: string[] = [];
    try {
      shots = readdirSync(shotsDir, { withFileTypes: true })
        .filter((e) => e.isFile() && !e.name.startsWith('.'))
        .map((e) => e.name)
        .sort();
    } catch {
      found.push('dossier: screenshots/ cannot be read');
    }
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)})`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const shotPath = join(shotsDir, name);
      if (lstatSync(shotPath).size > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is over ${n(maxShotBytes)} bytes`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(shotPath, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return found;
}

function refusalReport(dir: string, root: 'game', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words still follow.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
