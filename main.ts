// main.ts — Program utama entry "Karang Senja Grand Prix".
//
// Entry game balap untuk bounty make.fun best-racing-game-20261202-2000
// (hadiah $100, gratis): balapan sirkuit senja tiga putaran melawan lima
// rival di Sirkuit Karang Senja, dengan mobil pemain Komodo K-7.
//
// Tugas program ini: menyalin folder game/ dan folder screenshots/ dari
// samping file ini ke direktori keluaran, lalu menulis dossier.json di
// direktori keluaran itu dengan memanggil pembangun dossier dari pustaka
// kit yang di-vendor di ./vendor/makefun-game.ts. Program ini hanya memakai
// standard library Node 22 dan pustaka kit tersebut.

import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(here, "game"), join(outDir, "game"), { recursive: true });
cpSync(join(here, "screenshots"), join(outDir, "screenshots"), {
  recursive: true,
});

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, "dossier.json"), dossier);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(err.message);
    process.exit(1);
  }
  throw err;
}
