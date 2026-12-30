// main.js — Embun Senja Curling Club: game loop + state machine.
// Pertandingan lengkap: 4 end, 4 stone per tim per end bergantian,
// hammer dipegang tim yang kalah end sebelumnya (blank end: hammer tetap),
// skor dari stone terdekat berurutan di house, AI Embun bergiliran
// otomatis, lalu papan akhir + main lagi.

import {
  HOUSE,
  LINES,
  SHEET,
  MATCH,
  TEAMS,
  powerToSpeed,
  otherTeam,
  distance,
} from "./config.js";
import {
  createStone,
  launchStone,
  stepPhysics,
  applyHogLineRule,
  anyStoneMoving,
  stoneSpeed,
} from "./physics.js";
import { chooseAiShot } from "./ai.js";
import { drawGame } from "./render.js";
import { InputController } from "./input.js";
import { GameAudio } from "./audio.js";
import { applyShotMode, readShotParams } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const audio = new GameAudio();

// ---------- State permainan ----------
function freshMatchState() {
  return {
    phase: "aim", // aim | charge | sliding | aiThink | endScore | matchEnd
    end: 1,
    scores: { senja: 0, embun: 0 },
    endScores: [],
    hammer: "senja", // Senja memegang hammer di end pertama
    currentTeam: "embun", // non-hammer melempar duluan
    stonesThrown: { senja: 0, embun: 0 },
    stones: [],
    activeStoneId: null,
    sweeping: false,
    sweepTrail: [],
    aimAngle: 0,
    power: 62,
    curlDir: 1,
    message: "",
    bannerText: "",
    paused: false,
    muted: false,
    shotMode: null,
    aiTimerMs: 0,
    bannerTimerMs: 0,
    aiPlan: null,
  };
}

let state = freshMatchState();
let input = null;

// Mode screenshot deterministik: state beku, tanpa loop fisika.
const shotParams = readShotParams(window.location.search);
const isShotMode = Boolean(shotParams.shot);
if (isShotMode) {
  applyShotMode(state, shotParams.shot, shotParams.seed);
}

// ---------- Alur end & giliran ----------
function startEnd() {
  state.stones = [];
  state.stonesThrown = { senja: 0, embun: 0 };
  state.activeStoneId = null;
  state.sweeping = false;
  state.sweepTrail = [];
  state.bannerText = "";
  // Tim tanpa hammer melempar stone pertama.
  state.currentTeam = otherTeam(state.hammer);
  beginTurn();
}

function beginTurn() {
  state.sweepTrail = [];
  state.sweeping = false;
  state.activeStoneId = null;
  const team = TEAMS[state.currentTeam];
  if (team.isHuman) {
    state.phase = "aim";
    state.aimAngle = 0;
    state.message =
      state.stonesThrown.senja === 0 && state.end === 1
        ? "End 1 — bidik dengan mouse, tahan klik untuk power!"
        : `Giliran Senja — stone ke-${state.stonesThrown.senja + 1} dari ${MATCH.stonesPerTeam}`;
  } else {
    state.phase = "aiThink";
    state.aiTimerMs = MATCH.aiThinkMs;
    state.aiPlan = chooseAiShot(state);
    // Tampilkan power/curl rencana AI di meter supaya terbaca pemain.
    state.power = Math.round(
      Math.max(5, Math.min(100, ((state.aiPlan.speed - 300) / 500) * 100)),
    );
    state.curlDir = state.aiPlan.curlDir;
    state.aimAngle = state.aiPlan.angle;
    if (input) {
      input.setPower(state.power, true);
      input.setCurlLabel(state.curlDir);
    }
    state.message = `Embun bersiap: ${state.aiPlan.label}…`;
  }
}

function throwCurrentStone(angle, speed, curlDir) {
  const stone = createStone(state.currentTeam, LINES.hackX, SHEET.centerY);
  launchStone(stone, angle, speed, curlDir);
  state.stones.push(stone);
  state.stonesThrown[state.currentTeam] += 1;
  state.activeStoneId = stone.id;
  state.phase = "sliding";
  state.sweepTrail = [];
  state.message = TEAMS[state.currentTeam].isHuman
    ? "Stone meluncur — tahan S / Shift untuk sweep!"
    : "Stone Embun meluncur…";
  audio.throwWhoosh();
}

