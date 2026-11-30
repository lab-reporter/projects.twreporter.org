import { Asset, CULLFACE_NONE, Entity, FILTER_NEAREST, Script, StandardMaterial, Texture } from 'playcanvas';

/**
 * Put on an entity with a `zone` (e.g. a zebra crossing, with `safe` ticked so it overrides the road).
 * Lets cars through for `goTime` seconds, then stops them in front of the zone's ground outline for
 * `stopTime` seconds, and repeats. `phase` selects the start: 0 = cars stop, 1 = cars go.
 * When `warnWhileCarsGo` is enabled, the zone's `warning` is ticked during pedestrian red; during green
 * it is cleared. Fires `zone:change` (entity) on each switch. The cycle restarts on `game:start`.
 * `remaining` is the seconds left in the current phase (for the pedestrian signal countdown).
 */
class Crosswalk extends Script {
    static scriptName = 'crosswalk';

    /** @attribute @type {number} */
    goTime = 20;

    /** @attribute @type {number} */
    stopTime = 8;

    /** @attribute @type {number} @min 0 @max 1 @description 0 = cars stop; 1 = cars go. */
    phase = 0;

    /** @attribute @type {number} @min -1 @max 1 @description Pedestrian-only phase at the start of stage 2: -1 = keep the current cycle; 0 = cars stop; 1 = cars go. */
    pedestrianOnlyPhase = -1;

    /** @attribute @type {boolean} @description Show a player warning while cars can go. */
    warnWhileCarsGo = true;

    stopping = false;
    _segment = 1;

    _time = 0;

    initialize() {
        if (!this.entity.script.zone) {
            throw new Error('Crosswalk: put it on an entity with the zone script.');
        }
        this._setStopping(this._isStopping());
        this.app.on('game:start', this.onGameStart, this);
        this.app.on('segment:start', this.onSegmentStart, this);
        this.on('destroy', () => {
            this.app.off('game:start', this.onGameStart, this);
            this.app.off('segment:start', this.onSegmentStart, this);
        });
    }

    get remaining() {
        const t = this._cycleTime;
        return this.stopping ? this.goTime + this.stopTime - t : this.goTime - t;
    }

    get _cycleTime() {
        const phase = this._segment === 2 && this.pedestrianOnlyPhase >= 0 ? this.pedestrianOnlyPhase : this.phase;
        return (this._time + (phase === 0 ? this.goTime : 0)) % (this.goTime + this.stopTime);
    }

    onGameStart() {
        this.resetCycle();
    }

    onSegmentStart(segment) {
        this._segment = segment;
        if (segment === 2 && this.pedestrianOnlyPhase >= 0) this.resetCycle();
    }

    resetCycle() {
        this._time = 0;
        this._setStopping(this._isStopping());
        this.app.fire('zone:change', this.entity);
    }

    update(dt) {
        this._time += dt;
        const stopping = this._isStopping();
        if (stopping !== this.stopping) {
            this._setStopping(stopping);
            this.app.fire('zone:change', this.entity);
        }
    }

    _isStopping() {
        return this._cycleTime >= this.goTime;
    }

    _setStopping(stopping) {
        this.stopping = stopping;
        this.entity.script.zone.warning = this.warnWhileCarsGo && !stopping;
    }
}

/** Vehicle signal head. Shares its crossing's clock without changing when cars stop. */
class TrafficLight extends Script {
    static scriptName = 'trafficLight';

    /** @attribute @type {Entity} */
    crossing;

    /** @attribute @type {number} @min 0 */
    yellowTime = 3;

    /** @attribute @type {boolean} */
    invert = false;

    _bulbs = [];
    _color = '';

    initialize() {
        if (!this.crossing?.script?.crosswalk) {
            throw new Error('TrafficLight: assign an entity with the crosswalk script.');
        }
        for (const color of ['Red', 'Yellow', 'Green']) {
            const bulb = this.entity.findByName(`Light-${color}`);
            if (!bulb?.render?.meshInstances.length) {
                throw new Error(`TrafficLight: missing Light-${color} mesh.`);
            }
            for (const mesh of bulb.render.meshInstances) {
                const original = mesh.material;
                const material = original.clone();
                mesh.material = material;
                this._bulbs.push({ color, mesh, original, material });
            }
        }
        this.update();
        this.on('destroy', () => {
            for (const { mesh, original, material } of this._bulbs) {
                mesh.material = original;
                material.destroy();
            }
        });
    }

    update() {
        const signal = this.crossing.script.crosswalk;
        const stopping = this.invert ? !signal.stopping : signal.stopping;
        const color = stopping ? 'Red' : signal.remaining <= this.yellowTime ? 'Yellow' : 'Green';
        if (color === this._color) return;
        this._color = color;
        for (const bulb of this._bulbs) {
            const on = bulb.color === color;
            bulb.material.diffuse.copy(bulb.original.diffuse).mulScalar(on ? 1 : 0.04);
            bulb.material.emissive.copy(bulb.original.emissive).mulScalar(on ? 1 : 0);
            bulb.material.update();
        }
    }
}

