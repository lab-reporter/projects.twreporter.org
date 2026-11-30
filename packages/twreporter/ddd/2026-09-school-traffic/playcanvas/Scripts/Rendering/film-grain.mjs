import { Script, ShaderChunks, SHADERLANGUAGE_GLSL, SHADERLANGUAGE_WGSL } from 'playcanvas';

const CHUNKS = [
    [SHADERLANGUAGE_GLSL, {
        composeDeclarationsPS: `
            uniform vec4 grainParams;
            float grainHash(vec2 p) {
                vec3 p3 = fract(vec3(p.xyx) * 0.1031);
                p3 += dot(p3, p3.yzx + 33.33);
                return fract((p3.x + p3.y) * p3.z);
            }
        `,
        composeMainEndPS: `
            float grainNoise = grainHash(floor(gl_FragCoord.xy / grainParams.y) + grainParams.w) - 0.5;
            float grainLuma = dot(result, vec3(0.2126, 0.7152, 0.0722));
            result = max(result + grainNoise * grainParams.x * mix(1.0, 1.0 - abs(grainLuma * 2.0 - 1.0), grainParams.z), vec3(0.0));
        `
    }],
    [SHADERLANGUAGE_WGSL, {
        composeDeclarationsPS: `
            uniform grainParams: vec4f;
            fn grainHash(p: vec2f) -> f32 {
                var p3 = fract(vec3f(p.xyx) * 0.1031);
                p3 = p3 + dot(p3, p3.yzx + 33.33);
                return fract((p3.x + p3.y) * p3.z);
            }
        `,
        composeMainEndPS: `
            let grainNoise = grainHash(floor(pcPosition.xy / uniform.grainParams.y) + uniform.grainParams.w) - 0.5;
            let grainLuma = dot(result, vec3f(0.2126, 0.7152, 0.0722));
            result = max(result + grainNoise * uniform.grainParams.x * mix(1.0, 1.0 - abs(grainLuma * 2.0 - 1.0), uniform.grainParams.z), vec3f(0.0));
        `
    }]
];

/**
 * Animated film grain over the 3D view, injected into the cameraFrame compose pass through its
 * custom compose chunks. Put it on the camera entity with cameraFrame; disable it to remove the grain.
 * `luminance` 0 grains every tone equally, 1 keeps the grain to the midtones like film.
 * `speed` is grain changes per second (0 holds still). `uiIntensity` and `speed` also drive the CSS
 * grain on the full-screen paper UI through the --ui-grain / --grain-fps / --grain-play variables.
 */
class FilmGrain extends Script {
    static scriptName = 'filmGrain';

    /**
     * @attribute
     * @range [0, 0.5]
     * @precision 3
     * @step 0.001
     */
    intensity = 0.06;

    /**
     * @attribute
     * @range [1, 4]
     * @precision 1
     * @step 0.1
     */
    size = 1.5;

    /**
     * @attribute
     * @range [0, 1]
     * @precision 2
     * @step 0.01
     */
    luminance = 0.8;

    /**
     * @attribute
     * @range [0, 60]
     * @precision 0
     * @step 1
     */
    speed = 24;

    /**
     * @attribute
     * @range [0, 1]
     * @precision 2
     * @step 0.01
     */
    uiIntensity = 0.2;

    _params = new Float32Array(4);

    _elapsed = 0;

    _seed = Math.random() * 1000;

    initialize() {
        this._paramsId = this.app.graphicsDevice.scope.resolve('grainParams');
        this.toggle(true);
        this.on('enable', () => this.toggle(true));
        this.on('disable', () => this.toggle(false));
        this.on('destroy', () => this.toggle(false));
        this.on('attr', () => this.toggle(this.enabled));
    }

    toggle(on) {
        for (const [language, chunks] of CHUNKS) {
            const shaderChunks = ShaderChunks.get(this.app.graphicsDevice, language);
            for (const name in chunks) {
                shaderChunks.set(name, on ? chunks[name] : '');
            }
        }
        const style = document.documentElement.style;
        style.setProperty('--ui-grain', on ? this.uiIntensity : 0);
        style.setProperty('--grain-fps', Math.max(this.speed, 1));
        style.setProperty('--grain-play', this.speed > 0 ? 'running' : 'paused');
    }

    postUpdate(dt) {
        this._elapsed += dt;
        if (this.speed > 0 && this._elapsed >= 1 / this.speed) {
            this._elapsed = 0;
            this._seed = Math.random() * 1000;
        }
        const p = this._params;
        p[0] = this.intensity;
        p[1] = this.size;
        p[2] = this.luminance;
        p[3] = this._seed;
        this._paramsId.setValue(p);
    }
}

export { FilmGrain };
