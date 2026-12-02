// race.js — Aturan balapan: putaran, posisi, waktu, start, slipstream.
//
// Satu balapan: 3 putaran, 6 mobil (pemain + 5 rival), start lampu tiga merah,
// hukuman start curang, petak dorongan, slipstream + dorongan menyalip,
// penyeimbang lapangan rapat, pencatatan waktu tiap putaran, dan papan hasil.
// Semua acak memakai benih tetap sehingga balapan yang sama selalu berulang
// sama persis.

import { buildTrack, pointAtArc } from "./track.js";
import { createCar, stepCar, separateCars, TOP_SPEED } from "./physics.js";
import { RIVAL_STYLES, driveAI, CHAMPION_STYLE } from "./rivals.js";

export const TOTAL_LAPS = 3;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLAYER_STYLE = CHAMPION_STYLE;

export class Race {
  constructor(seed) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.track = buildTrack();
    this.state = "title"; // title | countdown | racing | paused | finished
    this.time = 0; // waktu balapan berjalan (hanya saat racing)
    this.countdownT = 0;
    this.lights = 0; // 0..3 lampu merah menyala
    this.jumpStart = false;
    this.holdT = 0;
    this.messages = [];
    this.sparks = [];
    this.skids = [];
    this.confetti = [];
    this.overtakes = 0;
    this.lastPos = 6;
    this.posSince = 0;
    this.finishedCars = [];
    this.cameraShake = 0;
    this.playerIsAI = false;

