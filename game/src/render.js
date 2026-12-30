// render.js — menggambar seluruh permainan dari atas (top-down):
// sheet es bertekstur pebble dengan garis hog/tee/center/back, house
// empat ring, stone amber Senja vs teal Embun dengan handle + bayangan,
// brush trail dan dua penyapu, serta scoreboard besar di atas yang selalu
// menunjukkan END, HAMMER, skor kedua tim, stone tersisa, power meter,
// indikator curl dan pesan giliran.

import { CANVAS, SHEET, LINES, HOUSE, STONE, TEAMS, MATCH, clamp } from "./config.js";

// Tekstur pebble dibuat sekali secara prosedural (deterministik).
let pebblePattern = null;
function makePebblePattern(ctx) {
  if (pebblePattern) return pebblePattern;
  const tile = document.createElement("canvas");
  tile.width = 180;
  tile.height = 180;
  const t = tile.getContext("2d");
  t.fillStyle = "#e8f4f9";
  t.fillRect(0, 0, tile.width, tile.height);
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 900; i++) {
    const x = rand() * tile.width;
    const y = rand() * tile.height;
    const r = 0.8 + rand() * 2.1;
    t.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.75)" : "rgba(158,196,216,0.5)";
    t.beginPath();
    t.arc(x, y, r, 0, Math.PI * 2);
    t.fill();
  }
  pebblePattern = ctx.createPattern(tile, "repeat");
  return pebblePattern;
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

function drawSheet(ctx) {
  // Latar luar sheet: papan kayu gelap klub.
  const bg = ctx.createLinearGradient(0, 0, 0, CANVAS.height);
  bg.addColorStop(0, "#12344a");
  bg.addColorStop(1, "#0a2436");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

  // Es.
  const ice = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, "#eef8fc");
  ice.addColorStop(0.55, "#e2f1f8");
  ice.addColorStop(1, "#d7ebf4");
  ctx.fillStyle = ice;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 18);
  ctx.fill();
  ctx.save();
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 18);
  ctx.clip();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = makePebblePattern(ctx);
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  ctx.globalAlpha = 1;

  // Garis center (horizontal) dan garis-garis vertikal.
  ctx.strokeStyle = "rgba(43,111,154,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(SHEET.left, SHEET.centerY);
  ctx.lineTo(SHEET.right, SHEET.centerY);
  ctx.stroke();

  const vLine = (x, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, SHEET.top);
    ctx.lineTo(x, SHEET.bottom);
    ctx.stroke();
  };
  vLine(LINES.nearHogX, "rgba(214,69,65,0.75)", 5); // hog dekat
  vLine(LINES.farHogX, "rgba(214,69,65,0.85)", 6); // hog jauh
  vLine(LINES.teeX, "rgba(43,111,154,0.6)", 3); // tee
  vLine(LINES.backX, "rgba(43,111,154,0.75)", 4); // back

  // Label garis kecil.
  ctx.fillStyle = "rgba(24,74,104,0.75)";
  ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("HOG LINE", LINES.farHogX, SHEET.top + 20);
  ctx.fillText("TEE", LINES.teeX, SHEET.top + 20);
  ctx.fillText("BACK", LINES.backX, SHEET.top + 20);
  ctx.fillText("HACK", LINES.hackX, SHEET.bottom - 12);

  drawHouse(ctx);
  drawHack(ctx);
  ctx.restore();

  // Bingkai sheet.
  ctx.strokeStyle = "rgba(140,200,228,0.8)";
  ctx.lineWidth = 3;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 18);
  ctx.stroke();
}

