// @ts-check
import { Asset, Script } from "playcanvas";

export class GSplatDebug extends Script {
  static scriptName = "gsplatDebug";

  /**
   * Maximum world-space Y retained by the Editor Console helper.
   * Initial value only; tune it to keep the street and remove the sky.
   * @attribute
   * @type {number}
   */
  skyHeight = 20;

  initialize() {
    const reference = this.entity.gsplat?.asset;
    this.entity.enabled = false;
    if (reference !== undefined && reference !== null) {
      const asset =
        reference instanceof Asset ? reference : this.app.assets.get(reference);
      asset?.unload();
    }
  }
}