    const track = this.track;
    const L = track.totalLength;
    const startAngle = track.startAngle;
    // Grid start: 3 baris x 2 kolom di belakang garis finis.
    const gridSpots = [];
    for (let row = 0; row < 3; row++) {
      gridSpots.push({ arc: L - 60 - row * 55, lateral: -22 });
      gridSpots.push({ arc: L - 60 - row * 55, lateral: 22 });
    }
    // Urutan grid diacak ringan oleh benih (tetap untuk benih yang sama).
    const order = [0, 1, 2, 3, 4, 5];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }
    this.cars = [];
    const mk = (spotIdx, def, isPlayer) => {
      const spot = gridSpots[spotIdx];
      const p = pointAtArc(track, spot.arc);
      const nx = Math.sin(p.angle);
      const ny = -Math.cos(p.angle);
      const car = createCar({
        id: def.id,
        name: def.name,
        color: def.color,
        style: def,
        x: p.x + nx * spot.lateral,
        y: p.y + ny * spot.lateral,
        angle: p.angle,
        totalArc: spot.arc - L,
        wobblePhase: this.rng() * Math.PI * 2,
      });
      car._prevArc = spot.arc;
      car.isPlayer = isPlayer;
      return car;
    };
    // Pemain selalu di grid, posisinya mengikuti undian benih.
    const defs = [PLAYER_STYLE, ...RIVAL_STYLES];
    for (let k = 0; k < 6; k++) {
      const def = defs[k];
      const isPlayer = k === 0;
      this.cars.push(mk(order[k], def, isPlayer));
    }
    this.player = this.cars.find((c) => c.isPlayer);
    this.updatePositions();
  }

  startCountdown() {
    this.state = "countdown";
    this.countdownT = 0;
    this.lights = 0;
    this.jumpStart = false;
    this.holdT = 0;
  }

  skipToGo() {
    // Untuk adegan: langsung balapan tanpa menunggu lampu.
    this.state = "racing";
    this.lights = 0;
    for (const c of this.cars) c.lapStartTime = 0;
  }

  addMessage(text) {
    this.messages.push({ text, until: this.time + 3.2 });
    if (this.messages.length > 3) this.messages.shift();
  }

  positionOf(car) {
    for (let i = 0; i < this.standings.length; i++) {
      if (this.standings[i] === car) return i + 1;
    }
    return 6;
  }

  updatePositions() {
    const finished = this.cars.filter((c) => c.finished);
    finished.sort((a, b) => a.finishTime - b.finishTime);
    const racing = this.cars.filter((c) => !c.finished);
    racing.sort((a, b) => b.totalArc - a.totalArc);
    this.standings = [...finished, ...racing];
  }

  carAheadOf(car) {
    const pos = this.positionOf(car);
    if (pos <= 1) return null;
    return this.standings[pos - 2];
  }

  gapToAhead(car) {
    const ahead = this.carAheadOf(car);
    if (!ahead) return 0;
    const gapDist = ahead.totalArc - car.totalArc;
    return gapDist / Math.max(60, car.speed);
  }

  // Satu langkah simulasi dengan dt tetap. playerCtrl dipakai hanya bila
  // pemain dikendalikan manusia (bukan autopilot adegan).
  update(dt, playerCtrl) {
    if (this.state === "paused" || this.state === "title") return;

    if (this.state === "countdown") {
      this.countdownT += dt;
      const lit = Math.min(3, Math.floor(this.countdownT / 0.7) + 1);
      if (lit !== this.lights) {
        this.lights = lit;
        if (this.onBeep) this.onBeep(lit);
      }
      // Start curang: gas ditekan sebelum lampu padam.
      if (playerCtrl && playerCtrl.throttle > 0.2 && !this.jumpStart) {
        this.jumpStart = true;
        this.addMessage("Start curang! Mobil tertahan...");
        this.player.speed = 40;
      }
      if (this.countdownT >= 2.1) {
        this.state = "racing";
        this.lights = 0;
        if (this.onBeep) this.onBeep(0);
        if (this.jumpStart) this.holdT = 1.4;
        for (const c of this.cars) c.lapStartTime = 0;
      }
      return;
    }

    if (this.state !== "racing") {
      this.updateParticles(dt);
      return;
    }

    this.time += dt;
    const track = this.track;
    const L = track.totalLength;
    const fx = { sparks: this.sparks, skids: this.skids, wallHit: false };

    // Penyeimbang lapangan: rival jauh di depan sedikit melambat, yang jauh
    // di belakang sedikit mempercepat.
    for (const c of this.cars) {
      if (c.isPlayer) continue;
      const gap = this.player.totalArc - c.totalArc;
      c.pace = 1 + Math.max(-0.045, Math.min(0.05, gap * 0.00004));
    }

    for (const car of this.cars) {
      if (car.finished) continue;
      let ctrl;
      if (car.isPlayer && !this.playerIsAI) {
        ctrl = playerCtrl || { throttle: 0, brake: 0, steer: 0 };
      } else {
        ctrl = driveAI(car, this, this.time);
      }
      // Hukuman start curang: mobil tertahan sejenak setelah GO.
      if (car.isPlayer && this.holdT > 0) {
        this.holdT -= dt;
        ctrl = { throttle: 0, brake: 1, steer: 0 };
        car.speed = 0;
      }
      const prevTotalArc = car.totalArc;
      const prevLap = car.lap;
      stepCar(car, ctrl, dt, track, fx);
      if (car.scraping && car.isPlayer) {
        this.cameraShake = Math.min(7, this.cameraShake + 2.5);
        if (this.onScrape) this.onScrape();
      }
      // Slipstream: tepat di belakang mobil lain dalam jarak dekat.
      car.slipT = 0;
      for (const other of this.cars) {
        if (other === car || other.finished) continue;
        const dArc = other.totalArc - car.totalArc;
        if (dArc > 12 && dArc < 150 && Math.abs(other.lateral - car.lateral) < 30) {
          car.slipT = 0.2;
          // Keluar dari bayangan angin ke sisi: dorongan menyalip.
          if (Math.abs(car.lateral - other.lateral) > 26 && car.slipBoostT <= 0) {
            car.slipBoostT = 1.15;
            if (car.isPlayer) {
              this.addMessage("Slipstream! Dorongan menyalip!");
              if (this.onBoost) this.onBoost();
            }
          }
        }
      }
      // Petak dorongan di lurus tebing.
      for (const pad of track.pads) {
        const a0 = prevTotalArc % L;
        const a1 = car.totalArc % L;
        const crossed =
          (a0 < pad.arc && a1 >= pad.arc) ||
          (a0 > a1 && (pad.arc > a0 || pad.arc <= a1));
        if (crossed && Math.abs(car.lateral - pad.lateral) < 28) {
          car.boostT = 1.25;
          if (car.isPlayer) {
            this.addMessage("Petak dorongan!");
            if (this.onBoost) this.onBoost();
          }
        }
      }
      // Putaran dan waktu putaran.
      const lapNow = Math.floor(car.totalArc / L) + 1;
      if (lapNow > prevLap && !car.finished) {
        const lapTime = this.time - car.lapStartTime;
        car.lapTimes.push(lapTime);
        car.lapStartTime = this.time;
        if (lapTime < car.bestLap) car.bestLap = lapTime;
        car.lap = lapNow;
        if (car.isPlayer) {
          if (lapNow > TOTAL_LAPS) {
            // Melewati finis putaran ketiga: balapan pemain selesai.
            car.finished = true;
            car.finishTime = this.time;
            this.finishedCars.push(car);
            if (this.onLap) this.onLap();
            this.finishRace();
          } else {
            this.addMessage(
              "Putaran " + lapNow + " dari " + TOTAL_LAPS + " — waktu " + fmtTime(lapTime)
            );
            if (this.onLap) this.onLap();
          }
        } else if (lapNow > TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = this.time;
          this.finishedCars.push(car);
        }
      }
    }

    separateCars(this.cars);
    this.updatePositions();

    // Hitung menyalip pemain: posisi membaik dan bertahan — perubahan
    // posisi yang berkelebat (mobil saling susul dalam jarak dekat) tidak
    // dihitung berkali-kali.
    const newPos = this.positionOf(this.player);
    if (newPos !== this.lastPos) {
      if (
        newPos < this.lastPos &&
        this.time - this.posSince > 1.5 &&
        this.state === "racing"
      ) {
        this.overtakes++;
        this.addMessage("Menyalip! Posisi " + newPos + " dari 6");
      }
      this.lastPos = newPos;
      this.posSince = this.time;
    }

    // Semua mobil finis: tutup balapan bila pemain sudah finis.
    if (this.player.finished && this.state === "racing") {
      this.finishRace();
    }
    this.updateParticles(dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 22);
    // Buang jejak ban tua.
    if (this.skids.length > 300) this.skids.splice(0, this.skids.length - 300);
    for (let i = this.skids.length - 1; i >= 0; i--) {
      this.skids[i].life -= dt * 0.35;
      if (this.skids[i].life <= 0) this.skids.splice(i, 1);
    }
  }

  finishRace() {
    if (this.state === "finished") return;
    this.state = "finished";
    this.updatePositions();
    // Mobil yang belum finis diurutkan menurut jarak tempuhnya.
    if (this.positionOf(this.player) === 1) {
      this.spawnConfetti();
      this.addMessage("Menang! Karang Senja Grand Prix milikmu!");
    } else {
      this.addMessage("Finis! Posisi " + this.positionOf(this.player) + " dari 6");
    }
  }

  spawnConfetti() {
    const colors = ["#f2c200", "#ff7a3c", "#ff5d8a", "#7ad0ff", "#b78cff"];
    for (let i = 0; i < 130; i++) {
      this.confetti.push({
        x: this.player.x + (this.rng() - 0.5) * 700,
        y: this.player.y + (this.rng() - 0.5) * 460,
        vx: (this.rng() - 0.5) * 60,
        vy: 30 + this.rng() * 70,
        rot: this.rng() * Math.PI,
        vr: (this.rng() - 0.5) * 6,
        color: colors[i % colors.length],
        life: 3.5 + this.rng() * 2,
        size: 5 + this.rng() * 6,
      });
    }
  }

  updateParticles(dt) {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      c.life -= dt;
      if (c.life <= 0) this.confetti.splice(i, 1);
    }
  }

  togglePause() {
    if (this.state === "racing") this.state = "paused";
    else if (this.state === "paused") this.state = "racing";
  }

  fmtRaceTime() {
    return fmtTime(this.time);
  }
}

export function fmtTime(t) {
  if (!isFinite(t) || t <= 0) return "--:--.--";
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return m + ":" + (s < 10 ? "0" : "") + s.toFixed(2);
}

export { TOP_SPEED };