export { Crosswalk, TrafficLight };

/** Two-panel LED pedestrian signal; the crossing remains the only clock. */
class PedestrianLight extends Script {
    static scriptName = 'pedestrianLight';

    /** @attribute @type {Entity} */
    crossing;

    /** @attribute @type {number} @min 0 */
    flashTime = 5;

    /** @attribute @type {Asset} @assetType binary */
    dottedFont;

    /** @attribute @type {Asset} @assetType texture */
    redFigure;

    /** @attribute @type {Asset} @assetType texture */
    greenFigure;

    _ready = false;
    _alive = true;
    _font = null;
    _redImage = null;
    _greenImage = null;
    _panels = [];
    _frame = '';

    initialize() {
        if (!this.crossing?.script?.crosswalk) {
            throw new Error('PedestrianLight: assign a crossing with the crosswalk script.');
        }
        for (const [name, y] of [['Light-Top', -0.00225], ['Light-Bottom', -0.26225]]) {
            const bulb = this.entity.findByName(name);
            if (!bulb?.render) throw new Error(`PedestrianLight: missing ${name}.`);
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 256;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('PedestrianLight: Canvas 2D is unavailable.');
            const texture = new Texture(this.app.graphicsDevice, {
                width: 256, height: 256, mipmaps: false,
                minFilter: FILTER_NEAREST, magFilter: FILTER_NEAREST
            });
            texture.setSource(canvas);
            const material = new StandardMaterial();
            material.useLighting = false;
            material.useSkybox = false;
            material.diffuse.set(0, 0, 0);
            material.emissive.set(1, 1, 1);
            material.emissiveIntensity = 30;
            material.emissiveMap = texture;
            material.cull = CULLFACE_NONE;
            material.update();
            const face = new Entity(`${name}-LED`);
            bulb.addChild(face);
            face.setLocalPosition(0, y, 0.0365);
            face.setLocalEulerAngles(90, 0, 0);
            face.setLocalScale(0.19, 1, 0.19);
            face.addComponent('render', { type: 'plane', castShadows: false, receiveShadows: false });
            face.render.meshInstances[0].material = material;
            this._panels.push({ canvas, context, texture, material, face });
        }
        this._loadArtwork().catch(error => console.error('PedestrianLight artwork failed:', error));
        this.on('destroy', () => {
            this._alive = false;
            if (this._font) document.fonts.delete(this._font);
            for (const panel of this._panels) {
                panel.face.destroy();
                panel.material.destroy();
                panel.texture.destroy();
            }
        });
    }

    async _loadArtwork() {
        const load = asset => {
            if (!asset) return Promise.reject(new Error('Assign the Doto font and official red/green textures.'));
            if (asset.resource) return Promise.resolve();
            return new Promise((resolve, reject) => {
                const loaded = () => { asset.off('error', failed); resolve(); };
                const failed = error => { asset.off('load', loaded); reject(error); };
                asset.once('load', loaded);
                asset.once('error', failed);
                this.app.assets.load(asset);
            });
        };
        await Promise.all([this.dottedFont, this.redFigure, this.greenFigure].map(load));
        const font = await new FontFace('PedestrianDoto', this.dottedFont.resource, { weight: '100 900', variationSettings: '"ROND" 100' }).load();
        if (!this._alive) return;
        this._font = font;
        document.fonts.add(font);
        this._redImage = this.redFigure.resource.getSource();
        this._greenImage = this.greenFigure.resource.getSource();
        this._ready = true;
        this.update();
    }

    update() {
        if (!this._ready) return;
        const signal = this.crossing.script.crosswalk;
        const seconds = Math.ceil(signal.remaining);
        const flash = signal.stopping && signal.remaining <= this.flashTime;
        const visible = !flash || Math.floor(signal._time * 2) % 2 === 0;
        const key = signal.stopping ? `${seconds}:${visible}` : 'red';
        if (key === this._frame) return;
        this._frame = key;
        this._panels.forEach((panel, index) => {
            const c = panel.context;
            c.setTransform(8, 0, 0, 8, 0, 0);
            c.imageSmoothingEnabled = false;
            c.fillStyle = '#020504';
            c.fillRect(0, 0, 32, 32);
            if (index === 0 && signal.stopping) {
                c.fillStyle = '#22ff55';
                c.font = '700 27px PedestrianDoto';
                c.textAlign = 'center';
                c.textBaseline = 'middle';
                c.fillText(String(seconds), 16, 17, 30);
            } else if (index === 0 && !signal.stopping) {
                c.drawImage(this._redImage, 0, 0, 32, 32);
            } else if (index === 1 && signal.stopping && visible) {
                c.drawImage(this._greenImage, 0, 0, 32, 32);
            }
            panel.texture.upload();
        });
    }
}

export { PedestrianLight };
