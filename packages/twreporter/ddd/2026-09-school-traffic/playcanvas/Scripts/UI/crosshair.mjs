import { Script, Vec3 } from 'playcanvas';

/** @import { Entity } from 'playcanvas' */

const end = new Vec3();

/**
 * Casts a ray from `camera` each frame. When it hits a zone with CSV infoContent within `range`,
 * adds `active` to #crosshair and shows #info-prompt (layout in ui.html / ui.css).
 * Left click fires `tip:open` with that zone, right click fires `tip:close`. Only while the pointer is locked.
 * On touch screens tapping #info-prompt fires `tip:open` instead.
 * Static rigidbodies block the ray; other triggers are ignored.
 */
class Crosshair extends Script {
    static scriptName = 'crosshair';

    /**
     * @attribute
     * @type {Entity}
     */
    camera;

    /** @attribute @type {number} */
    range = 5;

    _target = null;
    _dot;
    _prompt;
    _catalog;

    initialize() {
        this._catalog = this.entity.script.csvContent;
        if (!this._catalog) throw new Error('Crosshair: add csvContent to the UI entity.');
        this._dot = document.getElementById('crosshair');
        this._prompt = document.getElementById('info-prompt');
        if (!this.camera || !this._dot || !this._prompt) {
            throw new Error('Crosshair: assign the camera, and put the ui script before crosshair.');
        }

        const canvas = this.app.graphicsDevice.canvas;
        const onPointerDown = (e) => {
            if (!document.pointerLockElement) {
                return;
            }
            if (e.button === 0 && this._target) {
                this.app.fire('tip:open', this._target);
            } else if (e.button === 2) {
                this.app.fire('tip:close');
            }
        };
        const onContextMenu = e => e.preventDefault();
        const onPromptTap = (e) => {
            if (this._target) {
                e.preventDefault();
                this.app.fire('tip:open', this._target);
            }
        };
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('contextmenu', onContextMenu);
        this._prompt.addEventListener('pointerdown', onPromptTap);
        this.on('destroy', () => {
            canvas.removeEventListener('pointerdown', onPointerDown);
            canvas.removeEventListener('contextmenu', onContextMenu);
            this._prompt.removeEventListener('pointerdown', onPromptTap);
        });
    }

    update() {
        const start = this.camera.getPosition();
        end.copy(this.camera.forward).mulScalar(this.range).add(start);
        const hit = this.app.systems.rigidbody.raycastFirst(start, end, {
            filterCallback: e => e.rigidbody?.type === 'static' ||
                !!e.script?.zone && this._catalog.hasInfo(e.script.zone)
        });
        const zone = hit?.entity.script?.zone;
        const target = zone && this._catalog.hasInfo(zone) ? hit.entity : null;

        if (target !== this._target) {
            this._target = target;
            this._dot.classList.toggle('active', !!target);
            this._prompt.classList.toggle('hidden', !target);
        }
    }
}

export { Crosshair };
