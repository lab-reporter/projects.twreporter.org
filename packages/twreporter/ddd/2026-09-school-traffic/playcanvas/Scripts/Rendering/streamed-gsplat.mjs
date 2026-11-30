// @ts-check
import {
  Asset,
  Entity,
  Script,
  platform,
  GSPLAT_BUDGET_TARGET,
  GSPLATDATA_COMPACT,
  GSPLAT_DEBUG_LOD,
  GSPLAT_DEBUG_NONE,
} from "playcanvas";

export class StreamedSogLoader extends Script {
  static scriptName = "streamedSogLoader";

  /** @attribute */
  splatUrl =
    "https://storage.googleapis.com/data-reporter-infographics/dev/2026-09-school-traffic/scenes/10-42k-20m-structures/lod-meta.json";

  /** @attribute */
  desktopBudget = 4_000_000;

  /** @attribute */
  mobileBudget = 1_000_000;

  /** @attribute */
  lodBaseDistance = 50;

  /** @attribute */
  desktopLodMultiplier = 1.5;

  /** @attribute */
  mobileLodMultiplier = 1.5;

  /** @attribute */
  maxPixelRatio = 1.5;

  /** @attribute */
  colorizeLods = false;

  /** @type {Asset<'gsplat'> | null} */
  _asset = null;

  /** @type {Entity | null} */
  _model = null;

  /** @type {Promise<void> | null} */
  _loading = null;

  /** @type {(() => void) | null} */
  _cancelLoad = null;

  /** @type {number | undefined} */
  _unloadTimer;

  /** @type {ResizeObserver | null} */
  _resizeObserver = null;

  _paused = false;

  get ready() {
    return this._model !== null && this._loading === null;
  }

  initialize() {
    this.applySettings();
    const canvas = this.app.graphicsDevice.canvas;
    if (canvas instanceof HTMLCanvasElement) {
      this._resizeObserver = new ResizeObserver(this.resizeResolution);
      this._resizeObserver.observe(canvas);
    }
    for (const name of [
      "desktopBudget",
      "mobileBudget",
      "lodBaseDistance",
      "desktopLodMultiplier",
      "mobileLodMultiplier",
      "maxPixelRatio",
      "colorizeLods",
    ]) {
      this.on(`attr:${name}`, this.applySettings, this);
    }
    this.once("destroy", this.cleanup, this);
    this.app.on("game:pause", this.onPause, this);
    this.app.on("wrapper:release", this.unload, this);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    void this.ensureLoaded().catch(this.onLoadError);
  }

  applySettings() {
    this.resizeResolution();

    const gsplat = this.app.scene.gsplat;
    gsplat.splatBudget = platform.mobile
      ? this.mobileBudget
      : this.desktopBudget;
    gsplat.splatBudgetMode = GSPLAT_BUDGET_TARGET;
    gsplat.dataFormat = GSPLATDATA_COMPACT;
    gsplat.stochastic = false;
    gsplat.colorUpdateAngle = 5;
    gsplat.lodUpdateDistance = 1;
    gsplat.lodUpdateAngle = 30;
    gsplat.lodBehindPenalty = 3;
    // Sparse street chunks need their full bounds to retain nearby foreground detail.
    gsplat.lodDistanceShrink = 0;
    gsplat.lodUnderfillLimit = 1;
    gsplat.cooldownTicks = platform.mobile ? 10 : 100;
    gsplat.minContribution = 1;
    gsplat.minPixelSize = 2;
    gsplat.foveationStrength = 0;
    gsplat.alphaClip = 1 / 255;
    gsplat.alphaClipForward = 2 / 255;
    gsplat.antiAlias = false;
    gsplat.radialSorting = false;
    gsplat.useTonemap = false;
    gsplat.useFog = false;
    gsplat.debug = this.colorizeLods ? GSPLAT_DEBUG_LOD : GSPLAT_DEBUG_NONE;
    if (this._model?.gsplat) {
      this._model.gsplat.lodBaseDistance = this.lodBaseDistance;
      this._model.gsplat.lodMultiplier = platform.mobile
        ? this.mobileLodMultiplier
        : this.desktopLodMultiplier;
    }
    this.app.renderNextFrame = true;
  }

