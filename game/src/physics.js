// physics.js — Fisika dan gerak mobil.
//
// Model arkade: mobil punya kecepatan maju, percepatan mesin, pengereman
// kuat, dan kemudi yang makin berat saat kecepatan makin tinggi. Dinding
// tebing mengikis kecepatan dan menimbulkan percikan; keluar aspal ke rumput
// atau pasir memperlambat dengan jelas. Semua mobil (pemain dan rival)
// memakai langkah yang sama.

import { nearestOnTrack, TRACK_HALF_WIDTH } from "./track.js";

export const CAR_LENGTH = 42;
export const CAR_WIDTH = 22;
export const TOP_SPEED = 560;
export const BOOST_TOP_SPEED = 660;

export function createCar(opts) {
  return {
    id: opts.id,
    name: opts.name,
    color: opts.color,
    style: opts.style || null,
    x: opts.x,
    y: opts.y,
    angle: opts.angle,
    speed: 0,
    // Kemajuan balapan: totalArc tidak pernah dibungkus (bertambah terus),
    // arc adalah posisi dalam satu putaran.
    totalArc: opts.totalArc || 0,
    arc: 0,
    lateral: 0,
    nearestIndex: 0,
    lap: 1,
    lapTimes: [],
    lapStartTime: 0,
    bestLap: Infinity,
    finished: false,
    finishTime: 0,
    boostT: 0,
    slipT: 0,
    slipBoostT: 0,
    offTrack: false,
    scraping: false,
    pace: 1,
    // Dipakai kecerdasan rival dan adegan.
    targetLateral: 0,
    wobblePhase: opts.wobblePhase || 0,
  };
}

// ctrl: { throttle 0..1, brake 0..1, steer -1..1 }.
// fx: penampung efek { sparks: [], skids: [], wallHit: bool }.
export function stepCar(car, ctrl, dt, track, fx) {
  const prevArc = car.totalArc;
  const prevLateral = car.lateral;

  // Dorongan (petak dorongan / slipstream) menaikkan batas kecepatan.
  if (car.boostT > 0) car.boostT -= dt;
  if (car.slipBoostT > 0) car.slipBoostT -= dt;
  const boosting = car.boostT > 0 || car.slipBoostT > 0;
  const maxSpeed = (boosting ? BOOST_TOP_SPEED : TOP_SPEED) * (car.slipT > 0 ? 1.04 : 1);

  // Mesin: percepatan mengecil mendekati kecepatan puncak.
  if (ctrl.throttle > 0) {
    const pull = 330 * (1 - Math.max(0, car.speed) / maxSpeed);
    car.speed += pull * ctrl.throttle * dt * (car.slipT > 0 ? 1.25 : 1);
    if (boosting) car.speed += 300 * dt;
  }
  // Rem kuat; bila hampir berhenti, rem menjadi gigi mundur pelan.
  if (ctrl.brake > 0) {
    if (car.speed > 8) {
      car.speed -= 560 * ctrl.brake * dt;
    } else {
      car.speed -= 170 * ctrl.brake * dt;
      if (car.speed < -120) car.speed = -120;
    }
  }
  // Hambatan gelinding dan udara.
  car.speed -= car.speed * 0.14 * dt;
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - 500 * dt);
  if (car.speed < -130) car.speed = -130;

  // Kemudi: makin berat saat cepat, makin ringan saat pelan.
  const spd = car.speed;
  const authority = Math.min(Math.abs(spd) / 90, 1);
  const heaviness = 1 - 0.42 * Math.min(Math.abs(spd) / TOP_SPEED, 1);
  const turn = ctrl.steer * 2.55 * authority * heaviness;
  car.angle += turn * dt * (spd >= 0 ? 1 : -1);

  car.x += Math.cos(car.angle) * spd * dt;
  car.y += Math.sin(car.angle) * spd * dt;

  // Posisi terhadap garis tengah.
  const near = nearestOnTrack(track, car.x, car.y, car.nearestIndex);
  car.nearestIndex = near.index;
  car.arc = near.arc;
  car.lateral = near.lateral;

  // Kemajuan putaran (bungkus jarak busur dengan benar).
  let dArc = near.arc - (car._prevArc === undefined ? near.arc : car._prevArc);
  const L = track.totalLength;
  if (dArc < -L / 2) dArc += L;
  if (dArc > L / 2) dArc -= L;
  car._prevArc = near.arc;
  car.totalArc += dArc;
  void prevArc;
  void prevLateral;

  // Rumput / pasir di luar aspal: memperlambat dengan jelas.
  car.offTrack = Math.abs(near.lateral) > TRACK_HALF_WIDTH - 4;
  if (car.offTrack && Math.abs(spd) > 60) {
    car.speed -= car.speed * 1.15 * dt;
    if (Math.abs(car.speed) > 300) car.speed = 300 * Math.sign(car.speed);
  }

  // Dinding tebing: jepit posisi ke tepi, kikis kecepatan, percikan.
  car.scraping = false;
  const wallAt = TRACK_HALF_WIDTH + 8;
  if (Math.abs(near.lateral) > wallAt) {
    const side = Math.sign(near.lateral);
    // Normal kiri (dy, -dx); geser mobil kembali ke tepi dinding.
    const nx = Math.sin(near.angle);
    const ny = -Math.cos(near.angle);
    car.x = near.x + nx * side * wallAt;
    car.y = near.y + ny * side * wallAt;
    car.speed *= 1 - 1.6 * dt;
    car.scraping = true;
    if (fx) {
      fx.wallHit = true;
      for (let i = 0; i < 3; i++) {
        fx.sparks.push({
          x: car.x + (Math.random() - 0.5) * 20,
          y: car.y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 260,
          vy: (Math.random() - 0.5) * 260,
          life: 0.4,
          maxLife: 0.4,
        });
      }
    }
  }

  // Jejak ban saat menikung keras dalam kecepatan tinggi (dibatasi tiap
  // beberapa langkah agar tidak menumpuk menjadi gumpalan hitam).
  car._skidTick = (car._skidTick || 0) + 1;
  if (
    fx &&
    Math.abs(ctrl.steer) > 0.65 &&
    Math.abs(spd) > 260 &&
    !car.offTrack &&
    car._skidTick % 6 === 0
  ) {
    fx.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 5 });
  }
  return near;
}

// Dorongan sederhana antar mobil: dua lingkaran saling menolak agar mobil
// tidak saling menembus di tikungan rapat.
export function separateCars(cars) {
  const R = 24;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < R * R * 4 && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const push = (R * 2 - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed += (avg - a.speed) * 0.12;
        b.speed += (avg - b.speed) * 0.12;
      }
    }
  }
}
