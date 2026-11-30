// Run in the PlayCanvas Editor's DevTools Console (not the Launch page).
// Rerun after refreshing the Editor. No extension or asset modification needed.
(() => {
    const id = 'ac6324d9-6dfd-44a3-adca-585e065b6f3e'; // GSplatTest
    const app = editor.call('viewport:app');
    const model = editor.call('entities:get', id);
    if (!app || !model) throw new Error('Open the SchoolTraffic scene containing GSplatTest first.');
    window.stopGSplatDebugClip?.();

    const path = 'components.script.scripts.gsplatDebug';
    let component;
    let lastHeight;
    const modifier = {
        glsl: `
            uniform float uDebugSkyHeight;
            void modifySplatCenter(inout vec3 center) {}
            void modifySplatRotationScale(vec3 originalCenter, vec3 modifiedCenter,
                inout vec4 rotation, inout vec3 scale) {}
            void modifySplatColor(vec3 center, inout vec4 color) {
                if (center.y > uDebugSkyHeight) color.a = 0.0;
            }
        `,
        wgsl: `
            uniform uDebugSkyHeight: f32;
            fn modifySplatCenter(center: ptr<function, vec3f>) {}
            fn modifySplatRotationScale(originalCenter: vec3f, modifiedCenter: vec3f,
                rotation: ptr<function, vec4f>, scale: ptr<function, vec3f>) {}
            fn modifySplatColor(center: vec3f, color: ptr<function, vec4f>) {
                if (center.y > uniform.uDebugSkyHeight) { (*color).a = 0.0; }
            }
        `
    };

    const clear = () => {
        if (component) {
            component.setWorkBufferModifier(null);
            component.deleteParameter('uDebugSkyHeight');
        }
        component = null;
        lastHeight = undefined;
    };
    const refresh = () => {
        const settings = model.get(path);
        const next = app.root.findByGuid(id)?.gsplat;
        const height = settings?.attributes?.skyHeight;
        if (!next || !settings || settings.enabled === false ||
            model.get('components.script.enabled') === false || !Number.isFinite(height)) {
            clear();
            return;
        }
        if (component !== next) {
            clear();
            component = next;
            component.setParameter('uDebugSkyHeight', height);
            component.setWorkBufferModifier(modifier);
        } else if (lastHeight !== height) {
            component.setParameter('uDebugSkyHeight', height);
            component.workBufferUpdate = pc.WORKBUFFER_UPDATE_ONCE;
        }
        lastHeight = height;
    };
    const onChange = () => {
        refresh();
        editor.call('viewport:render');
    };
    const changeHandle = model.on('*:set', onChange);
    const unsetHandle = model.on('*:unset', onChange);
    const frameHandle = editor.on('viewport:update', refresh);
    window.stopGSplatDebugClip = () => {
        changeHandle.unbind();
        unsetHandle.unbind();
        frameHandle.unbind();
        clear();
        delete window.stopGSplatDebugClip;
        editor.call('viewport:render');
    };
    onChange();
    console.info('GSplatTest sky clip ready. Adjust Script > gsplatDebug > Sky Height (world Y). Stop: stopGSplatDebugClip()');
})();
