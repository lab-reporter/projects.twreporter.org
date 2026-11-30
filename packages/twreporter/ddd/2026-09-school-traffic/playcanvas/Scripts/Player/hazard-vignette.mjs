import { Color, Script } from 'playcanvas';
import { activeHazards } from '../Mission/zone.mjs';

/** @import { Entity } from 'playcanvas' */

/**
 * Fades the camera's CameraFrame vignette while the Player is inside a zone with `hazard` or `warning` ticked.
 * Hazard zones use the camera's own vignette color at `maxIntensity` (hazard wins when both overlap;
 * inside a `safe` zone only safe zones count);
 * warning zones use `warningColor` at `warningIntensity`.
 */
class HazardVignette extends Script {
    static scriptName = 'hazardVignette';

    /**
     * @attribute
     * @title Camera
     * @type {Entity}
     */
    camera;

    /** @attribute @type {number} */
    maxIntensity = 0.5;

    /** @attribute @type {number} */
    warningIntensity = 0.25;

    /** @attribute */
    warningColor = new Color(1, 0.55, 0);

    /** @attribute @type {number} */
    fadeSpeed = 8;

    _vignette;
    _targetIntensity = 0;
    _hazardColor = new Color();
    _targetColor = new Color();
    _zones = new Set();

    postInitialize() {
        const vignette = this.camera?.script?.cameraFrame?.vignette;
        if (!vignette?.enabled) {
            throw new Error('HazardVignette: enable cameraFrame.vignette (color red) on the Player camera.');
        }

        this._vignette = vignette;
        this._vignette.intensity = 0;
        this._hazardColor.copy(vignette.color);
        this._targetColor.copy(vignette.color);

        this.app.on('zone:enter', this.onEnter, this);
        this.app.on('zone:leave', this.onLeave, this);
        this.app.on('zone:change', this.onChange, this);
        this.on('destroy', () => {
            this.app.off('zone:enter', this.onEnter, this);
            this.app.off('zone:leave', this.onLeave, this);
            this.app.off('zone:change', this.onChange, this);
        });
    }

    onEnter(zone) {
        const z = zone.script.zone;
        if (z.hazard || z.warning || z.safe) {
            this._zones.add(z);
            this._refresh();
        }
    }

    onLeave(zone) {
        if (this._zones.delete(zone.script.zone)) {
            this._refresh();
        }
    }

    onChange(zone) {
        if (this._zones.has(zone.script.zone)) {
            this._refresh();
        }
    }

    _refresh() {
        const zones = activeHazards(this._zones);
        if (zones.length === 0) {
            this._targetIntensity = 0;
            return;
        }
        const hazard = zones.some(z => z.hazard);
        this._targetIntensity = hazard ? this.maxIntensity : this.warningIntensity;
        this._targetColor.copy(hazard ? this._hazardColor : this.warningColor);
    }

    update(dt) {
        const v = this._vignette;
        const k = Math.min(1, dt * this.fadeSpeed);
        v.intensity += (this._targetIntensity - v.intensity) * k;
        v.color.lerp(v.color, this._targetColor, k);
    }
}

export { HazardVignette };
