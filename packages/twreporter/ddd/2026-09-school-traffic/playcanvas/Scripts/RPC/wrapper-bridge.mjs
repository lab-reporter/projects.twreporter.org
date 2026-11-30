// @ts-check
import { Script } from "playcanvas";
import { CallOptions, connect, WindowMessenger } from "../Penpal/penpal.mjs";
import { createPlayerApi } from "./player-api.mjs";

const playerRpcChannel = "full-screen-wrapper";
const callOptions = new CallOptions({ timeout: 5000 });
/**
 * @typedef {{setButtonVisible(visible: boolean): void, lock(): void, release(): void}} WrapperApi
 */
export class WrapperBridge extends Script {
  static scriptName = "wrapperBridge";
  /** @type {import('../Penpal/penpal.mjs').Connection<WrapperApi> | undefined} */
  connection;
  postInitialize() {
    if (window.parent !== window) {
      this.connection = connect({
        messenger: new WindowMessenger({
          remoteWindow: window.parent,
          allowedOrigins: [
            document.referrer ? new URL(document.referrer).origin : "*",
          ],
        }),
        channel: playerRpcChannel,
        timeout: 120000,
        methods: createPlayerApi(this.app),
      });
      void this.connection.promise.catch((error) => {
        console.error("Wrapper connection failed", error);
      });
    }
    this.send((wrapper) => wrapper.setButtonVisible(false, callOptions));
    const release = () => this.send((wrapper) => wrapper.release(callOptions));
    const lock = () => this.send((wrapper) => wrapper.lock(callOptions));
    const pause = () => {
      if (!document.getElementById("cheat-menu")?.hasAttribute("open")) {
        this.app.fire("game:pause-request", true);
      }
    };
    const pointerChange = () => {
      if (document.pointerLockElement !== this.app.graphicsDevice.canvas)
        pause();
    };
    const pointerError = () => {
      if (window.matchMedia("(pointer: fine)").matches) pause();
    };
    const visibilityChange = () => {
      if (document.hidden) pause();
    };
    this.app.on("wrapper:release", release);
    this.app.on("wrapper:lock", lock);
    window.addEventListener("blur", pause);
    document.addEventListener("pointerlockchange", pointerChange);
    document.addEventListener("pointerlockerror", pointerError);
    document.addEventListener("visibilitychange", visibilityChange);
    this.on("destroy", () => {
      this.connection?.destroy();
      this.app.off("wrapper:release", release);
      this.app.off("wrapper:lock", lock);
      window.removeEventListener("blur", pause);
      document.removeEventListener("pointerlockchange", pointerChange);
      document.removeEventListener("pointerlockerror", pointerError);
      document.removeEventListener("visibilitychange", visibilityChange);
    });
  }
  /** @param {(wrapper: import('../Penpal/penpal.mjs').RemoteProxy<WrapperApi>) => Promise<void>} operation */
  send(operation) {
    if (!this.connection) return;
    void this.connection.promise
      .then(operation)
      .catch((error) => console.error("Wrapper RPC failed", error));
  }
}
