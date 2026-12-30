// ai.js — skip AI tim Embun.
// AI membaca posisi stone terdekat ke button lalu memilih:
// - TAKEOUT: stone lawan terdekat mengancam di house -> pukul keluar.
// - GUARD:   AI sedang unggul dekat button -> pasang penjaga di depan house.
// - DRAW:    selain itu, meluncur masuk house mendekati button.
// Setiap lemparan diberi error manusiawi (sudut + power) supaya bisa
// dikalahkan dan tidak terasa seperti robot sempurna.

import {
  HOUSE,
  LINES,
  SHEET,
  STONE,
  PHYSICS,
  speedForDistance,
  clamp,
  distance,
} from "./config.js";

// Stone aktif terdekat ke button, opsional hanya tim tertentu.
export function closestStone(stones, teamId = null) {
  let best = null;
  let bestDist = Infinity;
  for (const stone of stones) {
    if (!stone.active) continue;
    if (teamId && stone.team !== teamId) continue;
    const d = distance(stone.x, stone.y, HOUSE.x, HOUSE.y);
    if (d < bestDist) {
      bestDist = d;
      best = stone;
    }
  }
  return best ? { stone: best, dist: bestDist } : null;
}

function gaussianish() {
  // Rata-rata tiga acak -> sebaran mirip lonceng, rentang -1..1.
  return (Math.random() + Math.random() + Math.random()) / 1.5 - 1;
}

// Ubah titik target + kecepatan jadi sudut/power/curl dari hack,
// dengan kompensasi curl: bidik sedikit melawan arah curl karena
// stone akan membelok saat melambat.
function shotToward(targetX, targetY, speed, curlDir, errorScale) {
  const dx = targetX - LINES.hackX;
  const dy = targetY - SHEET.centerY;
  const dist = Math.hypot(dx, dy);
  // Perkiraan belokan curl total pada lemparan sejauh ini.
  const curlBend = clamp(dist * 0.055, 18, 58) * curlDir;
  const aimY = targetY - curlBend;
  const angle =
    Math.atan2(aimY - SHEET.centerY, dx) + gaussianish() * 0.011 * errorScale;
  const finalSpeed = speed * (1 + gaussianish() * 0.045 * errorScale);
  return { angle, speed: finalSpeed, curlDir };
}

// Pilih lemparan AI. state: {stones, currentTeam, stonesThrown, hammer, end}
// Mengembalikan {kind, label, angle, speed, curlDir}.
export function chooseAiShot(state) {
  const me = state.currentTeam;
  const opponent = me === "senja" ? "embun" : "senja";
  const thrown = state.stonesThrown[me];
  const isLastStone = thrown >= 3;
  const hasHammer = state.hammer === me;

  const closest = closestStone(state.stones);
  const myClosest = closestStone(state.stones, me);
  const oppClosest = closestStone(state.stones, opponent);
  const oppThreat =
    oppClosest && oppClosest.dist < HOUSE.radius + STONE.radius
      ? oppClosest.stone
      : null;
  const iAmShot =
    closest && closest.stone.team === me && closest.dist < HOUSE.radius;

  // --- TAKEOUT: lawan memegang shot di house ---
  if (oppThreat && (!iAmShot || isLastStone)) {
    // Pukul sedikit dari sisi luar supaya stone lawan terpental keluar
    // dan stone AI berpeluang tetap di house (hit and roll sederhana).
    const rollSide = oppThreat.y >= HOUSE.y ? 1 : -1;
    const targetX = oppThreat.x;
    const targetY = oppThreat.y - rollSide * STONE.radius * 0.35;
    const dist = distance(LINES.hackX, SHEET.centerY, targetX, targetY);
    // Kecepatan takeout: cukup untuk sampai + tenaga sisa memukul keluar.
    const speed = speedForDistance(dist + 240);
    const curlDir = targetY >= SHEET.centerY ? -1 : 1;
    const shot = shotToward(targetX, targetY, speed, curlDir, 0.9);
    return { kind: "takeout", label: "Takeout!", ...shot };
  }

  // --- GUARD: AI unggul, lindungi shot-nya (bukan stone terakhir) ---
  if (iAmShot && !isLastStone && Math.random() < 0.75) {
    // Di antara hog line jauh (826) dan tepi house (880).
    const guardX = HOUSE.x - HOUSE.radius - 30;
    const guardY = clamp(
      closest.stone.y + gaussianish() * 26,
      SHEET.centerY - 120,
      SHEET.centerY + 120,
    );
    const dist = distance(LINES.hackX, SHEET.centerY, guardX, guardY);
    const speed = speedForDistance(dist);
    const curlDir = guardY >= SHEET.centerY ? 1 : -1;
    const shot = shotToward(guardX, guardY, speed, curlDir, 1);
    return { kind: "guard", label: "Guard di depan house", ...shot };
  }

  // --- DRAW: masuk house, incar button tapi hindari stone yang ada ---
  let targetX = HOUSE.x + gaussianish() * 22;
  let targetY = HOUSE.y + gaussianish() * 30;
  // Kalau button terhalang stone lawan persis di garis, geser target.
  if (oppThreat && Math.abs(oppThreat.y - HOUSE.y) < 34 && oppThreat.x < HOUSE.x) {
    targetY = HOUSE.y + (oppThreat.y >= HOUSE.y ? -52 : 52);
    targetX = HOUSE.x - 18;
  }
  // Stone terakhir dengan hammer: berani lebih agresif ke button.
  if (isLastStone && hasHammer) {
    targetX = HOUSE.x + gaussianish() * 12;
    targetY = HOUSE.y + gaussianish() * 16;
  }
  const dist = distance(LINES.hackX, SHEET.centerY, targetX, targetY);
  // Sedikit tenaga ekstra supaya tidak berhenti sebelum hog line jauh.
  const speed = speedForDistance(dist + 14);
  const curlDir = targetY >= SHEET.centerY ? 1 : -1;
  const shot = shotToward(targetX, targetY, speed, curlDir, 1);
  return {
    kind: "draw",
    label: isLastStone && hasHammer ? "Draw penentu ke button" : "Draw ke house",
    ...shot,
  };
}

// Perkiraan kasar hasil akhir lemparan (untuk indikator AI di UI bila perlu).
export function describeShot(shot) {
  const power = Math.round(
    clamp(((shot.speed - STONE.minSpeed) / (STONE.maxSpeed - STONE.minSpeed)) * 100, 0, 100),
  );
  return `${shot.label} · power ${power}% · curl ${shot.curlDir > 0 ? "kanan" : "kiri"}`;
}

export { PHYSICS };
