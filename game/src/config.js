// config.js — semua konstanta Embun Senja Curling Club dalam satu tempat.
// Koordinat memakai piksel canvas 1280x720, sheet membentang kiri -> kanan:
// hack di kiri, house di kanan, dilihat dari atas (top-down).

export const CANVAS = { width: 1280, height: 720 };

// Sheet es: area bermain di bawah scoreboard.
export const SHEET = {
  left: 56,
  right: 1224,
  top: 104,
  bottom: 656,
  centerY: 380,
};

// Garis-garis resmi yang digambar di sheet.
export const LINES = {
  hackX: 150, // titik lempar (hack)
  nearHogX: 330, // hog line dekat
  farHogX: 826, // hog line jauh: stone harus melewatinya agar tetap hidup
  teeX: 1012, // tee line melewati tengah house
  backX: 1152, // back line: stone yang lewat sepenuhnya keluar
};

// House: empat ring konsentris di sekitar tee.
export const HOUSE = {
  x: 1012,
  y: 380,
  radius: 132,
  rings: [
    { radius: 132, color: "#2b7fb8" }, // ring luar biru
    { radius: 99, color: "#f4fafe" }, // putih
    { radius: 66, color: "#d64541" }, // merah
    { radius: 33, color: "#f4fafe" }, // button putih
  ],
  buttonRadius: 7,
};

export const STONE = {
  radius: 17,
  // Kecepatan awal dari power 0..100 (px/detik).
  minSpeed: 300,
  maxSpeed: 800,
};

// Fisika es.
export const PHYSICS = {
  // Perlambatan gesek dasar (px/detik^2). Draw ke house ~860px butuh
  // v = sqrt(2*a*d) ≈ 600 px/detik, yaitu power sekitar 62%.
  friction: 208,
  // Sweeping memanaskan es: gesekan turun ke 52% sehingga stone lebih jauh.
  sweepFrictionFactor: 0.52,
  // Curl: percepatan menyamping maksimum saat stone hampir berhenti.
  // Menguat saat melambat — ciri khas curling sungguhan.
  curlAccel: 34,
  // Sweeping juga meluruskan garis (curl tinggal 35%).
  sweepCurlFactor: 0.35,
  // Di bawah kecepatan ini stone dianggap berhenti.
  stopSpeed: 7,
  // Tabrakan antar stone: hampir elastis, sedikit kehilangan energi.
  restitution: 0.93,
  tangentialKeep: 0.985,
};

// Struktur pertandingan.
export const MATCH = {
  ends: 4,
  stonesPerTeam: 4,
  aiThinkMs: 1100, // jeda AI "berpikir" sebelum melempar
  endBannerMs: 3400, // lama papan skor end ditampilkan
};

// Dua tim: Senja (amber, pemain) vs Embun (teal, AI).
export const TEAMS = {
  senja: {
    id: "senja",
    name: "Senja",
    label: "SENJA",
    isHuman: true,
    stone: "#ffb340",
    stoneDark: "#c47b12",
    handle: "#7a4a08",
    text: "#ffd88a",
  },
  embun: {
    id: "embun",
    name: "Embun",
    label: "EMBUN",
    isHuman: false,
    stone: "#2fd4c4",
    stoneDark: "#128a7e",
    handle: "#075e55",
    text: "#9ff0e4",
  },
};

export const TEAM_IDS = ["senja", "embun"];

export function otherTeam(teamId) {
  return teamId === "senja" ? "embun" : "senja";
}

// Power 0..100 -> kecepatan awal stone.
export function powerToSpeed(power) {
  const t = Math.max(0, Math.min(100, power)) / 100;
  return STONE.minSpeed + t * (STONE.maxSpeed - STONE.minSpeed);
}

// Kecepatan yang dibutuhkan agar stone berhenti tepat sejauh `distance`,
// dengan gesekan tertentu (dipakai AI untuk draw/guard).
export function speedForDistance(distance, friction = PHYSICS.friction) {
  return Math.sqrt(2 * friction * Math.max(0, distance));
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}
