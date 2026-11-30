// @ts-check
import { Script } from "playcanvas";

/** @import { Asset } from 'playcanvas' */

/**
 * Adds the `html` layout and `css` styles to the page inside a full-screen #ui container.
 * Put it first in the UI entity's script order so dialog, infoBox and crosshair can find their elements.
 */
class Ui extends Script {
  static scriptName = "ui";

  /**
   * @attribute
   * @type {Asset<'html'> | undefined}
   * @resource html
   */
  html;

  /**
   * @attribute
   * @type {Asset<'css'> | undefined}
   * @resource css
   */
  css;

  initialize() {
    if (!this.html?.resource || !this.css?.resource) {
      throw new Error("Ui: assign the html and css assets.");
    }
    const startScreen = document.getElementById("start-screen");
    if (!startScreen)
      throw new Error("Ui: configure the loading-screen.js loading screen.");

    const style = document.createElement("style");
    style.textContent = this.css.resource;
    document.head.appendChild(style);

    const root = document.createElement("div");
    root.id = "ui";
    root.innerHTML = this.html.resource;
    document.body.appendChild(root);
    root.prepend(startScreen);

    this.on("destroy", () => {
      style.remove();
      root.remove();
      document.getElementById("start-screen-style")?.remove();
    });
  }
}

export { Ui };