function drawHouse(ctx) {
  // Ring dari luar ke dalam: biru, putih, merah, putih.
  for (const ring of HOUSE.rings) {
    ctx.fillStyle = ring.color;
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, ring.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(24,74,104,0.35)";
  ctx.lineWidth = 2;
  for (const ring of HOUSE.rings) {
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, ring.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Button di tengah.
  ctx.fillStyle = "#184a68";
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, HOUSE.buttonRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawHack(ctx) {
  // Dua pijakan hack di titik lempar.
  ctx.fillStyle = "#5b7d90";
  for (const dy of [-26, 26]) {
    roundRect(ctx, LINES.hackX - 26, SHEET.centerY + dy - 7, 40, 14, 6);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(24,74,104,0.8)";
  ctx.beginPath();
  ctx.arc(LINES.hackX, SHEET.centerY, 4, 0, Math.PI * 2);
  ctx.fill();
}

// Jejak sapuan: pita es mengkilap di depan stone yang bergerak,
// digambar dari titik-titik yang direkam main.js selama sweeping.
function drawBrushTrail(ctx, state) {
  const trail = state.sweepTrail || [];
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Lapisan lebar pudar lalu inti terang di tengah.
  for (const [width, style] of [
    [64, "rgba(255,255,255,0.34)"],
    [42, "rgba(255,255,255,0.5)"],
    [20, "rgba(210,240,252,0.75)"],
  ]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
    ctx.stroke();
  }
  // Guratan bulu brush menyamping di sepanjang jejak.
  ctx.strokeStyle = "rgba(120,180,205,0.55)";
  ctx.lineWidth = 2;
  for (let i = 2; i < trail.length; i += 3) {
    const p = trail[i];
    const q = trail[i - 2];
    const dx = p.x - q.x;
    const dy = p.y - q.y;
    const len = Math.hypot(dx, dy) || 1;
    const px = (-dy / len) * 26;
    const py = (dx / len) * 26;
    ctx.beginPath();
    ctx.moveTo(p.x - px, p.y - py);
    ctx.lineTo(p.x + px, p.y + py);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStone(ctx, stone, highlight = false) {
  const team = TEAMS[stone.team];
  const r = stone.radius;
  ctx.save();
  // Bayangan lembut.
  ctx.fillStyle = "rgba(16,52,74,0.28)";
  ctx.beginPath();
  ctx.ellipse(stone.x + 4, stone.y + 6, r * 1.02, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Badan granit.
  const body = ctx.createRadialGradient(
    stone.x - r * 0.35, stone.y - r * 0.4, r * 0.2,
    stone.x, stone.y, r,
  );
  body.addColorStop(0, "#f2f6f8");
  body.addColorStop(0.55, "#c9d6dd");
  body.addColorStop(1, "#8fa6b2");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(40,70,88,0.55)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Pita warna tim.
  ctx.strokeStyle = team.stone;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, r - 4.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = team.stoneDark;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, r - 8, 0, Math.PI * 2);
  ctx.stroke();
  // Handle di tengah, berputar mengikuti curl.
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.rotation || 0);
  ctx.fillStyle = team.handle;
  roundRect(ctx, -r * 0.62, -3.4, r * 1.24, 6.8, 3.4);
  ctx.fill();
  ctx.fillStyle = team.stone;
  ctx.beginPath();
  ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (highlight) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,179,64,0.95)";
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// Dua penyapu kecil di depan stone yang sedang disapu.
function drawSweepers(ctx, state, timeMs) {
  const stone = (state.stones || []).find((s) => s.id === state.activeStoneId);
  if (!stone || !state.sweeping) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  const dirX = speed > 1 ? stone.vx / speed : 1;
  const dirY = speed > 1 ? stone.vy / speed : 0;
  const perpX = -dirY;
  const perpY = dirX;
  const team = TEAMS[stone.team];
  const wiggle = Math.sin(timeMs / 60) * 9;

  for (const side of [-1, 1]) {
    const cx = stone.x + dirX * 44 + perpX * side * 30;
    const cy = stone.y + dirY * 44 + perpY * side * 30;
    ctx.save();
    // Bayangan + badan penyapu (jaket warna tim).
    ctx.fillStyle = "rgba(16,52,74,0.3)";
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy + 5, 15, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.stoneDark;
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.stone;
    ctx.beginPath();
    ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
    ctx.fill();
    // Kepala.
    ctx.fillStyle = "#f2c79b";
    ctx.beginPath();
    ctx.arc(cx - dirX * 3, cy - dirY * 3, 5.6, 0, Math.PI * 2);
    ctx.fill();
    // Gagang brush menuju depan stone + kepala brush yang menyapu bolak-balik.
    const brushX = stone.x + dirX * 30 + perpX * wiggle * side;
    const brushY = stone.y + dirY * 30 + perpY * wiggle * side;
    ctx.strokeStyle = "#6b4a2a";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(brushX, brushY);
    ctx.stroke();
    ctx.save();
    ctx.translate(brushX, brushY);
    ctx.rotate(Math.atan2(dirY, dirX));
    ctx.fillStyle = "#d64541";
    roundRect(ctx, -5, -17, 10, 34, 4);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = -14; i <= 14; i += 5) ctx.fillRect(3, i, 5, 2.4);
    ctx.restore();
    ctx.restore();
  }
}

// Garis bidik putus-putus + panah curl saat pemain membidik.
function drawAim(ctx, state) {
  if (state.phase !== "aim" && state.phase !== "charge") return;
  const angle = state.aimAngle ?? 0;
  const power = state.power ?? 62;
  const length = 240 + power * 4.4;
  const x1 = LINES.hackX;
  const y1 = SHEET.centerY;
  const x2 = x1 + Math.cos(angle) * length;
  const y2 = y1 + Math.sin(angle) * length;

  ctx.save();
  ctx.strokeStyle = "rgba(20,84,120,0.85)";
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Kepala panah.
  ctx.fillStyle = "rgba(20,84,120,0.9)";
  ctx.save();
  ctx.translate(x2, y2);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-6, -8);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Lengkung perkiraan curl di ujung garis bidik.
  const curlDir = state.curlDir >= 0 ? 1 : -1;
  ctx.strokeStyle = "rgba(214,69,65,0.8)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const bend = curlDir * 46 * t * t;
    const px = x2 + Math.cos(angle) * 130 * t - Math.sin(angle) * bend;
    const py = y2 + Math.sin(angle) * 130 * t + Math.cos(angle) * bend;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();

  // Stone siap lempar di hack.
  drawStone(
    ctx,
    {
      team: state.currentTeam,
      x: LINES.hackX,
      y: SHEET.centerY,
      radius: STONE.radius,
      rotation: curlDir * 0.5,
    },
    true,
  );
}

function drawTeamPanel(ctx, state, teamId, x, alignRight) {
  const team = TEAMS[teamId];
  const isTurn = state.currentTeam === teamId && state.phase !== "matchEnd";
  ctx.save();
  ctx.textAlign = alignRight ? "right" : "left";
  // Titik warna + nama.
  ctx.fillStyle = team.stone;
  ctx.beginPath();
  ctx.arc(alignRight ? x - 8 : x + 8, 34, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = isTurn ? "#ffffff" : "#c4dde9";
  ctx.font = "800 25px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(team.label, alignRight ? x - 26 : x + 26, 43);
  // Skor besar.
  ctx.fillStyle = team.text;
  ctx.font = "900 40px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(String(state.scores[teamId]), alignRight ? x - 182 : x + 182, 48);
  // Ikon stone tersisa.
  const remaining = MATCH.stonesPerTeam - (state.stonesThrown[teamId] || 0);
  for (let i = 0; i < MATCH.stonesPerTeam; i++) {
    const ix = alignRight ? x - 26 - i * 24 : x + 26 + i * 24;
    ctx.globalAlpha = i < remaining ? 1 : 0.22;
    ctx.fillStyle = team.stone;
    ctx.beginPath();
    ctx.arc(ix, 72, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.stoneDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = team.handle;
    ctx.fillRect(ix - 5, 70.6, 10, 2.8);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawScoreboard(ctx, state) {
  // Papan skor besar membentang di atas sheet.
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, "rgba(13,46,68,0.97)");
  grad.addColorStop(1, "rgba(9,34,52,0.94)");
  ctx.fillStyle = grad;
  roundRect(ctx, 40, 8, CANVAS.width - 80, 88, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(160,215,240,0.45)";
  ctx.lineWidth = 2;
  roundRect(ctx, 40, 8, CANVAS.width - 80, 88, 14);
  ctx.stroke();

  drawTeamPanel(ctx, state, "senja", 64, false);
  drawTeamPanel(ctx, state, "embun", CANVAS.width - 64, true);

  // Tengah: END + HAMMER + judul.
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 30px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(`END ${state.end}/${MATCH.ends}`, CANVAS.width / 2, 40);
  const hammerTeam = TEAMS[state.hammer];
  ctx.font = "800 17px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = hammerTeam.text;
  ctx.fillText(`🔨 HAMMER: ${hammerTeam.label}`, CANVAS.width / 2, 64);
  ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#9fc3d4";
  ctx.fillText("Embun Senja Curling Club", CANVAS.width / 2, 84);
  ctx.restore();
}

function drawPowerAndCurl(ctx, state) {
  if (state.phase !== "aim" && state.phase !== "charge" && state.phase !== "aiThink") return;
  const power = clamp(state.power ?? 62, 0, 100);
  const x = 430;
  const y = CANVAS.height - 44;
  const w = 420;
  ctx.save();
  ctx.fillStyle = "rgba(9,34,52,0.88)";
  roundRect(ctx, x - 14, y - 26, w + 210, 58, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(160,215,240,0.4)";
  ctx.lineWidth = 1.6;
  roundRect(ctx, x - 14, y - 26, w + 210, 58, 12);
  ctx.stroke();

  ctx.fillStyle = "#cfe8f2";
  ctx.font = "800 15px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("POWER", x, y - 8);
  // Bar power gradasi hijau -> kuning -> merah.
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(ctx, x, y, w, 16, 8);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, "#37c978");
  grad.addColorStop(0.62, "#ffd23e");
  grad.addColorStop(1, "#e5484d");
  ctx.fillStyle = grad;
  if (power > 1) {
    roundRect(ctx, x, y, (w * power) / 100, 16, 8);
    ctx.fill();
  }
  // Tanda draw ke house (~62%).
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x + (w * 62) / 100 - 1, y - 4, 2.5, 24);
  ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("draw", x + (w * 62) / 100, y + 30);
  ctx.fillStyle = "#ffd88a";
  ctx.font = "900 19px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`${Math.round(power)}%`, x + w + 12, y + 15);

  // Indikator curl: panah melengkung kiri/kanan.
  const curlDir = state.curlDir >= 0 ? 1 : -1;
  const cx = x + w + 118;
  const cy = y + 2;
  ctx.strokeStyle = "#ff8a80";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy, 15, curlDir > 0 ? Math.PI * 0.95 : Math.PI * 1.55, curlDir > 0 ? Math.PI * 1.9 : Math.PI * 0.45, curlDir < 0);
  ctx.stroke();
  ctx.fillStyle = "#ff8a80";
  ctx.font = "800 13px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(curlDir > 0 ? "CURL ▸" : "◂ CURL", cx, cy + 30);
  ctx.restore();
}

function drawMessage(ctx, state) {
  if (!state.message) return;
  ctx.save();
  ctx.font = "800 21px 'Segoe UI', system-ui, sans-serif";
  const w = ctx.measureText(state.message).width + 44;
  const x = (CANVAS.width - w) / 2;
  const y = 108;
  ctx.fillStyle = "rgba(9,34,52,0.82)";
  roundRect(ctx, x, y, w, 40, 20);
  ctx.fill();
  ctx.strokeStyle = "rgba(160,215,240,0.5)";
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, 40, 20);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(state.message, CANVAS.width / 2, y + 27);
  ctx.restore();
}

function drawEndBanner(ctx, state) {
  if (state.phase !== "endScore" && state.phase !== "matchEnd") return;
  const isMatch = state.phase === "matchEnd";
  ctx.save();
  ctx.fillStyle = "rgba(6,26,40,0.55)";
  ctx.fillRect(0, 96, CANVAS.width, CANVAS.height - 96);
  const w = 620;
  const h = isMatch ? 368 : 306;
  const x = (CANVAS.width - w) / 2;
  const y = (CANVAS.height - h) / 2 + 30;
  ctx.fillStyle = "rgba(10,40,60,0.97)";
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,213,128,0.8)";
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 20);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd88a";
  ctx.font = "900 34px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(
    isMatch ? "PERTANDINGAN SELESAI" : `END ${state.end} SELESAI`,
    CANVAS.width / 2,
    y + 54,
  );

  // Tabel skor per end.
  const rows = state.endScores || [];
  ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#9fc3d4";
  ctx.fillText("END", CANVAS.width / 2 - 150, y + 96);
  ctx.fillStyle = TEAMS.senja.text;
  ctx.fillText("SENJA", CANVAS.width / 2, y + 96);
  ctx.fillStyle = TEAMS.embun.text;
  ctx.fillText("EMBUN", CANVAS.width / 2 + 150, y + 96);
  rows.forEach((row, i) => {
    const ry = y + 126 + i * 30;
    ctx.fillStyle = "#cfe8f2";
    ctx.fillText(String(i + 1), CANVAS.width / 2 - 150, ry);
    ctx.fillText(row.senja > 0 ? String(row.senja) : "·", CANVAS.width / 2, ry);
    ctx.fillText(row.embun > 0 ? String(row.embun) : "·", CANVAS.width / 2 + 150, ry);
  });

  const totalY = y + 126 + Math.max(rows.length, 1) * 30 + 16;
  ctx.font = "900 30px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(
    `TOTAL  ${state.scores.senja} — ${state.scores.embun}`,
    CANVAS.width / 2,
    totalY,
  );
  if (state.bannerText) {
    ctx.font = "800 21px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#ffd88a";
    ctx.fillText(state.bannerText, CANVAS.width / 2, totalY + 38);
  }
  if (isMatch) {
    ctx.font = "700 17px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#cfe8f2";
    ctx.fillText("Tekan R atau klik untuk main lagi", CANVAS.width / 2, totalY + 70);
  }
  ctx.restore();
}

