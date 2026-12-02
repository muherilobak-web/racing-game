// track.js — Bentuk dan data Sirkuit Karang Senja.
//
// Sirkuit tertutup berbentuk kuda laut: lurus panjang di tepi tebing di sisi
// kanan (laut di sebelah timur), tikungan S yang mengalir di tengah, dan
// tikungan jepit rambut yang tajam di ujung bawah kiri. Garis tengah sirkuit
// dibuat dari titik-titik kontrol yang dihaluskan dengan spline Catmull-Rom,
// lalu dicuplik menjadi titik-titik berjarak rata untuk keperluan fisika,
// kecerdasan rival, dan gambar.

export const TRACK_HALF_WIDTH = 48;
export const WORLD_W = 2000;
export const WORLD_H = 1500;

// Titik kontrol garis tengah, dalam urutan arah balap. Titik pertama adalah
// garis start/finis di ujung bawah lurus tebing; mobil melaju ke utara.
const CONTROL_POINTS = [
  [1700, 1230],
  [1700, 900],
  [1700, 550],
  [1650, 330],
  [1420, 250],
  [1120, 235],
  [880, 260],
  [700, 340],
  [580, 480],
  [565, 620],
  [740, 690],
  [900, 790],
  [860, 930],
  [1000, 1010],
  [1150, 1080],
  [1290, 1190],
  [1000, 1200],
  [700, 1190],
  [500, 1185],
  [380, 1245],
  [430, 1300],
  [700, 1305],
  [1100, 1300],
  [1450, 1290],
  [1680, 1280],
];

const SAMPLES_PER_SEGMENT = 20;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

function buildSamples() {
  const n = CONTROL_POINTS.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      raw.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  // Jarak kumulatif sepanjang garis tengah.
  const samples = [];
  let dist = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    samples.push({ x: a[0], y: a[1], arc: dist, angle: 0, curv: 0, limit: 0 });
    dist += segLen;
  }
  const totalLength = dist;
  // Arah garis tengah dan kelengkungan tiap cuplikan.
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    const s = samples[i];
    s.angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    let dAngle = next.angle - prev.angle;
    // Sudut dihitung setelah semua arah terisi; pakai selisih arah tetangga.
    void dAngle;
  }
  // Hitung ulang arah dan kelengkungan dengan dua lintasan agar konsisten.
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    samples[i].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
  }
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    let d = next.angle - prev.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const ds = Math.max(1, next.arc - prev.arc);
    // ds bisa negatif di titik bungkus; pakai panjang segmen rata-rata.
    const step = totalLength / samples.length;
    samples[i].curv = d / (2 * step);
    void ds;
  }
  // Batas kecepatan tiap cuplikan: lihat kelengkungan 25 cuplikan ke depan.
  const LAT_ACCEL = 1500;
  for (let i = 0; i < samples.length; i++) {
    let worst = 560;
    for (let k = 0; k < 26; k++) {
      const s = samples[(i + k) % samples.length];
      const r = Math.abs(s.curv) < 0.00005 ? 100000 : 1 / Math.abs(s.curv);
      const v = Math.sqrt(LAT_ACCEL * r);
      if (v < worst) worst = v;
    }
    samples[i].limit = Math.max(150, Math.min(560, worst));
  }
  // Jarak busur tiap titik kontrol (untuk menandai wilayah jepit rambut).
  const controlArc = [];
  for (let i = 0; i < n; i++) {
    controlArc.push(samples[i * SAMPLES_PER_SEGMENT].arc);
  }
  return { samples, totalLength, controlArc };
}

// Tiga petak dorongan di lurus tebing. lateral positif = sisi kiri arah laju
// (sisi dalam tikungan berikutnya, yang berbelok ke kiri).
const BOOST_PADS = [
  { arc: 200, lateral: 14, length: 70, width: 30 },
  { arc: 420, lateral: -14, length: 70, width: 30 },
  { arc: 640, lateral: 14, length: 70, width: 30 },
];

export function buildTrack() {
  const { samples, totalLength, controlArc } = buildSamples();
  return {
    samples,
    totalLength,
    controlArc,
    halfWidth: TRACK_HALF_WIDTH,
    // Tikungan jepit rambut: dari masuk (titik kontrol 18) sampai keluar (21).
    hairpin: { start: controlArc[18], end: controlArc[21] },
    // Lurus tebing: dari garis start sampai tikungan kanan atas.
    cliff: { start: 0, end: controlArc[3] },
    pads: BOOST_PADS,
    startAngle: samples[0].angle,
  };
}

// Titik pada garis tengah pada jarak busur tertentu (0..totalLength).
export function pointAtArc(track, arc) {
  const L = track.totalLength;
  let a = arc % L;
  if (a < 0) a += L;
  const samples = track.samples;
  // Pencarian linear cukup cepat untuk 500 cuplikan.
  let idx = 0;
  for (let i = 0; i < samples.length; i++) {
    if (samples[i].arc <= a) idx = i;
    else break;
  }
  const s0 = samples[idx];
  const s1 = samples[(idx + 1) % samples.length];
  const segLen = s1.arc > s0.arc ? s1.arc - s0.arc : L - s0.arc + s1.arc;
  const t = segLen > 0 ? (a - s0.arc) / segLen : 0;
  return {
    x: s0.x + (s1.x - s0.x) * t,
    y: s0.y + (s1.y - s0.y) * t,
    angle: s0.angle,
    index: idx,
    limit: s0.limit,
  };
}

// Cuplikan terdekat dari sebuah posisi. Mengembalikan jarak busur, posisi
// lateral (positif = kiri arah laju), dan titik terdekat di garis tengah.
export function nearestOnTrack(track, x, y, hintIndex) {
  const samples = track.samples;
  const n = samples.length;
  let best = -1;
  let bestD2 = Infinity;
  // Mulai dari petunjuk (posisi terakhir) lalu melebar; bila terlalu jauh,
  // pindai seluruh sirkuit.
  const hint = hintIndex === undefined ? 0 : hintIndex;
  const window = 80;
  for (let k = -window; k <= window; k++) {
    const i = (hint + k + n * 2) % n;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  if (bestD2 > 40000) {
    for (let i = 0; i < n; i++) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }
  const s = samples[best];
  const dx = Math.cos(s.angle);
  const dy = Math.sin(s.angle);
  // Normal kiri: (dy, -dx) pada koordinat layar (y ke bawah).
  const nx = dy;
  const ny = -dx;
  const lateral = (x - s.x) * nx + (y - s.y) * ny;
  return { index: best, arc: s.arc, lateral, x: s.x, y: s.y, angle: s.angle };
}
