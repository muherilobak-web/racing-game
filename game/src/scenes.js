// scenes.js — Penataan adegan screenshot yang deterministik.
//
// Setiap adegan dipilih lewat parameter alamat (?shot=1..4), memakai benih
// tetap, dan memainkan aturan balapan sungguhan maju dengan pengemudi
// otomatis, sehingga benih yang sama selalu memberi bingkai yang sama.
// Adegan berhenti pada kondisi balapan yang diminta, lalu bingkai dibekukan.

import { Race } from "./race.js";

const SCENE_SEEDS = { 1: 12, 2: 22, 3: 45, 4: 46 };
// Laju pengemudi otomatis pemain per adegan (1 = penuh). Adegan sampul
// memakai laju sedikit ditahan agar pemain berada di posisi 3 saat masuk
// jepit rambut putaran 2; adegan menyalip memakai laju ditahan agar coupe
// biru tetap berada di depan pemain saat memasuki lurus tebing.
const SCENE_PACE = { 1: 0.96, 2: 1, 3: 0.88, 4: 1 };
const DT = 1 / 60;

export function stageScene(n) {
  const seed = SCENE_SEEDS[n] || 7;
  const race = new Race(seed);
  race.playerIsAI = true;

  // Adegan 2: start balapan — lampu merah ketiga baru menyala, kata GO belum
  // muncul, enam mobil berjajar di garis finis kotak-kotak, laut di kanan.
  if (n === 2) {
    race.state = "countdown";
    race.countdownT = 1.45;
    race.lights = 3;
    return { race, camera: { x: 1700, y: 1180, zoom: 0.58 } };
  }

  race.skipToGo();
  race.player.pace = SCENE_PACE[n] || 1;
  let steps = 0;

  if (n === 1) {
    // Sampul: putaran 2 di tikungan jepit rambut, pemain di sisi dalam
    // tikungan dengan jejak ban, rival di depan dan belakang.
    const maxSteps = 60 * 170;
    while (steps < maxSteps) {
      race.update(DT, null);
      steps++;
      const p = race.player;
      const inHairpin =
        p.arc >= race.track.hairpin.start && p.arc <= race.track.hairpin.end;
      if (p.lap === 2 && inHairpin) break;
    }
    // Kamera tetap di tengah sirkuit (bukan mengikuti pemain) supaya
    // seluruh bentuk kuda laut terlihat dalam satu bingkai: sirkuit
    // membentang x 250..1770, y 180..1305, dan pada zoom 0.57 bingkai
    // 1280x720 menampungnya termasuk tepi aspal dengan margin kecil di
    // semua sisi. Hanya framing adegan 1 yang berubah; simulasi dan
    // kamera gameplay lain tidak disentuh.
    return { race, camera: { x: 1010, y: 735, zoom: 0.57 } };
  }

  if (n === 3) {
    // Menyalip: pemain di lurus tebing putaran 2, sejajar coupe biru,
    // petak dorongan menyala di depan, kecepatan tertinggi.
    const maxSteps = 60 * 170;
    const blue = race.cars.find((c) => c.id === "biru");
    while (steps < maxSteps) {
      race.update(DT, null);
      steps++;
      const p = race.player;
      const onCliff = p.arc >= 250 && p.arc <= 620;
      const nearBlue =
        blue && Math.abs(blue.totalArc - p.totalArc) < 110;
      if (p.lap >= 2 && onCliff && nearBlue && Math.abs(p.speed) > 480) break;
    }
    return { race, camera: { follow: true, zoom: 0.58 } };
  }

  // Adegan 4: finis — balapan dimainkan sampai selesai, lalu confetti
  // digerakkan sebentar agar tersebar di sekitar mobil pemenang.
  const maxSteps = 60 * 260;
  while (steps < maxSteps && race.state !== "finished") {
    race.update(DT, null);
    steps++;
  }
  for (let i = 0; i < 45; i++) race.updateParticles(DT);
  // Kamera tetap: papan hasil di kiri-tengah, mobil kuning pemenang dan
  // garis finis kotak-kotak terlihat di kanan panel, laut di tepi kanan.
  return { race, camera: { x: 1100, y: 1180, zoom: 0.62 } };
}