function humanThrow() {
  if (state.phase !== "aim" && state.phase !== "charge") return;
  throwCurrentStone(state.aimAngle, powerToSpeed(state.power), state.curlDir);
}

function aiThrow() {
  if (!state.aiPlan) state.aiPlan = chooseAiShot(state);
  const plan = state.aiPlan;
  state.aiPlan = null;
  throwCurrentStone(plan.angle, plan.speed, plan.curlDir);
}

// Setelah semua stone berhenti: hog line, lalu giliran berikutnya / skor.
function settleAfterSlide() {
  applyHogLineRule(state.stones);
  audio.stopSlide();
  state.sweeping = false;
  state.activeStoneId = null;

  const totalThrown = state.stonesThrown.senja + state.stonesThrown.embun;
  const totalPerEnd = MATCH.stonesPerTeam * 2;
  if (totalThrown >= totalPerEnd) {
    scoreEnd();
    return;
  }
  state.currentTeam = otherTeam(state.currentTeam);
  beginTurn();
}

// Skor end: tim dengan stone terdekat mencetak 1 poin per stone-nya yang
// lebih dekat ke button daripada stone terbaik lawan (di dalam house).
export function scoreStones(stones) {
  const inHouse = stones
    .filter((s) => s.active)
    .map((s) => ({ team: s.team, dist: distance(s.x, s.y, HOUSE.x, HOUSE.y) }))
    .filter((s) => s.dist <= HOUSE.radius + 8)
    .sort((a, b) => a.dist - b.dist);
  if (inHouse.length === 0) return { senja: 0, embun: 0, scoringTeam: null };
  const scoringTeam = inHouse[0].team;
  const bestOpponent = inHouse.find((s) => s.team !== scoringTeam);
  const limit = bestOpponent ? bestOpponent.dist : Infinity;
  const points = inHouse.filter((s) => s.team === scoringTeam && s.dist < limit).length;
  return {
    senja: scoringTeam === "senja" ? points : 0,
    embun: scoringTeam === "embun" ? points : 0,
    scoringTeam,
    points,
  };
}

function scoreEnd() {
  const result = scoreStones(state.stones);
  state.endScores.push({ senja: result.senja, embun: result.embun });
  state.scores.senja += result.senja;
  state.scores.embun += result.embun;

  if (result.scoringTeam) {
    // Hammer berpindah ke tim yang TIDAK mencetak poin.
    state.hammer = otherTeam(result.scoringTeam);
    state.bannerText = `${TEAMS[result.scoringTeam].name} +${result.points} · hammer ke ${TEAMS[state.hammer].name}`;
    audio.scoreChime(result.points);
  } else {
    // Blank end: hammer tetap di tangan yang sama.
    state.bannerText = `Blank end — hammer tetap ${TEAMS[state.hammer].name}`;
    audio.scoreChime(0);
  }
  state.message = "";

  if (state.end >= MATCH.ends) {
    state.phase = "matchEnd";
    const { senja, embun } = state.scores;
    state.bannerText =
      senja === embun
        ? `Seri ${senja} — ${embun}, pertandingan seimbang!`
        : `🏆 ${senja > embun ? "Senja" : "Embun"} menang ${Math.max(senja, embun)} — ${Math.min(senja, embun)}!`;
  } else {
    state.phase = "endScore";
    state.bannerTimerMs = MATCH.endBannerMs;
  }
}

function nextEnd() {
  state.end += 1;
  startEnd();
}

function restartMatch() {
  const muted = state.muted;
  state = freshMatchState();
  state.muted = muted;
  audio.setMuted(muted);
  startEnd();
  if (input) {
    input.setPower(62, true);
    input.setCurlLabel(1);
    input.setMuteLabel(muted);
  }
}