function drawPaused(ctx, state) {
  if (!state.paused) return;
  ctx.save();
  ctx.fillStyle = "rgba(6,26,40,0.5)";
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 46px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("PAUSE", CANVAS.width / 2, CANVAS.height / 2);
  ctx.font = "700 19px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("Tekan P untuk lanjut", CANVAS.width / 2, CANVAS.height / 2 + 38);
  ctx.restore();
}

// Gambar satu frame penuh dari state permainan.
export function drawGame(ctx, state, timeMs = 0) {
  drawSheet(ctx);
  drawBrushTrail(ctx, state);
  // Stone yang sudah keluar digambar pudar di tepi (jejak takeout).
  for (const stone of state.stones || []) {
    if (!stone.active) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      drawStone(ctx, {
        ...stone,
        x: clamp(stone.x, SHEET.left + 20, SHEET.right - 20),
        y: clamp(stone.y, SHEET.top + 20, SHEET.bottom - 20),
      });
      ctx.restore();
    }
  }
  for (const stone of state.stones || []) {
    if (stone.active) drawStone(ctx, stone, stone.id === state.activeStoneId && stone.moving);
  }
  drawSweepers(ctx, state, timeMs);
  drawAim(ctx, state);
  drawScoreboard(ctx, state);
  drawPowerAndCurl(ctx, state);
  drawMessage(ctx, state);
  drawEndBanner(ctx, state);
  drawPaused(ctx, state);
  if (state.muted) {
    ctx.save();
    ctx.fillStyle = "rgba(9,34,52,0.85)";
    roundRect(ctx, CANVAS.width - 118, CANVAS.height - 42, 96, 30, 9);
    ctx.fill();
    ctx.fillStyle = "#cfe8f2";
    ctx.font = "800 15px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("🔇 MUTE", CANVAS.width - 70, CANVAS.height - 21);
    ctx.restore();
  }
}
