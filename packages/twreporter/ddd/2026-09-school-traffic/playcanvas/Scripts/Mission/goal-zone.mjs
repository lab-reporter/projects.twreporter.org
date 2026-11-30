import {
    ADDRESS_REPEAT,
    CULLFACE_NONE,
    Color,
    DITHER_BLUENOISE,
    Mesh,
    MeshInstance,
    PIXELFORMAT_RGBA8,
    Script,
    StandardMaterial,
    Texture
} from 'playcanvas';

const STRIPES = 16;

/**
 * Crazy Taxi style goal: a glowing, scrolling-stripe open box that fades out once the Player enters.
 * Size comes from this entity's box collision component, which must have no rigidbody (trigger).
 * Materials are opaque with dithered opacity so they write depth and splats in front cover the zone.
 */
class GoalZone extends Script {
    static scriptName = 'goalZone';

    /**
     * Required matching zoneId in info.csv / dialog.csv.
     * @attribute
     */
    zoneId = '';

    /** @attribute @type {Color} */
    color = new Color(0.2, 1, 0.2);

    /** @attribute @type {number} */
    glow = 2;

    /** @attribute @type {number} */
    linesPerMeter = 2;

    /** @attribute @type {number} */
    scrollSpeed = 0.6;

    /** @attribute @type {number} */
    fadeSpeed = 3;

    /** @attribute @type {number} */
    baseOpacity = 0.35;

    _material;
    _baseMaterial;
    _fade = 1;
    _reached = false;
    _time = 0;

    initialize() {
        const collision = this.entity.collision;
        if (collision?.type !== 'box' || this.entity.rigidbody) {
            throw new Error('GoalZone: add a box collision component and no rigidbody.');
        }

        const { x: hx, y: hy, z: hz } = collision.halfExtents;
        const h = hy * 2;
        const device = this.app.graphicsDevice;

        const stripes = new Texture(device, {
            width: 1,
            height: STRIPES,
            format: PIXELFORMAT_RGBA8,
            mipmaps: false,
            addressU: ADDRESS_REPEAT,
            addressV: ADDRESS_REPEAT
        });
        const pixels = stripes.lock();
        for (let i = 0; i < STRIPES; i++) {
            pixels.set([255, 255, 255, i < 2 ? 255 : 0], i * 4);
        }
        stripes.unlock();

        const positions = [];
        const uvs = [];
        const indices = [];
        const corners = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz], [-hx, -hz]];
        for (let i = 0; i < 4; i++) {
            const [x0, z0] = corners[i];
            const [x1, z1] = corners[i + 1];
            positions.push(x0, -hy, z0, x0, hy, z0, x1, -hy, z1, x1, hy, z1);
            uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
            const k = i * 4;
            indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
        const mesh = new Mesh(device);
        mesh.setPositions(positions);
        mesh.setUvs(0, uvs);
        mesh.setIndices(indices);
        mesh.update();

        const m = new StandardMaterial();
        m.useLighting = false;
        m.useSkybox = false;
        m.diffuse = Color.BLACK;
        m.emissive = this.color;
        m.opacityMap = stripes;
        m.opacityMapChannel = 'a';
        m.opacityMapTiling.set(1, h * this.linesPerMeter);
        m.opacityDither = DITHER_BLUENOISE;
        m.cull = CULLFACE_NONE;
        m.update();
        this._material = m;

        const y = -hy + 0.02;
        const base = new Mesh(device);
        base.setPositions([-hx, y, -hz, hx, y, -hz, hx, y, hz, -hx, y, hz]);
        base.setIndices([0, 2, 1, 0, 3, 2]);
        base.update();

        const b = new StandardMaterial();
        b.useLighting = false;
        b.useSkybox = false;
        b.diffuse = Color.BLACK;
        b.emissive = this.color;
        b.opacityDither = DITHER_BLUENOISE;
        b.cull = CULLFACE_NONE;
        b.update();
        this._baseMaterial = b;

        this.entity.addComponent('render', {
            meshInstances: [new MeshInstance(mesh, m), new MeshInstance(base, b)],
            castShadows: false
        });

        collision.on('triggerenter', this.onTriggerEnter, this);
    }

    onTriggerEnter(other) {
        if (!this._reached && other.script?.playerController) {
            this._reached = true;
            this.app.fire('goal:reached', this.entity);
        }
    }

    update(dt) {
        this._time += dt;
        if (this._reached) {
            this._fade = Math.max(0, this._fade - dt * this.fadeSpeed);
            if (this._fade === 0) {
                this.entity.enabled = false;
                return;
            }
        }

        const pulse = this.glow * (0.8 + 0.2 * Math.sin(this._time * 5));
        const m = this._material;
        m.opacity = this._fade;
        m.emissiveIntensity = pulse;
        m.opacityMapOffset.set(0, -this._time * this.scrollSpeed);
        m.update();

        const b = this._baseMaterial;
        b.opacity = this.baseOpacity * this._fade;
        b.emissiveIntensity = pulse;
        b.update();
    }
}

export { GoalZone };
