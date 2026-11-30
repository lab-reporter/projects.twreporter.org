// @ts-check
import { Script } from "playcanvas";
/** @import { Asset } from "playcanvas" */
import { StreamedSogLoader } from "./Rendering/streamed-gsplat.mjs";
/**
 * Global game state. Put it on one "Game State" entity. It announces each setting as an app event,
 * so other scripts listen with `this.app.on(...)` instead of looking this script up:
 * - `gamestate:showZones` (boolean): draw every zone's trigger outline on the ground (debug).
 * Each event fires once in postInitialize, after every script has subscribed, and again on every change.
 * - `game:start` (player name): fired once when the #tutorial name form (ui.html) is submitted with a name.
 *   The #start-screen button opens the tutorial, and its first click anywhere only reveals the dimmed elements.
 * - `game:pause` (boolean): P (or the #pause-button on touch screens) toggles a pause overlay during an active segment.
 */
class GameState extends Script {
  static scriptName = "gameState";
  _showZones = false;
  paused = false;
  _playing = false;
  /** @type {HTMLElement | null} */
  _pauseScreen = null;
  /** @type {HTMLButtonElement | null} */
  _resumeButton = null;
  /** @type {HTMLElement | null} */
  _pauseStatus = null;
  /** @type {AbortController | null} */
  _resumeRequest = null;
  _savedTimeScale = 1;
  _resumeSound = false;

  /** @attribute @type {Asset} @assetType audio */
  backgroundMusic;

  /** @attribute @type {Asset} @assetType audio */
  hitSound;

  /** @attribute @type {Asset} @assetType audio */
  heartbeatSound;

