import { BLEND_NORMAL, Script, StandardMaterial } from 'playcanvas';

/**
 * Turns this entity's render mesh into an invisible depth-only shape, drawn after the splats and
 * before the goal zone, so the zone is hidden behind the real object the shape stands in for.
 */
class SplatOccluder extends Script {
    static scriptName = 'splatOccluder';

    initialize() {
        const render = this.entity.render;
        if (!render) {
            throw new Error('SplatOccluder: add a render component shaped like the object to occlude.');
        }

        const m = new StandardMaterial();
        m.redWrite = false;
        m.greenWrite = false;
        m.blueWrite = false;
        m.alphaWrite = false;
        m.blendType = BLEND_NORMAL;
        m.depthWrite = true;
        m.update();

        render.enabled = true;
        render.castShadows = false;
        render.meshInstances.forEach((mi) => {
            mi.material = m;
            mi.calculateSortDistance = () => -5e5;
        });
    }
}

export { SplatOccluder };
