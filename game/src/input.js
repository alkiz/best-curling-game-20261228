// input.js — kontrol keyboard + mouse Embun Senja Curling Club.
// - Mouse bergerak: membidik (garis putus-putus di render).
// - Tahan klik / Space: power mengisi; lepas: lempar.
// - Slider power + tombol Lempar: alternatif presisi.
// - A/D atau Q/E: arah curl kiri/kanan.
// - Saat stone meluncur: tahan S / Shift, tombol Sweep, atau gerakkan
//   mouse cepat bolak-balik untuk sweeping.
// - R restart, P pause, M mute.

import { LINES, SHEET, clamp } from "./config.js";

export class InputController {
  // handlers: {onAim(angle), onPower(power), onCurl(dir), onThrow(),
  //            onSweepChange(bool), onRestart(), onPause(), onMute(),
  //            onFirstInteraction(), isAimPhase(), isSlidingPhase()}
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.charging = false;
    this.chargePower = 20;
    this.chargeDir = 1;
    this.keysDown = new Set();
    this.sweepButtonHeld = false;
    this.fastMouseSweepUntil = 0;
    this.lastMouse = null;
    this.lastMouseTime = 0;
    this.sweepingNow = false;

    this.powerSlider = document.getElementById("power");
    this.powerVal = document.getElementById("powerVal");
    this.curlBtn = document.getElementById("curlBtn");

