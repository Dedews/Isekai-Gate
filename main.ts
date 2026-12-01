// main.ts — hands the game in. Copies game/ and screenshots/ beside this file into the output
// directory (/output, or MAKEFUN_OUTPUT_DIR when run locally) and writes dossier.json with the
// kit's vendored makefun-game.ts.
//
//   node main.ts
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node serve.ts   # then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
for (const dir of ['game', 'screenshots']) {
  const src = join(here, dir);
  if (!existsSync(src)) {
    console.error(`main.ts: ${dir}/ is missing; nothing to hand in.`);
    process.exit(1);
  }
  rmSync(join(out, dir), { recursive: true, force: true });
  cpSync(src, join(out, dir), { recursive: true });
}

// The scorer's caps, so a local run refuses the same entries the gate would.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written: ${dossier.byteLength} bytes; game/ and screenshots/ copied to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exit(1);
}
