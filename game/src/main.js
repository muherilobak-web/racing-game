// main.js — Putaran permainan Karang Senja Grand Prix.
//
// Merangkai semuanya: membaca parameter alamat (mode adegan / autoplay),
// menjalankan simulasi dengan langkah waktu tetap, menggambar tiap bingkai,
// dan menyambungkan suara serta masukan. Tanpa adegan, game dimulai dari
// layar judul dan menunggu pemain menekan mulai.

import { Race } from "./race.js";
import { draw, VIEW_W, VIEW_H } from "./render.js";
import { createInput } from "./input.js";
import { SoundEngine } from "./audio.js";
import { stageScene } from "./scenes.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const shot = parseInt(params.get("shot") || "0", 10);
const autoplay = params.get("autoplay") === "1";
const seedParam = parseInt(params.get("seed") || "0", 10);
const seed = seedParam || Math.floor(Math.random() * 1000000000) + 1;

const input = createInput(canvas);
const sound = new SoundEngine();
let race = null;
let fixedCamera = null;
let currentButton = null;
let time = 0;
let lastThud = 0;
const shotMode = shot >= 1 && shot <= 4;

function wireSound(r) {
  r.onBeep = (light) => sound.countdownBeep(light);
  r.onLap = () => sound.chime();
  r.onBoost = () => sound.boostWhoosh();
  r.onScrape = () => {
    const now = performance.now();
    if (now - lastThud > 300) {
      lastThud = now;
      sound.thud();
    }
  };
}

function newRace() {
  const r = new Race(seed);
  r.playerIsAI = autoplay;
  wireSound(r);
  return r;
}

let hasGesture = false;

function startRace() {
  // Audio hanya dibangunkan setelah gestur pengguna; tanpa gestur,
  // AudioContext tidak dibuat sama sekali (tanpa peringatan autoplay).
  if (hasGesture) {
    sound.ensure();
    sound.resume();
  }
  race.startCountdown();
}

if (shotMode) {
  // Mode adegan: pentaskan balapan sampai kondisi adegan, lalu bekukan.
  const staged = stageScene(shot);
  race = staged.race;
  fixedCamera = staged.camera;
  wireSound(race);
} else {
  race = newRace();
  if (autoplay) {
    setTimeout(() => startRace(), 400);
  }
}

// Gestur apa pun membangunkan audio (diperlukan peramban).
function wakeAudio() {
  hasGesture = true;
  sound.ensure();
  sound.resume();
}
window.addEventListener("keydown", wakeAudio);
window.addEventListener("mousedown", wakeAudio);

function clickIn(rect, c) {
  return (
    rect &&
    c.x >= rect.x &&
    c.x <= rect.x + rect.w &&
    c.y >= rect.y &&
    c.y <= rect.y + rect.h
  );
}

function handleInput() {
  if (input.wasPressed("m")) {
    sound.setMuted(!sound.muted);
  }
  if (race.state === "title") {
    const clickStart = input.clicks.some((c) => clickIn(currentButton, c));
    if (input.wasPressed("enter") || clickStart) startRace();
    return;
  }
  if (race.state === "racing" || race.state === "countdown") {
    if (input.wasPressed("p")) race.togglePause();
    if (input.wasPressed("r")) {
      race = newRace();
      startRace();
    }
    return;
  }
  if (race.state === "paused") {
    if (input.wasPressed("p")) race.togglePause();
    if (input.wasPressed("r")) {
      race = newRace();
      startRace();
    }
    return;
  }
  if (race.state === "finished") {
    const clickAgain = input.clicks.some((c) => clickIn(currentButton, c));
    if (input.wasPressed("r") || input.wasPressed("enter") || clickAgain) {
      race = newRace();
      startRace();
    }
  }
}

function followCamera(zoom) {
  const p = race.player;
  const look = 0.22;
  const tx = p.x + Math.cos(p.angle) * Math.abs(p.speed) * look;
  const ty = p.y + Math.sin(p.angle) * Math.abs(p.speed) * look;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return { x: clamp(tx, 500, 1500), y: clamp(ty, 360, 1140), zoom };
}

function computeCamera() {
  if (fixedCamera) {
    if (fixedCamera.follow) return followCamera(fixedCamera.zoom || 0.62);
    return fixedCamera;
  }
  if (race.state === "title") {
    return { x: 1030, y: 780, zoom: 0.52 };
  }
  return followCamera(0.62);
}

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;

  if (!shotMode) {
    handleInput();
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) {
      race.update(STEP, input.controlFromKeys());
      acc -= STEP;
      n++;
    }
    if (acc > STEP * 5) acc = 0;
    const ctrl = input.controlFromKeys();
    const skidding =
      Math.abs(ctrl.steer) > 0.6 && Math.abs(race.player.speed) > 260;
    sound.update(race.player.speed, skidding, race.state === "racing");
  }

  // Mode adegan: waktu gambar dibekukan (denyut petak dorongan memakai
  // waktu tetap) agar benih yang sama selalu memberi bingkai yang sama.
  currentButton = draw(ctx, race, computeCamera(), shotMode ? 0 : time);
  input.endFrame();
}

// Pegangan untuk playtest otomatis dari luar halaman.
window.__karang = {
  get race() {
    return race;
  },
  get shot() {
    return shot;
  },
  get state() {
    return race ? race.state : "none";
  },
  snapshot() {
    if (!race) return null;
    const p = race.player;
    return {
      state: race.state,
      time: race.time,
      lap: p.lap,
      position: race.positionOf(p),
      speedKmh: Math.round(Math.abs(p.speed) * 0.36),
      arc: Math.round(p.arc),
      totalArc: Math.round(p.totalArc),
      lapTimes: p.lapTimes.slice(),
      overtakes: race.overtakes,
      standings: race.standings.map((c) => ({
        name: c.name,
        lap: c.lap,
        totalArc: Math.round(c.totalArc),
        finished: c.finished,
        finishTime: c.finishTime,
      })),
    };
  },
};

requestAnimationFrame(frame);
void VIEW_W;
void VIEW_H;