// ---------- Input ----------
input = new InputController(canvas, {
  onFirstInteraction: () => audio.ensure(),
  isAimPhase: () => !isShotMode && !state.paused && state.phase === "aim",
  isSlidingPhase: () => !isShotMode && state.phase === "sliding",
  onAim: (angle) => {
    state.aimAngle = angle;
  },
  onPower: (power) => {
    state.power = power;
  },
  onCurl: (dir) => {
    if (state.phase === "aim" || state.phase === "charge") {
      state.curlDir = dir;
      input.setCurlLabel(dir);
    }
  },
  onCurlToggle: () => {
    state.curlDir = state.curlDir > 0 ? -1 : 1;
    input.setCurlLabel(state.curlDir);
  },
  onChargeStart: () => {
    if (state.phase === "aim") state.phase = "charge";
  },
  onThrow: () => humanThrow(),
  onSweepChange: (sweeping) => {
    // Hanya stone pemain yang bisa disapu; stone AI meluncur apa adanya.
    const active = state.stones.find((s) => s.id === state.activeStoneId);
    state.sweeping = sweeping && Boolean(active) && active.team === "senja";
  },
  onRestart: () => {
    if (!isShotMode) restartMatch();
  },
  onPause: () => {
    if (!isShotMode) state.paused = !state.paused;
  },
  onMute: () => {
    state.muted = audio.toggleMute();
    input.setMuteLabel(state.muted);
  },
  onCanvasClick: () => {
    if (state.phase === "matchEnd" && !isShotMode) restartMatch();
    else if (state.phase === "endScore" && !isShotMode) nextEnd();
  },
});

if (!isShotMode) {
  startEnd();
  input.setPower(62, true);
  input.setCurlLabel(1);
} else {
  input.setPower(state.power, true);
  input.setCurlLabel(state.curlDir);
}

// ---------- Update ----------
function recordSweepTrail() {
  const stone = state.stones.find((s) => s.id === state.activeStoneId);
  if (!stone || !stone.moving) return;
  if (state.sweeping) {
    const speed = stoneSpeed(stone) || 1;
    const frontX = stone.x + (stone.vx / speed) * 34;
    const frontY = stone.y + (stone.vy / speed) * 34;
    const last = state.sweepTrail[state.sweepTrail.length - 1];
    if (!last || distance(last.x, last.y, frontX, frontY) > 14) {
      state.sweepTrail.push({ x: frontX, y: frontY });
      if (state.sweepTrail.length > 90) state.sweepTrail.shift();
    }
  }
}

function update(dtMs) {
  if (state.paused || isShotMode) return;
  input.update(dtMs);
  const dt = Math.min(dtMs, 50) / 1000;

  if (state.phase === "aiThink") {
    state.aiTimerMs -= dtMs;
    if (state.aiTimerMs <= 0) aiThrow();
  } else if (state.phase === "sliding") {
    const hits = stepPhysics(state.stones, dt, state.activeStoneId, state.sweeping);
    for (const hit of hits) audio.stoneHit(hit.impact);
    recordSweepTrail();
    const active = state.stones.find((s) => s.id === state.activeStoneId);
    audio.updateSlide(active && active.moving ? stoneSpeed(active) : 0, state.sweeping, performance.now());
    if (!anyStoneMoving(state.stones)) settleAfterSlide();
  } else if (state.phase === "endScore") {
    state.bannerTimerMs -= dtMs;
    if (state.bannerTimerMs <= 0) nextEnd();
  }
}

// ---------- Loop ----------
let lastTime = performance.now();
function frame(now) {
  const dtMs = now - lastTime;
  lastTime = now;
  update(dtMs);
  // Shot sweep tetap menganimasikan penyapu; state lain beku deterministik.
  const renderTime = isShotMode && shotParams.shot !== "sweep" ? 0 : now;
  drawGame(ctx, state, renderTime);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Diekspor untuk pengujian/outline: fungsi inti permainan.
export { freshMatchState, startEnd, beginTurn, settleAfterSlide, scoreEnd };