  /** @attribute @type {Asset} @assetType audio */
  taskCompleteSound;
  /**
   * @attribute
   * @title Show Zones
   * @description Debug: draw every zone's trigger outline on the ground in Launch.
   * @type {boolean}
   */
  set showZones(value) {
    this._showZones = value;
    this.app.fire("gamestate:showZones", value);
  }
  get showZones() {
    return this._showZones;
  }
  get sceneLoader() {
    return this.app.root
      .findComponents("script")
      .map((component) => component.get("streamedSogLoader"))
      .find((script) => script instanceof StreamedSogLoader);
  }
  postInitialize() {
    this.app.fire("gamestate:showZones", this._showZones);
    const screen = document.getElementById("start-screen");
    const tutorial = document.getElementById("tutorial");
    if (!screen || !tutorial) {
      throw new Error(
        "GameState: #start-screen / #tutorial not found. Add the ui script.",
      );
    }
    const tutorialForm = tutorial.querySelector("form");
    const nameInput = tutorialForm?.querySelector("input");
    const startButton = screen.querySelector("button");
    if (!tutorialForm || !nameInput || !startButton) {
      throw new Error(
        "GameState: start button and tutorial name form are required.",
      );
    }
    const ready = this.sceneLoader?.ensureLoaded() ?? Promise.resolve();
    void ready
      .then(() => {
        if (!screen.isConnected) return;
        startButton.disabled = false;
        startButton.hidden = false;
        screen.setAttribute("aria-busy", "false");
        document.getElementById("start-status").hidden = true;
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
        screen.setAttribute("aria-busy", "false");
        const status = document.getElementById("start-status");
        if (status) {
          status.textContent = "場景載入失敗，請重新整理頁面。";
          status.hidden = false;
          status.setAttribute("role", "alert");
        }
        console.error("Initial scene load failed:", error);
      });
    startButton.addEventListener(
      "click",
      () => {
        screen.classList.add("hidden");
        tutorial.classList.remove("hidden");
      },
      { once: true },
    );
    tutorial.addEventListener(
      "click",
      (event) => {
        if (tutorial.classList.contains("revealed")) return;
        event.stopPropagation();
        event.preventDefault();
        tutorial.classList.add("revealed");
        nameInput.focus({ preventScroll: true });
      },
      { capture: true },
    );
    tutorialForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = nameInput.value.trim();
      if (!name || tutorial.classList.contains("leaving")) {
        nameInput.focus({ preventScroll: true });
        return;
      }
      nameInput.blur();
      tutorial.classList.add("leaving");
      tutorial.addEventListener("animationend", (event) => {
        if (event.target === tutorial) tutorial.classList.add("hidden");
      });
      const canvas = this.app.graphicsDevice.canvas;
      if (
        canvas instanceof HTMLCanvasElement &&
        window.matchMedia("(pointer: fine)").matches
      ) {
        canvas.requestPointerLock?.()?.catch(() => this.setPaused(true));
      }
      this.app.fire("game:start", name);
    });
    this._pauseScreen = document.getElementById("pause-screen");
    const resumeButton = document.getElementById("pause-resume");
    const pauseButton = document.getElementById("pause-button");
    const exitButton = document.getElementById("pause-exit");
    this._pauseStatus = document.getElementById("pause-status");
    if (
      !this._pauseScreen ||
      !this._pauseStatus ||
      !(resumeButton instanceof HTMLButtonElement) ||
      !pauseButton ||
      !(exitButton instanceof HTMLButtonElement)
    ) {
      throw new Error(
        "GameState: #pause-screen / #pause-resume / #pause-button / #pause-exit not found. Update ui.html.",
      );
    }
    const musicToggle = document.getElementById("pause-music");
    const effectsToggle = document.getElementById("pause-effects");
    if (!(musicToggle instanceof HTMLInputElement) || !(effectsToggle instanceof HTMLInputElement)) {
      throw new Error("GameState: audio switches are missing from ui.html.");
    }
    const musicUrl = this.backgroundMusic?.getFileUrl();
    const music = musicUrl ? new Audio(musicUrl) : null;
    const musicVolume = 0.2;
    const fadeDurationMs = 4000;
    if (music) {
      music.loop = true;
      music.volume = 0;
    }
    let musicActive = false;
    let fadeFrame = 0;
    const syncMusic = () => {
      if (!music) return;
      if (!musicActive || !musicToggle.checked) {
        cancelAnimationFrame(fadeFrame);
        music.pause();
        music.volume = 0;
        return;
      }
      if (!music.paused) return;
      void music.play().then(() => {
        if (music.paused || !musicActive || !musicToggle.checked) return;
        let fadeStarted;
        const fade = (now) => {
          fadeStarted ??= now;
          const progress = Math.max(0, Math.min(1, (now - fadeStarted) / fadeDurationMs));
          music.volume = musicVolume * progress;
          if (progress < 1) fadeFrame = requestAnimationFrame(fade);
        };
        fadeFrame = requestAnimationFrame(fade);
      }).catch(error => {
        if (error.name !== "AbortError") console.warn("Background music could not play:", error);
      });
    };
    const startMusic = () => { musicActive = true; syncMusic(); };
    const stopMusic = () => { musicActive = false; syncMusic(); };
    if (this.hitSound || this.heartbeatSound || this.taskCompleteSound) {
      this.entity.addComponent("sound", { positional: false });
    }
    if (this.hitSound) {
      this.entity.sound.addSlot("player-hit", { asset: this.hitSound.id, overlap: false });
    }
    const taskComplete = this.taskCompleteSound
      ? this.entity.sound.addSlot("task-complete", { asset: this.taskCompleteSound.id, overlap: false, volume: 0.15 })
      : null;
    const playTaskComplete = () => {
      if (effectsToggle.checked) taskComplete?.play();
    };
    this.app.on("goal:reached", playTaskComplete);
    const heartbeat = this.heartbeatSound
      ? this.entity.sound.addSlot("heartbeat", { asset: this.heartbeatSound.id, loop: true })
      : null;
    let hazardLevel = null;
    const syncHeartbeat = () => {
      if (!heartbeat) return;
      if (hazardLevel && this._playing && effectsToggle.checked) {
        heartbeat.volume = hazardLevel === "red" ? 0.9 : 0.4;
        if (!heartbeat.isPlaying) heartbeat.play();
      } else {
        heartbeat.stop();
      }
    };
    const onHazardLevel = (level) => {
      hazardLevel = level;
      syncHeartbeat();
    };
    this.app.on("hud:hazard-level", onHazardLevel);
    const playHit = () => {
      if (this._playing && !this.paused && effectsToggle.checked) {
        this.entity.sound?.slot("player-hit")?.play();
      }
    };
    this.app.on("car:hit", playHit);
    const effectsVolume = this.app.soundManager.volume;
    const syncEffects = () => {
      this.app.soundManager.volume = effectsToggle.checked ? effectsVolume : 0;
      this.app.fire("audio:effects", effectsToggle.checked);
      syncHeartbeat();
    };
    musicToggle.addEventListener("change", syncMusic);
    effectsToggle.addEventListener("change", syncEffects);
    syncEffects();
    this.app.on("game:start", startMusic);
    this.app.on("wrapper:lock", startMusic);
    this.app.on("wrapper:release", stopMusic);
    this._resumeButton = resumeButton;
    exitButton.classList.toggle("hidden", window.parent === window);
    const exit = () => {
      this.setPaused(true);
      this.app.fire("wrapper:release");
    };
    const resume = () => this.setPaused(false);
    const pause = () => this.setPaused(true);
    const start = () => {
      this._playing = true;
      syncHeartbeat();
    };
    const complete = () => {
      this._playing = false;
      syncHeartbeat();
      this.setPaused(false, false);
    };
    /** @param {KeyboardEvent} event */
    const onKey = (event) => {
      if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey)
        return;
      const audioSwitch = event.target === musicToggle || event.target === effectsToggle;
      if (
        !audioSwitch &&
        event.target instanceof HTMLElement &&
        event.target.closest('input,textarea,select,[contenteditable="true"]')
      )
        return;
      if (
        !this._playing ||
        document.getElementById("cheat-menu")?.hasAttribute("open")
      )
        return;
      if (event.code === "KeyP" || event.key?.toLowerCase() === "p") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) this.setPaused(!this.paused);
      } else if (this.paused) {
        event.stopImmediatePropagation();
        if (event.key === "Tab") {
          event.preventDefault();
          const buttons = [musicToggle, effectsToggle, resumeButton, exitButton].filter(
            (button) =>
              !button.disabled && !button.classList.contains("hidden"),
          );
          const index = buttons.findIndex(
            (button) => button === document.activeElement,
          );
          if (buttons.length)
            buttons[
              (index + (event.shiftKey ? -1 : 1) + buttons.length) %
                buttons.length
            ].focus({ preventScroll: true });
        } else if (!["Enter", " "].includes(event.key)) {
          event.preventDefault();
        }
      }
    };
    resumeButton.addEventListener("click", resume);
    exitButton.addEventListener("click", exit);
    pauseButton.addEventListener("click", pause);
    window.addEventListener("keydown", onKey, true);
    this.app.on("game:pause-request", this.setPaused, this);
    this.app.on("segment:start", start);
    this.app.on("game:explore", start);
    this.app.on("segment:complete", complete);
    this.on("destroy", () => {
      this._resumeRequest?.abort();
      stopMusic();
      musicToggle.removeEventListener("change", syncMusic);
      effectsToggle.removeEventListener("change", syncEffects);
      this.app.off("game:start", startMusic);
      this.app.off("car:hit", playHit);
      this.app.off("hud:hazard-level", onHazardLevel);
      heartbeat?.stop();
      this.app.off("goal:reached", playTaskComplete);
      taskComplete?.stop();
      this.entity.sound?.slot("player-hit")?.stop();
      this.app.off("wrapper:lock", startMusic);
      this.app.off("wrapper:release", stopMusic);
      this.app.soundManager.volume = effectsVolume;
      this.setPaused(false, false);
      resumeButton.removeEventListener("click", resume);
      exitButton.removeEventListener("click", exit);
      pauseButton.removeEventListener("click", pause);
      window.removeEventListener("keydown", onKey, true);
      this.app.off("game:pause-request", this.setPaused, this);
      this.app.off("segment:start", start);
      this.app.off("game:explore", start);
      this.app.off("segment:complete", complete);
    });
  }
  /** @param {boolean} paused */
  setPaused(paused, lockPointer = true) {
    if (!paused && lockPointer && this.paused && this._playing) {
      this.resume();
      return;
    }
    if (paused && this._resumeRequest) {
      this._resumeRequest.abort();
      document.exitPointerLock?.();
      this.app.fire("game:pause", true);
    }
    const pauseScreen = this._pauseScreen;
    const resumeButton = this._resumeButton;
    if (!pauseScreen || !resumeButton) return;
    if (paused === this.paused || (paused && !this._playing)) return;
    this.paused = paused;
    if (paused) {
      this._savedTimeScale = this.app.timeScale;
      this._resumeSound = !this.app.soundManager.suspended;
      this.app.timeScale = 0;
      this.app.soundManager.suspend();
    } else {
      this.app.timeScale = this._savedTimeScale;
      if (this._resumeSound) this.app.soundManager.resume();
    }
    document.body.classList.toggle("game-paused", paused);
    pauseScreen.classList.toggle("hidden", !paused);
    this.app.fire("game:pause", paused);
    if (paused) {
      document.exitPointerLock?.();
      if (document.hasFocus() && !document.hidden) resumeButton.focus({ preventScroll: true });
    } else {
      resumeButton.blur();
      if (lockPointer && this._playing) {
        this.app.fire("wrapper:lock");
        const canvas = this.app.graphicsDevice.canvas;
        if (canvas instanceof HTMLCanvasElement) canvas.focus({ preventScroll: true });
        if (
          canvas instanceof HTMLCanvasElement &&
          window.matchMedia("(pointer: fine)").matches
        ) {
          canvas.requestPointerLock?.()?.catch(() => this.setPaused(true));
        }
      }
    }
  }

  resume() {
    const button = this._resumeButton;
    const status = this._pauseStatus;
    if (
      !this.paused ||
      !this._playing ||
      this._resumeRequest ||
      !button ||
      !status
    )
      return;
    const request = new AbortController();
    this._resumeRequest = request;
    let failed = false;
    button.disabled = true;
    status.textContent = "正在載入場景……";
    status.classList.remove("hidden");
    status.setAttribute("role", "status");
    const finish = () => {
      if (this._resumeRequest !== request) return;
      this._resumeRequest = null;
      button.disabled = false;
      if (!failed) status.classList.add("hidden");
    };
    request.signal.addEventListener("abort", finish, { once: true });
    this.app.fire("wrapper:lock");
    const canvas = this.app.graphicsDevice.canvas;
    if (canvas instanceof HTMLCanvasElement) {
      canvas.focus({ preventScroll: true });
      if (window.matchMedia("(pointer: fine)").matches) {
        canvas.requestPointerLock?.()?.catch(() => this.setPaused(true));
      }
    }
    const ready = this.sceneLoader?.ensureLoaded() ?? Promise.resolve();
    void ready
      .then(() => {
        if (
          !request.signal.aborted &&
          document.hasFocus() &&
          !document.hidden
        ) {
          this.setPaused(false, false);
        }
      })
      .catch((error) => {
        if (
          request.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        )
          return;
        failed = true;
        status.textContent = "無法載入場景，請再試一次。";
        status.setAttribute("role", "alert");
        document.exitPointerLock?.();
        console.error("Resume failed:", error);
      })
      .finally(() => {
        request.signal.removeEventListener("abort", finish);
        finish();
      });
  }
}
export { GameState };
