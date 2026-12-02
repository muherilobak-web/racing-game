// render.js — Menggambar sirkuit, mobil, dan antarmuka.
//
// Semua gambar dari kode (canvas): langit senja tercermin di laut, tebing,
// aspal hangat, garis krem, garis finis kotak-kotak, petak dorongan menyala,
// jejak ban, percikan, confetti, dan seluruh HUD yang dijaga di luar jalan.

import { TRACK_HALF_WIDTH, pointAtArc } from "./track.js";
import { CAR_LENGTH, CAR_WIDTH } from "./physics.js";
import { TOTAL_LAPS, fmtTime } from "./race.js";

const VIEW_W = 1280;
const VIEW_H = 720;

function trackPath(ctx, track) {
  const s = track.samples;
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground(ctx, cam) {
  // Rumput hijau gelap sebagai dasar dunia.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, "#274d33");
  g.addColorStop(1, "#1c3a26");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Laut biru kehijauan di timur tebing (x > 1770), dengan pantulan senja.
  const seaX = 1770;
  const sx = (seaX - cam.x) * cam.zoom + VIEW_W / 2;
  if (sx < VIEW_W) {
    const sea = ctx.createLinearGradient(sx, 0, VIEW_W, 0);
    sea.addColorStop(0, "#1d5a66");
    sea.addColorStop(0.5, "#1a4a5e");
    sea.addColorStop(1, "#14324a");
    ctx.fillStyle = sea;
    ctx.fillRect(Math.max(0, sx), 0, VIEW_W - Math.max(0, sx), VIEW_H);
    // Garis ombak dan pantulan jingga matahari terbenam.
    ctx.strokeStyle = "rgba(255,190,110,0.35)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const wy = ((i * 173 + 60) % VIEW_H) + Math.sin(cam.y * 0.01 + i) * 4;
      const wx = Math.max(0, sx) + 20 + ((i * 97) % 260);
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + 60 + (i % 3) * 30, wy);
      ctx.stroke();
    }
    // Tebing: pita batu gelap di tepi laut.
    ctx.fillStyle = "#4a3a30";
    ctx.fillRect(Math.max(0, sx) - 14, 0, 14, VIEW_H);
    ctx.fillStyle = "#6b543d";
    ctx.fillRect(Math.max(0, sx) - 16, 0, 3, VIEW_H);
  }
  // Lampu kota pelabuhan di kejauhan (barat laut dunia).
  ctx.fillStyle = "rgba(255,200,110,0.9)";
  const town = [
    [300, 220], [360, 260], [420, 210], [330, 300], [470, 280],
    [250, 330], [520, 240], [390, 350], [280, 180], [450, 330],
  ];
  for (const [wx, wy] of town) {
    const px = (wx - cam.x) * cam.zoom + VIEW_W / 2;
    const py = (wy - cam.y) * cam.zoom + VIEW_H / 2;
    if (px > -10 && px < VIEW_W + 10 && py > -10 && py < VIEW_H + 10) {
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Sapuan cahaya senja di bagian atas layar.
  const glow = ctx.createLinearGradient(0, 0, 0, 190);
  glow.addColorStop(0, "rgba(255,140,70,0.20)");
  glow.addColorStop(1, "rgba(255,140,70,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, 190);
}

function drawTrack(ctx, track, cam, time) {
  const z = cam.zoom;
  const toX = (wx) => (wx - cam.x) * z + VIEW_W / 2;
  const toY = (wy) => (wy - cam.y) * z + VIEW_H / 2;
  // Aspal abu hangat dengan tepi krem.
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.save();
  ctx.translate(VIEW_W / 2 - cam.x * z, VIEW_H / 2 - cam.y * z);
  ctx.scale(z, z);
  trackPath(ctx, track);
  ctx.strokeStyle = "#e8dcc0";
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 6;
  ctx.stroke();
  ctx.strokeStyle = "#6f665c";
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  ctx.stroke();
  ctx.strokeStyle = "#7d7468";
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 - 10;
  ctx.stroke();
  // Garis tengah putus-putus.
  ctx.strokeStyle = "rgba(232,220,192,0.65)";
  ctx.lineWidth = 3;
  ctx.setLineDash([20, 26]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Petak dorongan: menyala jingga dengan panah.
  for (const pad of track.pads) {
    const p = pointAtArc(track, pad.arc);
    const pulse = 0.65 + 0.35 * Math.sin(time * 5 + pad.arc);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = "rgba(255,150,40," + (0.55 * pulse + 0.25) + ")";
    roundRect(ctx, -pad.length / 2, pad.lateral - pad.width / 2, pad.length, pad.width, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,220,120,0.95)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,240,180,0.95)";
    ctx.beginPath();
    ctx.moveTo(6, pad.lateral - 9);
    ctx.lineTo(20, pad.lateral);
    ctx.lineTo(6, pad.lateral + 9);
    ctx.lineTo(12, pad.lateral);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Garis start/finis kotak-kotak.
  const p0 = pointAtArc(track, 0);
  ctx.save();
  ctx.translate(p0.x, p0.y);
  ctx.rotate(p0.angle);
  const sq = 12;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#f5f0e6" : "#1c1a18";
      ctx.fillRect(-sq + r * sq, -TRACK_HALF_WIDTH + c * sq, sq, sq);
    }
  }
  ctx.restore();
  ctx.restore();
  void toX;
  void toY;
}

function drawSkids(ctx, race, cam) {
  const z = cam.zoom;
  ctx.save();
  ctx.translate(VIEW_W / 2 - cam.x * z, VIEW_H / 2 - cam.y * z);
  ctx.scale(z, z);
  for (const s of race.skids) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = "rgba(20,16,12," + Math.min(0.28, s.life * 0.07) + ")";
    ctx.fillRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, 2);
    ctx.fillRect(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 5, CAR_LENGTH, 2);
    ctx.restore();
  }
  ctx.restore();
}

