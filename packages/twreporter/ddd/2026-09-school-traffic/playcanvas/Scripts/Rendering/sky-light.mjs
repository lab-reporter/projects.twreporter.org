import { Color, EnvLighting, PIXELFORMAT_SRGBA8, Script, Texture } from 'playcanvas';

const SIZE = 32;
const color = new Color();

/**
 * Replaces the scene's environment lighting (ambient + reflections on meshes, not splats) with a
 * vertical gradient: `top` sky, `horizon`, `ground`. Overcast light like this makes car roofs bright
 * and undersides dark. Strength still follows the scene's skybox intensity.
 */
class SkyLight extends Script {
    static scriptName = 'skyLight';

    /** @attribute @type {Color} */
    top = new Color(0.9, 0.92, 0.95);

    /** @attribute @type {Color} */
    horizon = new Color(0.6, 0.6, 0.6);

    /** @attribute @type {Color} */
    ground = new Color(0.15, 0.15, 0.15);

    initialize() {
        const cubemap = new Texture(this.app.graphicsDevice, {
            cubemap: true,
            width: SIZE,
            height: SIZE,
            format: PIXELFORMAT_SRGBA8,
            mipmaps: false
        });
        for (let face = 0; face < 6; face++) {
            const pixels = cubemap.lock({ face });
            for (let row = 0; row < SIZE; row++) {
                for (let col = 0; col < SIZE; col++) {
                    const u = (col + 0.5) / SIZE * 2 - 1;
                    const v = (row + 0.5) / SIZE * 2 - 1;
                    const len = Math.sqrt(1 + u * u + v * v);
                    const y = face === 2 ? 1 / len : face === 3 ? -1 / len : -v / len;
                    color.lerp(this.horizon, y >= 0 ? this.top : this.ground, Math.sqrt(Math.abs(y)));
                    pixels.set([color.r * 255, color.g * 255, color.b * 255, 255], (row * SIZE + col) * 4);
                }
            }
            cubemap.unlock();
        }

        const atlas = EnvLighting.generateAtlas(cubemap);
        cubemap.destroy();
        this.app.scene.envAtlas = atlas;
        this.on('destroy', () => atlas.destroy());
    }
}

export { SkyLight };
