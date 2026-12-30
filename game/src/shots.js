// shots.js — mode screenshot deterministik untuk dossier make.fun.
// Buka game dengan ?shot=start|play|sweep|end&seed=1 untuk mendapatkan
// state beku yang selalu menampilkan: sheet dari atas, house, stone KEDUA
// tim di sekitar house, brush trail yang jelas, dan scoreboard
// END / HAMMER / skor kedua tim.
// - start : pemain membidik (garis putus-putus + power meter) di end 1.
// - play  : tengah end 2, banyak stone berebut house.
// - sweep : stone Senja meluncur disapu dua penyapu, trail besar.
// - end   : end selesai, papan skor per-end tampil di atas sheet.

import { HOUSE, LINES, SHEET, STONE } from "./config.js";
import { createStone } from "./physics.js";

// RNG deterministik dari seed (mulberry32).
export function seededRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function frozenStone(team, x, y, rotation, rand) {
  const stone = createStone(team, x, y);
  stone.thrown = true;
  stone.crossedHog = true;
  stone.touchedStone = true;
  stone.rotation = rotation + (rand() - 0.5) * 0.3;
  return stone;
}

// Jejak sapuan melengkung dari sebelum hog line menuju house.
function makeBrushTrail(endX, endY, bend) {
  const points = [];
  const startX = 640;
  const startY = SHEET.centerY + bend * 1.6;
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const x = startX + (endX - startX) * t;
    const y =
      startY + (endY - startY) * t + Math.sin(t * Math.PI) * bend * 0.55;
    points.push({ x, y });
  }
  return points;
}

// Stone kedua tim di sekitar house — dipakai semua shot agar unsur
// "stones kedua tim di sekitar house" selalu terlihat.
function houseStones(rand, layout) {
  return layout.map(([team, dx, dy, rot]) =>
    frozenStone(team, HOUSE.x + dx, HOUSE.y + dy, rot, rand),
  );
}

const LAYOUTS = {
  start: [
    ["embun", -38, -44, 0.4],
    ["senja", 30, 52, 1.9],
    ["embun", 74, -18, 2.6],
    ["senja", -96, 30, 0.9],
  ],
  play: [
    ["senja", -14, 18, 0.7],
    ["embun", 26, -30, 2.2],
    ["senja", 58, 44, 1.4],
    ["embun", -64, -52, 3.0],
    ["senja", -118, -8, 0.2],
    ["embun", 96, 26, 1.1],
    ["senja", 12, -86, 2.8],
  ],
  sweep: [
    ["embun", -22, -26, 1.6],
    ["senja", 44, 38, 0.5],
    ["embun", 82, -44, 2.4],
    ["senja", -88, 58, 3.1],
  ],
  end: [
    ["senja", -10, 12, 0.8],
    ["senja", 34, -36, 2.0],
    ["embun", 66, 30, 1.3],
    ["embun", -58, -64, 2.7],
    ["senja", 104, -6, 0.3],
    ["embun", -112, 22, 1.8],
  ],
};

// Terapkan shot ke state permainan (state dibuat oleh main.js).
// Mengembalikan true bila shot dikenali.
export function applyShotMode(state, shot, seed = 1) {
  if (!LAYOUTS[shot]) return false;
  const rand = seededRandom(seed * 7919 + shot.length * 131);
  state.shotMode = shot;
  state.paused = false;
  state.sweeping = false;
  state.activeStoneId = null;

  if (shot === "start") {
    state.end = 1;
    state.scores = { senja: 0, embun: 0 };
    state.endScores = [];
    state.hammer = "senja";
    state.currentTeam = "senja";
    state.stonesThrown = { senja: 2, embun: 2 };
    state.stones = houseStones(rand, LAYOUTS.start);
    state.phase = "aim";
    state.aimAngle = -0.045;
    state.power = 64;
    state.curlDir = 1;
    state.sweepTrail = makeBrushTrail(HOUSE.x - 150, HOUSE.y + 66, 34);
    state.message = "Giliran Senja — bidik ke button, tahan untuk power!";
    state.bannerText = "";
  } else if (shot === "play") {
    state.end = 3;
    state.scores = { senja: 2, embun: 1 };
    state.endScores = [
      { senja: 0, embun: 1 },
      { senja: 2, embun: 0 },
    ];
    state.hammer = "embun";
    state.currentTeam = "embun";
    state.stonesThrown = { senja: 4, embun: 3 };
    state.stones = houseStones(rand, LAYOUTS.play);
    state.phase = "aiThink";
    state.aimAngle = 0.03;
    state.power = 71;
    state.curlDir = -1;
    state.sweepTrail = makeBrushTrail(HOUSE.x - 120, HOUSE.y - 40, -30);
    state.message = "Embun membaca house… takeout atau draw?";
    state.bannerText = "";
  } else if (shot === "sweep") {
    state.end = 3;
    state.scores = { senja: 3, embun: 2 };
    state.endScores = [
      { senja: 3, embun: 0 },
      { senja: 0, embun: 2 },
    ];
    state.hammer = "senja";
    state.currentTeam = "senja";
    state.stonesThrown = { senja: 3, embun: 3 };
    state.stones = houseStones(rand, LAYOUTS.sweep);
    // Stone aktif meluncur menuju house, disapu dua penyapu.
    const sliding = frozenStone("senja", 852, SHEET.centerY + 58, 0.9, rand);
    sliding.vx = 430;
    sliding.vy = -46;
    sliding.moving = true;
    sliding.curlDir = -1;
    state.stones.push(sliding);
    state.activeStoneId = sliding.id;
    state.sweeping = true;
    state.phase = "sliding";
    state.aimAngle = -0.06;
    state.power = 66;
    state.curlDir = -1;
    state.sweepTrail = makeBrushTrail(sliding.x + 34, sliding.y - 4, 44);
    state.message = "SWEEP! Tahan S / Shift — stone meluncur lebih jauh!";
    state.bannerText = "";
  } else if (shot === "end") {
    state.end = 4;
    state.scores = { senja: 5, embun: 3 };
    state.endScores = [
      { senja: 3, embun: 0 },
      { senja: 0, embun: 2 },
      { senja: 0, embun: 1 },
      { senja: 2, embun: 0 },
    ];
    state.hammer = "embun";
    state.currentTeam = "senja";
    state.stonesThrown = { senja: 4, embun: 4 };
    state.stones = houseStones(rand, LAYOUTS.end);
    state.phase = "matchEnd";
    state.aimAngle = 0;
    state.power = 62;
    state.curlDir = 1;
    state.sweepTrail = makeBrushTrail(HOUSE.x - 96, HOUSE.y + 30, 28);
    state.message = "";
    state.bannerText = "🏆 Senja menang 5 — 3!";
  }

  // Pastikan stone tidak tumpang tindih persis dengan garis hack dsb.
  for (const stone of state.stones) {
    stone.radius = STONE.radius;
    if (stone.x < LINES.farHogX && stone.id !== state.activeStoneId) {
      stone.x = Math.max(stone.x, LINES.farHogX + 24);
    }
  }
  return true;
}

// Baca parameter shot dari URL (?shot=play&seed=1).
export function readShotParams(search) {
  const params = new URLSearchParams(search || "");
  const shot = params.get("shot");
  const seed = Number.parseInt(params.get("seed") || "1", 10);
  return {
    shot: LAYOUTS[shot] ? shot : null,
    seed: Number.isFinite(seed) ? seed : 1,
  };
}