function drawCar(ctx, car, cam, isPlayer) {
  const z = cam.zoom;
  ctx.save();
  ctx.translate((car.x - cam.x) * z + VIEW_W / 2, (car.y - cam.y) * z + VIEW_H / 2);
  ctx.rotate(car.angle);
  ctx.scale(z, z);
  // Bayangan.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(2, 3, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  const shape = car.style ? car.style.shape : "open";
  const bodyLen = shape === "long" ? CAR_LENGTH + 10 : shape === "mini" ? CAR_LENGTH - 10 : CAR_LENGTH;
  const bodyWid = shape === "pickup" ? CAR_WIDTH + 2 : CAR_WIDTH;
  // Roda.
  ctx.fillStyle = "#141210";
  const wl = bodyLen / 2 - 7;
  const ww = bodyWid / 2 - 1;
  ctx.fillRect(-wl - 3, -ww - 4, 10, 5);
  ctx.fillRect(wl - 7, -ww - 4, 10, 5);
  ctx.fillRect(-wl - 3, ww - 1, 10, 5);
  ctx.fillRect(wl - 7, ww - 1, 10, 5);
  // Bodi.
  ctx.fillStyle = car.color;
  roundRect(ctx, -bodyLen / 2, -bodyWid / 2, bodyLen, bodyWid, 7);
  ctx.fill();
  // Kap dan detail menurut bentuk.
  if (shape === "open") {
    ctx.fillStyle = "#141210";
    ctx.fillRect(-bodyLen / 2 + 4, -3, bodyLen - 8, 6);
    ctx.fillStyle = "#f5f0e6";
    ctx.beginPath();
    ctx.arc(2, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#141210";
    ctx.beginPath();
    ctx.arc(2, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === "pickup") {
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(-bodyLen / 2 + 3, -bodyWid / 2 + 3, 16, bodyWid - 6);
    ctx.fillStyle = "#20242a";
    ctx.fillRect(bodyLen / 2 - 16, -bodyWid / 2 + 4, 11, bodyWid - 8);
  } else if (shape === "mini") {
    ctx.fillStyle = "#20242a";
    roundRect(ctx, -4, -bodyWid / 2 + 4, 14, bodyWid - 8, 4);
    ctx.fill();
  } else if (shape === "fin") {
    ctx.fillStyle = "#20242a";
    roundRect(ctx, -6, -bodyWid / 2 + 4, 16, bodyWid - 8, 5);
    ctx.fill();
    ctx.fillStyle = "#3d2a63";
    ctx.fillRect(-bodyLen / 2 - 5, -bodyWid / 2 - 2, 6, bodyWid + 4);
  } else if (shape === "long") {
    ctx.fillStyle = "#20242a";
    roundRect(ctx, -10, -bodyWid / 2 + 4, 20, bodyWid - 8, 5);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(-bodyLen / 2 + 6, -2, bodyLen - 12, 4);
  } else {
    // Coupe ramping.
    ctx.fillStyle = "#20242a";
    roundRect(ctx, -2, -bodyWid / 2 + 4, 15, bodyWid - 8, 5);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.fillRect(-bodyLen / 2 + 5, -2, bodyLen - 10, 4);
  }
  // Sorot lampu depan.
  ctx.fillStyle = "rgba(255,250,200,0.9)";
  ctx.fillRect(bodyLen / 2 - 2, -bodyWid / 2 + 3, 3, 4);
  ctx.fillRect(bodyLen / 2 - 2, bodyWid / 2 - 7, 3, 4);
  // Tanda pemain: cincin putih di sekeliling mobil kuning.
  if (isPlayer) {
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 2;
    roundRect(ctx, -bodyLen / 2 - 4, -bodyWid / 2 - 4, bodyLen + 8, bodyWid + 8, 9);
    ctx.stroke();
    // Panah kecil di atas mobil pemain.
    ctx.fillStyle = "#f2c200";
    ctx.beginPath();
    ctx.moveTo(0, -bodyWid / 2 - 16);
    ctx.lineTo(-6, -bodyWid / 2 - 26);
    ctx.lineTo(6, -bodyWid / 2 - 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, race, cam) {
  const z = cam.zoom;
  ctx.save();
  ctx.translate(VIEW_W / 2 - cam.x * z, VIEW_H / 2 - cam.y * z);
  ctx.scale(z, z);
  for (const s of race.sparks) {
    ctx.fillStyle = "rgba(255,170,60," + (s.life / s.maxLife) + ")";
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const c of race.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.restore();
}

function drawSpeedLines(ctx, speed) {
  if (speed < 380) return;
  const a = Math.min(0.35, (speed - 380) / 900);
  ctx.strokeStyle = "rgba(255,255,255," + a + ")";
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const y = (i * 137) % VIEW_H;
    const len = 40 + ((i * 53) % 60);
    ctx.beginPath();
    ctx.moveTo(6, y);
    ctx.lineTo(6 + len, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(VIEW_W - 6, (y + 300) % VIEW_H);
    ctx.lineTo(VIEW_W - 6 - len, (y + 300) % VIEW_H);
    ctx.stroke();
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = "rgba(12,10,14,0.62)";
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawHUD(ctx, race) {
  const p = race.player;
  const pos = race.positionOf(p);
  const kmh = Math.round(Math.abs(p.speed) * 0.36);
  ctx.textBaseline = "alphabetic";
  // Kiri atas: penghitung putaran + putaran tercepat.
  panel(ctx, 18, 16, 190, 84);
  ctx.fillStyle = "#f5efe2";
  ctx.font = "bold 34px Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("LAP " + Math.min(p.lap, TOTAL_LAPS) + "/" + TOTAL_LAPS, 34, 52);
  ctx.fillStyle = "#ffcf5e";
  ctx.font = "bold 16px Arial, sans-serif";
  const best = p.bestLap === Infinity ? "--:--.--" : fmtTime(p.bestLap);
  ctx.fillText("TERCEPAT  " + best, 34, 80);
  // Kanan atas: kecepatan + posisi.
  panel(ctx, VIEW_W - 218, 16, 200, 84);
  ctx.fillStyle = "#f5efe2";
  ctx.font = "bold 34px Arial, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(kmh + " km/j", VIEW_W - 34, 52);
  ctx.fillStyle = "#7ad0ff";
  ctx.font = "bold 18px Arial, sans-serif";
  ctx.fillText("POS " + pos + "/6", VIEW_W - 34, 80);
  ctx.textAlign = "left";
  // Tengah atas: jam balapan + jarak ke mobil depan.
  panel(ctx, VIEW_W / 2 - 120, 16, 240, 64);
  ctx.fillStyle = "#f5efe2";
  ctx.font = "bold 26px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(fmtTime(race.time), VIEW_W / 2, 44);
  ctx.fillStyle = "#c9bfa8";
  ctx.font = "bold 14px Arial, sans-serif";
  const gap = race.gapToAhead(p);
  const gapText = pos === 1 ? "MEMIMPIN BALAPAN" : "JARAK DEPAN  +" + gap.toFixed(2) + " dtk";
  ctx.fillText(gapText, VIEW_W / 2, 66);
  ctx.textAlign = "left";
  // Pesan bawah.
  const now = race.time;
  const msg = [...race.messages].reverse().find((m) => m.until > now);
  if (msg) {
    ctx.font = "bold 20px Arial, sans-serif";
    const w = ctx.measureText(msg.text).width + 36;
    panel(ctx, VIEW_W / 2 - w / 2, VIEW_H - 58, w, 40);
    ctx.fillStyle = "#ffe9a8";
    ctx.textAlign = "center";
    ctx.fillText(msg.text, VIEW_W / 2, VIEW_H - 30);
    ctx.textAlign = "left";
  }
  // Petunjuk suara + jeda.
  ctx.fillStyle = "rgba(245,239,226,0.75)";
  ctx.font = "13px Arial, sans-serif";
  ctx.fillText("M: suara  •  P: jeda  •  R: ulang", 18, VIEW_H - 18);
}

function drawLights(ctx, race) {
  const cx = VIEW_W / 2;
  const cy = 130;
  panel(ctx, cx - 105, cy - 30, 210, 60);
  for (let i = 0; i < 3; i++) {
    const lit = i < race.lights;
    ctx.fillStyle = lit ? "#ff2a2a" : "#4a2020";
    ctx.beginPath();
    ctx.arc(cx - 60 + i * 60, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = "rgba(255,60,60,0.35)";
      ctx.beginPath();
      ctx.arc(cx - 60 + i * 60, cy, 25, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTitle(ctx, race) {
  ctx.fillStyle = "rgba(10,8,20,0.45)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffcf5e";
  ctx.font = "bold 26px Arial, sans-serif";
  ctx.fillText("SIRKUIT KARANG SENJA  •  3 PUTARAN  •  6 PEMBALAP", VIEW_W / 2, 150);
  ctx.fillStyle = "#f5efe2";
  ctx.font = "bold 72px Arial, sans-serif";
  ctx.fillText("KARANG SENJA", VIEW_W / 2, 235);
  ctx.font = "bold 72px Arial, sans-serif";
  ctx.fillStyle = "#ff8a3c";
  ctx.fillText("GRAND PRIX", VIEW_W / 2, 310);
  ctx.fillStyle = "#e8dcc0";
  ctx.font = "20px Arial, sans-serif";
  ctx.fillText("Balapan senja di tepi tebing laut. Kalahkan lima rival, menangkan tiga putaran.", VIEW_W / 2, 360);
  // Tombol mulai.
  const bx = VIEW_W / 2 - 170;
  const by = 420;
  ctx.fillStyle = "#f2c200";
  roundRect(ctx, bx, by, 340, 64, 14);
  ctx.fill();
  ctx.fillStyle = "#1c1a18";
  ctx.font = "bold 28px Arial, sans-serif";
  ctx.fillText("MULAI BALAPAN", VIEW_W / 2, by + 42);
  ctx.fillStyle = "#f5efe2";
  ctx.font = "17px Arial, sans-serif";
  ctx.fillText("Panah / WASD: gas, rem, setir  •  Spasi: rem  •  P: jeda  •  R: ulang  •  M: suara", VIEW_W / 2, 530);
  ctx.fillText("Slipstream di belakang rival, lalu salip. Petak jingga memberi dorongan.", VIEW_W / 2, 560);
  ctx.textAlign = "left";
  return { x: bx, y: by, w: 340, h: 64 };
}

function drawResults(ctx, race) {
  ctx.fillStyle = "rgba(10,8,20,0.55)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const p = race.player;
  const pos = race.positionOf(p);
  // Panel diperlebar supaya kolom tiga waktu putaran muat di dalam panel:
  // panel 900 lebar (x 190..1090), kolom PUTARAN mulai di px+552 dengan
  // font 16px dan spasi tunggal, sehingga tiga waktu ("0:17.67 0:16.65
  // 0:17.33") berakhir jauh sebelum tepi kanan panel.
  const px = VIEW_W / 2 - 450;
  const py = 96;
  panel(ctx, px, py, 900, 520);
  ctx.textAlign = "center";
  ctx.fillStyle = pos === 1 ? "#ffcf5e" : "#f5efe2";
  ctx.font = "bold 40px Arial, sans-serif";
  ctx.fillText(pos === 1 ? "KAMU MENANG!" : "FINIS — POSISI " + pos + " DARI 6", VIEW_W / 2, py + 58);
  ctx.fillStyle = "#e8dcc0";
  ctx.font = "20px Arial, sans-serif";
  ctx.fillText("Karang Senja Grand Prix  •  Waktu total  " + fmtTime(p.finishTime || race.time), VIEW_W / 2, py + 92);
  // Tabel papan hasil. Kolom: POS px+28, PEMBALAP px+84, TOTAL px+300,
  // TERCEPAT px+424, PUTARAN px+552 (font 16px, spasi tunggal).
  ctx.font = "bold 17px Arial, sans-serif";
  ctx.textAlign = "left";
  let y = py + 138;
  ctx.fillStyle = "#c9bfa8";
  ctx.fillText("POS", px + 28, y);
  ctx.fillText("PEMBALAP", px + 84, y);
  ctx.fillText("TOTAL", px + 300, y);
  ctx.fillText("TERCEPAT", px + 424, y);
  ctx.fillText("PUTARAN", px + 552, y);
  y += 12;
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.beginPath();
  ctx.moveTo(px + 28, y);
  ctx.lineTo(px + 872, y);
  ctx.stroke();
  y += 30;
  race.standings.forEach((c, i) => {
    const isP = c.isPlayer;
    ctx.fillStyle = isP ? "#ffcf5e" : "#f5efe2";
    ctx.font = (isP ? "bold " : "") + "18px Arial, sans-serif";
    ctx.fillText(String(i + 1), px + 28, y);
    ctx.fillStyle = c.color;
    ctx.fillRect(px + 56, y - 13, 16, 12);
    ctx.fillStyle = isP ? "#ffcf5e" : "#f5efe2";
    ctx.fillText(c.name + (isP ? "  (KAMU)" : ""), px + 84, y);
    const total = c.finished ? fmtTime(c.finishTime) : "—";
    ctx.fillText(total, px + 300, y);
    ctx.fillText(c.bestLap === Infinity ? "--" : fmtTime(c.bestLap), px + 424, y);
    // Waktu tiap putaran digambar dengan font lebih kecil dan spasi
    // tunggal agar ketiganya muat di dalam panel.
    ctx.font = (isP ? "bold " : "") + "16px Arial, sans-serif";
    ctx.fillText(
      c.lapTimes.map((t) => fmtTime(t)).join(" ") || "--",
      px + 552,
      y
    );
    y += 30;
  });
  // Putaran tercepat pemain ditandai.
  const bestIdx = p.lapTimes.indexOf(p.bestLap);
  if (bestIdx >= 0) {
    ctx.fillStyle = "#ffcf5e";
    ctx.font = "bold 17px Arial, sans-serif";
    ctx.fillText(
      "★ Putaran tercepatmu: putaran " + (bestIdx + 1) + " — " + fmtTime(p.bestLap),
      px + 28,
      y + 8
    );
    y += 30;
  }
  ctx.fillStyle = "#e8dcc0";
  ctx.font = "17px Arial, sans-serif";
  ctx.fillText("Jumlah menyalip: " + race.overtakes, px + 28, y + 10);
  // Tombol balapan lagi.
  const bx = VIEW_W / 2 - 150;
  const by = py + 520 - 66;
  ctx.fillStyle = "#f2c200";
  roundRect(ctx, bx, by, 300, 52, 12);
  ctx.fill();
  ctx.fillStyle = "#1c1a18";
  ctx.font = "bold 24px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BALAPAN LAGI", VIEW_W / 2, by + 35);
  ctx.textAlign = "left";
  return { x: bx, y: by, w: 300, h: 52 };
}

function drawPaused(ctx) {
  ctx.fillStyle = "rgba(10,8,20,0.5)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f5efe2";
  ctx.font = "bold 48px Arial, sans-serif";
  ctx.fillText("JEDA", VIEW_W / 2, 320);
  ctx.font = "20px Arial, sans-serif";
  ctx.fillText("Tekan P untuk lanjut, R untuk mengulang balapan", VIEW_W / 2, 370);
  ctx.textAlign = "left";
}

// Gambar satu bingkai penuh. Mengembalikan rect tombol aktif (bila ada).
export function draw(ctx, race, cam, time) {
  ctx.save();
  if (race.cameraShake > 0.3) {
    ctx.translate(
      (Math.random() - 0.5) * race.cameraShake,
      (Math.random() - 0.5) * race.cameraShake
    );
  }
  drawBackground(ctx, cam);
  drawTrack(ctx, race.track, cam, time);
  drawSkids(ctx, race, cam);
  // Mobil: rival dulu, pemain paling akhir agar selalu terlihat.
  const ordered = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const c of ordered) drawCar(ctx, c, cam, c.isPlayer);
  drawParticles(ctx, race, cam);
  drawSpeedLines(ctx, Math.abs(race.player.speed));
  ctx.restore();

  let button = null;
  if (race.state === "title") {
    button = drawTitle(ctx, race);
  } else if (race.state === "countdown") {
    drawLights(ctx, race);
    drawHUD(ctx, race);
  } else if (race.state === "paused") {
    drawHUD(ctx, race);
    drawPaused(ctx);
  } else if (race.state === "finished") {
    drawHUD(ctx, race);
    button = drawResults(ctx, race);
  } else {
    drawHUD(ctx, race);
    if (race.lights > 0) drawLights(ctx, race);
  }
  return button;
}

export { VIEW_W, VIEW_H };
