// rivals.js — Perilaku dan gaya para rival.
//
// Lima rival, masing-masing dengan warna, bentuk, dan gaya mengemudi yang
// berbeda: agresif yang mengerem terlambat dan melebar, halus yang menjaga
// kecepatan tikungan, cepat di lurus tapi lambat di tikungan, galak di start
// tapi melemah di putaran akhir, dan konsisten di tengah yang sulit dilewati.
// Semua rival memakai pengejar titik murni (pure pursuit) pada garis tengah
// dengan kecepatan target dari kelengkungan tikungan di depan.

import { pointAtArc } from "./track.js";

export const RIVAL_STYLES = [
  {
    id: "biru",
    name: "Coupe Biru",
    color: "#2f7fd0",
    shape: "coupe",
    // Agresif: mengerem terlambat, sering melebar di tikungan.
    topSpeed: 545,
    cornerFactor: 0.94,
    accel: 1.04,
    brakeEarly: 0.82,
    wobbleAmp: 0.10,
    wobbleFreq: 1.9,
    line: 1.0,
    fade: [1.0, 1.0, 1.0],
  },
  {
    id: "oranye",
    name: "Pikap Oranye",
    color: "#e07b24",
    shape: "pickup",
    // Sangat cepat di lurus, lambat di tikungan.
    topSpeed: 560,
    cornerFactor: 0.82,
    accel: 1.0,
    brakeEarly: 1.15,
    wobbleAmp: 0.03,
    wobbleFreq: 1.1,
    line: 0.7,
    fade: [1.0, 1.0, 1.0],
  },
  {
    id: "merah",
    name: "Mini Merah",
    color: "#e85d8a",
    shape: "mini",
    // Halus: menjaga kecepatan tikungan, nyaris tanpa goyangan.
    topSpeed: 520,
    cornerFactor: 1.06,
    accel: 0.98,
    brakeEarly: 1.0,
    wobbleAmp: 0.015,
    wobbleFreq: 0.8,
    line: 1.2,
    fade: [1.0, 1.0, 1.0],
  },
  {
    id: "hijau",
    name: "Hijau Botol",
    color: "#2e7d4f",
    shape: "long",
    // Start galak, melemah di putaran akhir.
    topSpeed: 540,
    cornerFactor: 0.97,
    accel: 1.08,
    brakeEarly: 0.95,
    wobbleAmp: 0.04,
    wobbleFreq: 1.3,
    line: 0.9,
    fade: [1.07, 1.0, 0.93],
  },
  {
    id: "ungu",
    name: "Ungu Sirip",
    color: "#7a4fd0",
    shape: "fin",
    // Konsisten di tengah, sulit dilewati, menjaga garis.
    topSpeed: 532,
    cornerFactor: 1.0,
    accel: 1.0,
    brakeEarly: 1.0,
    wobbleAmp: 0.02,
    wobbleFreq: 1.0,
    line: 0.8,
    fade: [1.0, 1.0, 1.0],
  },
];

// Gaya pengemudi otomatis untuk mobil pemain di mode adegan: garis bersih,
// pengereman tepat, kecepatan puncak penuh.
export const CHAMPION_STYLE = {
  id: "komodo",
  name: "Komodo K-7",
  color: "#f2c200",
  shape: "open",
  topSpeed: 578,
  cornerFactor: 1.13,
  accel: 1.1,
  brakeEarly: 1.0,
  wobbleAmp: 0.0,
  wobbleFreq: 1.0,
  line: 1.15,
  fade: [1.0, 1.0, 1.0],
};

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Mengemudi komputer untuk satu mobil. Mengembalikan { throttle, brake, steer }.
export function driveAI(car, race, time) {
  const style = car.style;
  const track = race.track;
  const L = track.totalLength;

  // Kecepatan target dari batas tikungan di depan.
  const lookArc = car.arc + 40 + Math.abs(car.speed) * 0.28;
  const ahead = pointAtArc(track, lookArc);
  const fade = style.fade[Math.min(car.lap, 3) - 1] || 1;
  let targetSpeed = ahead.limit * style.cornerFactor * fade * car.pace;
  if (targetSpeed > style.topSpeed) targetSpeed = style.topSpeed;

  // Titik bidik: ke depan sepanjang garis tengah, digeser ke garis balap
  // (sisi dalam tikungan) sesuai gaya pengemudi.
  const chaseArc = car.arc + 55 + Math.abs(car.speed) * 0.32;
  const chase = pointAtArc(track, chaseArc);
  const curvAhead = chase.limit < 500 ? 1 : 0;
  void curvAhead;
  // Garis balap: geser ke dalam tikungan bila tikungan di depan tajam.
  const samples = track.samples;
  const sAhead = samples[chase.index];
  const sNext = samples[(chase.index + 12) % samples.length];
  let turnDir = sNext.angle - sAhead.angle;
  while (turnDir > Math.PI) turnDir -= Math.PI * 2;
  while (turnDir < -Math.PI) turnDir += Math.PI * 2;
  const inside = Math.max(-22, Math.min(22, -turnDir * 260)) * style.line;
  let targetLateral = Math.max(-26, Math.min(26, inside));
  // Hindari lalu lintas: bila ada mobil tepat di depan pada garis yang sama,
  // geser ke sisi yang kosong agar bisa menyalip.
  let nearestAhead = null;
  let nearestGap = Infinity;
  for (const other of race.cars) {
    if (other === car || other.finished) continue;
    const gap = other.totalArc - car.totalArc;
    if (gap > 8 && gap < 120 && Math.abs(other.lateral - car.lateral) < 32) {
      if (gap < nearestGap) {
        nearestGap = gap;
        nearestAhead = other;
      }
    }
  }
  if (nearestAhead) {
    const side = nearestAhead.lateral >= 0 ? -1 : 1;
    targetLateral = Math.max(-30, Math.min(30, targetLateral + side * 24));
  }
  car.targetLateral = targetLateral;

  // Titik bidik dalam koordinat dunia.
  const nx = Math.sin(chase.angle);
  const ny = -Math.cos(chase.angle);
  const tx = chase.x + nx * targetLateral;
  const ty = chase.y + ny * targetLateral;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  let steer = angleDiff(wantAngle, car.angle) * 2.4;
  steer +=
    Math.sin(time * style.wobbleFreq + car.wobblePhase) * style.wobbleAmp;
  if (steer > 1) steer = 1;
  if (steer < -1) steer = -1;

  // Gas / rem: rem lebih awal bila gaya pengemudi memang begitu.
  const brakePoint = targetSpeed * style.brakeEarly;
  let throttle = 0;
  let brake = 0;
  if (car.speed < targetSpeed * 0.985) {
    throttle = 1 * style.accel;
    if (throttle > 1) throttle = 1;
  } else if (car.speed > brakePoint * 1.04) {
    brake = 1;
  }
  // Jangan mundur: rival yang berhenti cukup diam.
  if (car.speed < 0) {
    throttle = 0.4;
    brake = 0;
  }
  return { throttle, brake, steer };
}