  resizeResolution = () => {
    const device = this.app.graphicsDevice;
    const canvas = device.canvas;
    if (!(canvas instanceof HTMLCanvasElement)) return;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    device.maxPixelRatio = Math.min(
      this.maxPixelRatio,
      Math.sqrt((1920 * 1080) / (width * height)),
    );
    this.app.updateCanvasSize();
    this.app.renderNextFrame = true;
  };

  /** @returns {Promise<void>} */
  ensureLoaded() {
    this.cancelUnload();
    if (this._loading) return this._loading;
    if (this.ready) return Promise.resolve();
    const system = this.app.systems.gsplat;
    if (!system)
      return Promise.reject(new Error("GSplat rendering is not available"));

    const asset = new Asset("streamed-sog", "gsplat", {
      url: this.splatUrl,
      filename: "lod-meta.json",
    });
    this._asset = asset;
    /** @type {(() => void) | undefined} */
    let removeListeners;
    /** @type {Promise<void>} */
    const pending = new Promise((resolve, reject) => {
      /** @param {string} error */
      const onError = (error) => reject(new Error(error));
      /**
       * @param {import('playcanvas').CameraComponent} camera
       * @param {import('playcanvas').Layer} layer
       * @param {boolean} ready
       * @param {number} loadingCount
       */
      const onFrame = (camera, layer, ready, loadingCount) => {
        const component = this._model?.gsplat;
        if (
          this._asset !== asset ||
          !component ||
          !component.layers.includes(layer.id)
        )
          return;
        if (ready && loadingCount === 0) {
          component.lodRangeMin = 0;
          resolve();
          this.app.renderNextFrame = true;
        }
      };
      const onLoad = () => {
        if (this._asset !== asset) return;
        const resource = asset.resource;
        if (!resource || !("octree" in resource) || !resource.octree) {
          reject(new Error("Expected a streamed SOG octree"));
          return;
        }
        const coarsest = resource.octree.lodLevels - 1;
        const model = new Entity("streamed-sog", this.app);
        model.addComponent("gsplat", {
          asset,
          unified: true,
          lodBaseDistance: this.lodBaseDistance,
          lodMultiplier: platform.mobile
            ? this.mobileLodMultiplier
            : this.desktopLodMultiplier,
          lodRangeMin: coarsest,
          lodRangeMax: coarsest,
          castShadows: false,
        });
        this._model = model;
        system.on("frame:ready", onFrame);
        this.entity.addChild(model);
        this.app.renderNextFrame = true;
      };
      this._cancelLoad = () =>
        reject(new DOMException("SOG load canceled", "AbortError"));
      removeListeners = () => {
        asset.off("load", onLoad);
        asset.off("error", onError);
        system.off("frame:ready", onFrame);
      };
      asset.once("load", onLoad);
      asset.once("error", onError);
      this.app.assets.add(asset);
      this.app.assets.load(asset);
    });
    const loading = pending
      .catch((error) => {
        if (this._asset === asset) this.unload();
        throw error;
      })
      .finally(() => {
        removeListeners?.();
        if (this._loading === loading) {
          this._loading = null;
          this._cancelLoad = null;
        }
      });
    this._loading = loading;
    return loading;
  }

  /** @param {boolean} paused */
  onPause(paused) {
    this._paused = paused;
    if (paused) this.scheduleUnload();
    else void this.ensureLoaded().catch(this.onLoadError);
  }

  onBlur = () => {
    if (this._paused) this.scheduleUnload();
  };

  onVisibilityChange = () => {
    if (document.hidden) this.onBlur();
  };

  scheduleUnload() {
    this.cancelUnload();
    this._unloadTimer = window.setTimeout(() => {
      this._unloadTimer = undefined;
      this.unload();
    }, 10000);
  }

  cancelUnload() {
    window.clearTimeout(this._unloadTimer);
    this._unloadTimer = undefined;
  }

  /** @param {Error} error */
  onLoadError(error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) {
      console.error("Streamed SOG load failed:", error);
    }
  }

  unload() {
    const asset = this._asset;
    this._asset = null;
    this._model?.destroy();
    this._model = null;
    this._cancelLoad?.();
    this._cancelLoad = null;
    this._loading = null;
    if (asset) {
      asset.unload();
      this.app.assets.remove(asset);
    }
  }

  cleanup() {
    this._resizeObserver?.disconnect();
    this.cancelUnload();
    this.app.off("game:pause", this.onPause, this);
    this.app.off("wrapper:release", this.unload, this);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.unload();
  }
}
