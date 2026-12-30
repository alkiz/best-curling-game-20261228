// physics.js — simulasi stone di atas es.
// - Gesekan konstan memperlambat stone.
// - Curl: gaya menyamping tegak lurus arah gerak, MENGUAT saat stone
//   melambat (seperti curling asli), arahnya dari putaran handle.
// - Sweeping mengurangi gesekan dan meluruskan curl.
// - Tabrakan stone-stone elastis (massa sama) dengan sedikit redaman.
// - Stone yang keluar sheet / lewat back line / berhenti sebelum hog line
//   jauh dikeluarkan dari permainan.

import { SHEET, LINES, STONE, PHYSICS, clamp } from "./config.js";

let nextStoneId = 1;

export function createStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: STONE.radius,
    curlDir: 1, // +1 curl ke kanan arah gerak, -1 ke kiri
    rotation: Math.random() * Math.PI * 2,
    active: true, // masih hidup di sheet
    moving: false,
    thrown: false,
    touchedStone: false, // pernah menyentuh stone lain (pengecualian hog line)
    crossedHog: false,
  };
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function launchStone(stone, angle, speed, curlDir) {
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.curlDir = curlDir >= 0 ? 1 : -1;
  stone.moving = true;
  stone.thrown = true;
  stone.touchedStone = false;
  stone.crossedHog = stone.x >= LINES.farHogX;
}

// Satu langkah fisika untuk satu stone. `sweeping` hanya berpengaruh pada
// stone yang sedang dilempar (yang disapu dua penyapu di depannya).
export function stepStone(stone, dt, sweeping) {
  if (!stone.active || !stone.moving) return;
  const speed = stoneSpeed(stone);
  if (speed <= PHYSICS.stopSpeed) {
    stopStone(stone);
    return;
  }

  const dirX = stone.vx / speed;
  const dirY = stone.vy / speed;

  // --- Curl menyamping, menguat saat melambat ---
  // Faktor 0 saat kencang, mendekati 1 saat hampir berhenti.
  const slowFactor = clamp(1 - speed / 780, 0, 1);
  const curlStrength =
    PHYSICS.curlAccel *
    (0.25 + 0.75 * slowFactor * slowFactor) *
    (sweeping ? PHYSICS.sweepCurlFactor : 1);
  // Tegak lurus arah gerak; curlDir memilih sisi.
  const perpX = -dirY * stone.curlDir;
  const perpY = dirX * stone.curlDir;
  stone.vx += perpX * curlStrength * dt;
  stone.vy += perpY * curlStrength * dt;

  // --- Gesekan melawan arah gerak ---
  const friction =
    PHYSICS.friction * (sweeping ? PHYSICS.sweepFrictionFactor : 1);
  const newSpeed = Math.max(0, speed - friction * dt);
  if (newSpeed <= PHYSICS.stopSpeed) {
    // Geser sisa jarak kecil terakhir lalu berhenti.
    stone.x += dirX * (speed * dt * 0.5);
    stone.y += dirY * (speed * dt * 0.5);
    stopStone(stone);
    return;
  }
  const scale = newSpeed / speed;
  stone.vx *= scale;
  stone.vy *= scale;

  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  // Handle berputar mengikuti arah curl.
  stone.rotation += stone.curlDir * dt * (0.6 + speed / 260);

  if (stone.x >= LINES.farHogX) stone.crossedHog = true;
  checkOutOfBounds(stone);
}

export function stopStone(stone) {
  stone.vx = 0;
  stone.vy = 0;
  stone.moving = false;
}

// Stone keluar bila: melewati back line sepenuhnya, menyentuh tepi samping
// sheet, atau berhenti sebelum hog line jauh tanpa menyentuh stone lain.
export function checkOutOfBounds(stone) {
  if (!stone.active) return false;
  const r = stone.radius;
  const pastBack = stone.x - r > LINES.backX;
  const offSide = stone.y - r < SHEET.top || stone.y + r > SHEET.bottom;
  const offEnd = stone.x + r < SHEET.left || stone.x - r > SHEET.right;
  if (pastBack || offSide || offEnd) {
    stone.active = false;
    stopStone(stone);
    return true;
  }
  return false;
}

// Dipanggil saat semua stone berhenti: terapkan aturan hog line.
export function applyHogLineRule(stones) {
  for (const stone of stones) {
    if (!stone.active || !stone.thrown) continue;
    if (!stone.crossedHog && !stone.touchedStone && stone.x < LINES.farHogX) {
      stone.active = false;
    }
    checkOutOfBounds(stone);
  }
}

// Tabrakan elastis semua pasangan stone. Mengembalikan daftar kejadian
// {a, b, impact} untuk bunyi/efek; impact = kecepatan relatif saat kena.
export function collideStones(stones) {
  const hits = [];
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.active) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.active) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.radius + b.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist || distSq === 0) continue;

      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;

      // Pisahkan tumpang tindih supaya tidak lengket.
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      // Kecepatan relatif sepanjang normal.
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const relNormal = rvx * nx + rvy * ny;
      if (relNormal >= 0) continue; // sudah menjauh

      // Massa sama: tukar komponen normal, redam dengan restitusi.
      const impulse = (-(1 + PHYSICS.restitution) * relNormal) / 2;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;

      // Sedikit gesekan tangensial + putaran baru dari benturan miring.
      const tx = -ny;
      const ty = nx;
      const relTangent = rvx * tx + rvy * ty;
      a.vx += tx * relTangent * (1 - PHYSICS.tangentialKeep) * 0.5;
      a.vy += ty * relTangent * (1 - PHYSICS.tangentialKeep) * 0.5;
      b.vx -= tx * relTangent * (1 - PHYSICS.tangentialKeep) * 0.5;
      b.vy -= ty * relTangent * (1 - PHYSICS.tangentialKeep) * 0.5;
      if (Math.abs(relTangent) > 30) {
        a.curlDir = relTangent > 0 ? 1 : -1;
        b.curlDir = relTangent > 0 ? -1 : 1;
      }

      a.moving = stoneSpeed(a) > PHYSICS.stopSpeed;
      b.moving = stoneSpeed(b) > PHYSICS.stopSpeed;
      a.touchedStone = true;
      b.touchedStone = true;
      hits.push({ a, b, impact: -relNormal });
    }
  }
  return hits;
}

// Langkah fisika penuh satu frame dengan substep agar tabrakan akurat
// pada kecepatan takeout. Mengembalikan semua kejadian benturan.
export function stepPhysics(stones, dt, sweepingStoneId, sweeping) {
  const hits = [];
  const substeps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const subDt = dt / substeps;
  for (let s = 0; s < substeps; s++) {
    for (const stone of stones) {
      const isSwept = sweeping && stone.id === sweepingStoneId;
      stepStone(stone, subDt, isSwept);
    }
    hits.push(...collideStones(stones));
    for (const stone of stones) {
      if (stone.active && stone.moving && stoneSpeed(stone) <= PHYSICS.stopSpeed) {
        stopStone(stone);
      }
      if (stone.active) checkOutOfBounds(stone);
    }
  }
  return hits;
}

export function anyStoneMoving(stones) {
  return stones.some((s) => s.active && s.moving);
}