    this.#bindMouse();
    this.#bindKeyboard();
    this.#bindButtons();
  }

  #interacted() {
    if (this.handlers.onFirstInteraction) this.handlers.onFirstInteraction();
  }

  // Posisi mouse dalam koordinat canvas 1280x720 (canvas diskalakan CSS).
  #canvasPos(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * this.canvas.height,
    };
  }

  #bindMouse() {
    this.canvas.addEventListener("mousemove", (event) => {
      const pos = this.#canvasPos(event);
      const now = performance.now();

      if (this.handlers.isAimPhase()) {
        // Sudut bidik dari hack ke posisi mouse, dibatasi wajar.
        const angle = clamp(
          Math.atan2(pos.y - SHEET.centerY, Math.max(60, pos.x - LINES.hackX)),
          -0.42,
          0.42,
        );
        this.handlers.onAim(angle);
      }

      // Gerakan mouse cepat saat stone meluncur = sweeping.
      if (this.lastMouse && this.handlers.isSlidingPhase()) {
        const dt = Math.max(1, now - this.lastMouseTime);
        const speed = Math.hypot(pos.x - this.lastMouse.x, pos.y - this.lastMouse.y) / dt;
        if (speed > 1.15) this.fastMouseSweepUntil = now + 420;
      }
      this.lastMouse = pos;
      this.lastMouseTime = now;
    });

    this.canvas.addEventListener("mousedown", (event) => {
      this.#interacted();
      if (event.button !== 0) return;
      if (this.handlers.isAimPhase()) this.#startCharge();
      else if (this.handlers.onCanvasClick) this.handlers.onCanvasClick();
    });

    window.addEventListener("mouseup", (event) => {
      if (event.button !== 0) return;
      if (this.charging) this.#releaseCharge();
    });

    // Sentuhan dasar: tap-tahan untuk charge, geser untuk bidik.
    this.canvas.addEventListener(
      "touchstart",
      (event) => {
        this.#interacted();
        if (this.handlers.isAimPhase()) this.#startCharge();
        event.preventDefault();
      },
      { passive: false },
    );
    this.canvas.addEventListener(
      "touchend",
      (event) => {
        if (this.charging) this.#releaseCharge();
        event.preventDefault();
      },
      { passive: false },
    );
  }

  #bindKeyboard() {
    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      this.#interacted();
      if (event.repeat) {
        if (key === " ") event.preventDefault();
        return;
      }
      this.keysDown.add(key);

      if (key === "a" || key === "q") this.handlers.onCurl(-1);
      else if (key === "d" || key === "e") this.handlers.onCurl(1);
      else if (key === "r") this.handlers.onRestart();
      else if (key === "p") this.handlers.onPause();
      else if (key === "m") this.handlers.onMute();
      else if (key === " ") {
        event.preventDefault();
        if (this.handlers.isAimPhase()) this.#startCharge();
      } else if (key === "arrowup" || key === "arrowdown") {
        event.preventDefault();
        const delta = key === "arrowup" ? 2 : -2;
        this.setPower((this.currentPower ?? 62) + delta, true);
      } else if (key === "arrowleft") this.handlers.onCurl(-1);
      else if (key === "arrowright") this.handlers.onCurl(1);
    });

    window.addEventListener("keyup", (event) => {
      const key = event.key.toLowerCase();
      this.keysDown.delete(key);
      if (key === " " && this.charging) {
        event.preventDefault();
        this.#releaseCharge();
      }
    });
  }

  #bindButtons() {
    if (this.powerSlider) {
      this.powerSlider.addEventListener("input", () => {
        this.#interacted();
        this.setPower(Number(this.powerSlider.value), false);
      });
    }
    const throwBtn = document.getElementById("throwBtn");
    if (throwBtn) {
      throwBtn.addEventListener("click", () => {
        this.#interacted();
        if (this.handlers.isAimPhase()) this.handlers.onThrow();
      });
    }
    if (this.curlBtn) {
      this.curlBtn.addEventListener("click", () => {
        this.#interacted();
        this.handlers.onCurlToggle();
      });
    }
    const sweepBtn = document.getElementById("sweepBtn");
    if (sweepBtn) {
      const on = (e) => {
        e.preventDefault();
        this.#interacted();
        this.sweepButtonHeld = true;
      };
      const off = () => {
        this.sweepButtonHeld = false;
      };
      sweepBtn.addEventListener("mousedown", on);
      sweepBtn.addEventListener("touchstart", on, { passive: false });
      window.addEventListener("mouseup", off);
      sweepBtn.addEventListener("touchend", off);
      sweepBtn.addEventListener("mouseleave", off);
    }
    const restartBtn = document.getElementById("restartBtn");
    if (restartBtn) restartBtn.addEventListener("click", () => this.handlers.onRestart());
    const pauseBtn = document.getElementById("pauseBtn");
    if (pauseBtn) pauseBtn.addEventListener("click", () => this.handlers.onPause());
    const muteBtn = document.getElementById("muteBtn");
    if (muteBtn) muteBtn.addEventListener("click", () => this.handlers.onMute());
  }

  #startCharge() {
    this.charging = true;
    this.chargePower = 18;
    this.chargeDir = 1;
    this.setPower(this.chargePower, true);
    if (this.handlers.onChargeStart) this.handlers.onChargeStart();
  }

  #releaseCharge() {
    this.charging = false;
    this.handlers.onThrow();
  }

  // Sinkronkan slider + label + state permainan.
  setPower(power, updateSlider) {
    this.currentPower = clamp(Math.round(power), 5, 100);
    if (updateSlider && this.powerSlider) this.powerSlider.value = String(this.currentPower);
    if (this.powerVal) this.powerVal.textContent = `${this.currentPower}%`;
    this.handlers.onPower(this.currentPower);
  }

  setCurlLabel(curlDir) {
    if (this.curlBtn) {
      this.curlBtn.textContent = curlDir > 0 ? "Curl: kanan" : "Curl: kiri";
    }
  }

  setMuteLabel(muted) {
    const muteBtn = document.getElementById("muteBtn");
    if (muteBtn) muteBtn.textContent = muted ? "Suara: off (M)" : "Suara: on (M)";
  }

  // Dipanggil tiap frame dari main loop: animasi charge + status sweeping.
  update(dtMs) {
    if (this.charging) {
      // Power naik-turun seperti meter lemparan klasik.
      this.chargePower += this.chargeDir * dtMs * 0.075;
      if (this.chargePower >= 100) {
        this.chargePower = 100;
        this.chargeDir = -1;
      } else if (this.chargePower <= 12) {
        this.chargePower = 12;
        this.chargeDir = 1;
      }
      this.setPower(this.chargePower, true);
    }

    const sweeping =
      this.handlers.isSlidingPhase() &&
      (this.keysDown.has("s") ||
        this.keysDown.has("shift") ||
        this.sweepButtonHeld ||
        performance.now() < this.fastMouseSweepUntil);
    if (sweeping !== this.sweepingNow) {
      this.sweepingNow = sweeping;
      this.handlers.onSweepChange(sweeping);
    }
    return sweeping;
  }
}
