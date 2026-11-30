import {
    ADDRESS_CLAMP_TO_EDGE,
    Asset,
    BLEND_NORMAL,
    BODYGROUP_DYNAMIC,
    BODYGROUP_STATIC,
    BODYTYPE_KINEMATIC,
    BoundingBox,
    Color,
    Entity,
    GSPLAT_DEBUG_LOD,
    Mat4,
    Quat,
    PIXELFORMAT_RGBA8,
    Script,
    StandardMaterial,
    Texture,
    Vec3,
    math,
    platform
} from 'playcanvas';

const position = new Vec3();
const heading = new Vec3();
const lookBehind = new Vec3();
const lookAhead = new Vec3();
const ROUTE_COLOR = new Color(1, 0.6, 0);
const SHADOW_SIZE = 64;
const CAR_SPLAT_OPACITY = {
    glsl: `
        uniform float uCarOpacity;
        void modifySplatCenter(inout vec3 center) {}
        void modifySplatRotationScale(vec3 originalCenter, vec3 modifiedCenter,
                                     inout vec4 rotation, inout vec3 scale) {}
        void modifySplatColor(vec3 center, inout vec4 color) {
            color.a = clamp(color.a * uCarOpacity, 0.0, 1.0);
        }
    `,
    wgsl: `
        uniform uCarOpacity: f32;
        fn modifySplatCenter(center: ptr<function, vec3f>) {}
        fn modifySplatRotationScale(originalCenter: vec3f, modifiedCenter: vec3f,
                                   rotation: ptr<function, vec4f>, scale: ptr<function, vec3f>) {}
        fn modifySplatColor(center: vec3f, color: ptr<function, vec4f>) {
            *color = vec4f((*color).rgb, clamp((*color).a * uniform.uCarOpacity, 0.0, 1.0));
        }
    `
};
const HIT_HEIGHT = 2;
// Extra metres on each side of a yielding car's path that the Player must clear.
const YIELD_MARGIN = 0.5;
const DESKTOP_CAR_LODS = [0, 1, 2];
const MOBILE_CAR_LODS = [2, 3, 4, 5];
const MOBILE_CAR_BUDGET_RATIO = 0.08;
const MOBILE_LOD_HANDOFF_MARGIN = 1;
// PlayCanvas GSplat debug palette for engines without debugLodColors.
const LOD_DEBUG_COLORS = [
    [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0.5, 0], [0, 1, 0.5], [0.5, 0, 1]
];
const mobileTrafficByApp = new WeakMap();

const wrapAngle = a => ((a % 360) + 540) % 360 - 180;

const selectCarLod = (distance, current, near, far, margin) => {
    if (current < 0) return distance < near ? 0 : distance < far ? 1 : 2;
    if (distance >= far + margin) return 2;
    if (distance <= near - margin) return 0;
    if (current === 0 && distance < near + margin) return 0;
    if (current === 2 && distance > far - margin) return 2;
    return 1;
};

function updateMobileCarLods(traffic, sceneBudget) {
    let nearest = null;
    let nearestDistance = Infinity;
    let focusedDistance = Infinity;
    for (const lane of traffic.lanes) {
        const cameraPosition = lane._lodCamera?.getPosition();
        const playerPosition = lane._player?.getPosition() ?? cameraPosition;
        const scale = Math.max(0.01, lane.mobileCarLodDistanceScale);
        const near = Math.max(0, lane.carLod1Distance) * scale;
        const far = Math.max(near, lane.carLod2Distance * scale);
        const margin = Math.min(2, (far - near) * 0.25);
        for (const car of lane._cars) {
            const carPosition = car.entity.getPosition();
            const distance = playerPosition?.distance(carPosition) ?? Infinity;
            car.lodDistance = distance;
            const groundDistance = cameraPosition?.distance(carPosition) ?? distance;
            const nearThreshold = car.lod < 0 ? near : near + (car.mobileNear ? margin : -margin);
            const farThreshold = car.lod < 0 ? far : far + (car.mobileFar ? -margin : margin);
            car.mobileNear = distance < nearThreshold;
            car.mobileFar = distance >= farThreshold;
            car.simpleGroundFollow = lane.carLodEnabled &&
                groundDistance >= far + (car.simpleGroundFollow ? -margin : margin);
            if (!lane.enabled || !lane.carLodEnabled || !car.splats.length) continue;
            if (car === traffic.focused && distance < near + MOBILE_LOD_HANDOFF_MARGIN) {
                focusedDistance = distance;
            }
            if (distance < near && distance < nearestDistance) {
                nearest = car;
                nearestDistance = distance;
            }
        }
    }

    if (focusedDistance === Infinity || nearestDistance + MOBILE_LOD_HANDOFF_MARGIN < focusedDistance) {
        traffic.focused = nearest;
    }
    // Fixed SOG placements consume budget even outside the camera view.
    const carBudget = sceneBudget > 0 ? Math.floor(sceneBudget * MOBILE_CAR_BUDGET_RATIO) : Infinity;
    let remaining = carBudget;
    const nearby = [];
    for (const lane of traffic.lanes) {
        for (const car of lane._cars) {
            car.targetLod = lane.carLodEnabled ? 3 : 0;
            remaining -= car.lodSplatCounts[car.targetLod];
            if (lane.carLodEnabled && !car.mobileFar && car !== traffic.focused) nearby.push(car);
        }
    }

    const focused = traffic.focused;
    if (focused) {
        const counts = focused.lodSplatCounts;
        for (let level = 0; level < 3; level++) {
            const cost = counts[level] - counts[3];
            if (cost > remaining) continue;
            focused.targetLod = level;
            remaining -= cost;
            break;
        }
    }

    nearby.sort((a, b) => a.lodDistance - b.lodDistance);
    for (const car of nearby) {
        const cost = car.lodSplatCounts[2] - car.lodSplatCounts[3];
        if (cost > remaining) continue;
        car.targetLod = 2;
        remaining -= cost;
    }
    for (const car of nearby) {
        if (!car.mobileNear || car.targetLod !== 2) continue;
        const cost = car.lodSplatCounts[1] - car.lodSplatCounts[2];
        if (cost > remaining) continue;
        car.targetLod = 1;
        remaining -= cost;
    }
    for (const lane of traffic.lanes) {
        for (const car of lane._cars) {
            lane.setCarLod(car, car.targetLod, MOBILE_CAR_LODS);
        }
    }
}

const randomHue = (s, l) => {
    const h = Math.random();
    const f = (n) => {
        const k = (n + h * 12) % 12;
        return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };
    return new Color(f(0), f(8), f(4));
};

/**
 * Drives `count` instances of the `carTemplate` template (asset name) along this entity's children
 * (waypoints, in hierarchy order), evenly spaced, with a random speed per car between
 * `minSpeedKmh` and `maxSpeedKmh` (km/h), sampled once on creation. A car reaching the last waypoint
 * respawns at the first. Corners are rounded within `turnRadius` metres of each waypoint.
 * Speed eases toward a safe following / crossing speed, with bounded acceleration and braking.
 * `brakingTime` adds anticipation; `speedResponse` and `turnRate` control easing.
 * Each car gets its own copy of the `paintMaterial` material with a random hue at `paintSaturation` and
 * `paintLightness` (0-1), and `paintMetalness` / `paintClearCoat` to tone down sky reflections,
 * and a soft blob shadow quad under it (`shadowOpacity`, `shadowScale`) instead of real-time shadows.
 * Fires `car:hit` (car entity) once each time the Player's capsule starts touching a car's footprint
 * (measured from the model, extended `frontDistance` metres ahead in the driving direction), without
 * physics. Only a moving car can hit; a touching car stops until the Player moves away, and a car
 * reaching `carGap` metres behind a stopped car stops too. A car that hits the Player yields: it stays
 * stopped until the Player has been out of its path (`yieldDistance` metres ahead) for `resumeDelay` seconds.
 * Each car also gets a kinematic box body sized to the model, so the Player can't walk through it.
 * Embedded `Wheel_*` pivots spin around local X by distance driven over `wheelRadius`.
 * If `wheelTemplate` (asset name) is set, its `Wheel_*` entities replace the car's merged wheel meshes:
 * each part `<name>_XX` takes the material of the car's `<name>` entity, which is hidden, and the
 * wheels spin by the distance driven over `wheelRadius`.
 * Cars stop `crossingDistance` metres before a `carStop` zone's collision footprint when its nearest
 * crosswalk is in its stop phase. A car already past the stop line drives on.
 * Cars never stop inside a `zone` with `noStop` ticked (an intersection): when a stopping crosswalk or a
 * stopped car ahead would leave them inside one, they wait `crossingDistance` metres before it instead.
 * A car already in it, or too fast to stop before it, drives through.
 * Cars face +Z of the template; use `yawOffset` (degrees) if the model faces another way.
 * While Game State's Show Zones is on, the route is drawn as lines.
 */
class Traffic extends Script {
    static scriptName = 'traffic';

    /** @attribute */
    carTemplate = 'Nissan Silvia S13 [Updated]';

    /** @attribute @type {Asset} */
    engineSound;

    /** @attribute @type {Asset} @assetType audio */
    skidSound;

    /** @attribute @type {Asset} @assetType audio */
    hornSound;

    /** @attribute @type {number} @min 0 @max 1 */
    engineVolume = 0.25;

    /**
     * @attribute
     * @type {number}
     * @title Car Splat Opacity
     * @description Opacity multiplier: 0 hides the car splats, 1 preserves the source, above 1 makes them more opaque. Does not affect shadows or collisions.
     * @min 0
     */
    carSplatOpacity = 1.5;

    /** @attribute @title Car LOD Enabled */
    carLodEnabled = true;

    /** @attribute @type {number} @title Car LOD 1 Distance @min 0 */
    carLod1Distance = 12;

    /** @attribute @type {number} @title Car LOD 2 Distance @min 0 */
    carLod2Distance = 35;

    /**
     * Scales the nearest-car range and the far-car LOD threshold on mobile.
     * @attribute
     * @type {number}
     * @title Mobile Car LOD Distance Scale
     * @min 0.01
     */
    mobileCarLodDistanceScale = 0.65;

    /** @attribute @title Follow Ground Collision */
    groundFollow = true;

    /** Ground collision mesh used by wheel raycasts. @attribute @type {Entity} */
    groundEntity;

    /** @attribute @type {number} @title Ground Probe Up @min 0.1 */
    groundProbeUp = 3;

    /** @attribute @type {number} @title Ground Probe Down @min 0.1 */
    groundProbeDown = 8;

    /** Extra wheel-to-ground clearance in world units. @attribute @type {number} */
    groundClearance = 0;

    /** @attribute */
    paintMaterial = 'body_paint';

    /** @attribute */
    wheelTemplate = 'Silvia S13 Wheels';

    /** @attribute @type {number} */
    wheelRadius = 0.3;

    /** @attribute @type {number} */
    paintSaturation = 0.5;

    /** @attribute @type {number} */
    paintLightness = 0.45;

    /** @attribute @type {number} */
    paintMetalness = 0.2;

    /** @attribute @type {number} */
    paintClearCoat = 0.1;

    /** @attribute @type {number} */
    shadowOpacity = 0.6;

    /** @attribute @type {number} */
    shadowScale = 1;

    /** @attribute @type {number} */
    count = 2;

    /**
     * @attribute
     * @type {number}
     * @title Min Speed Kmh
     * @description Minimum cruising speed in km/h. Applied when cars are created.
     * @min 0
     */
    minSpeedKmh = 25;

    /**
     * @attribute
     * @type {number}
     * @title Max Speed Kmh
     * @description Maximum cruising speed in km/h. Applied when cars are created.
     * @min 0
     */
    maxSpeedKmh = 40;

    /** @attribute @type {number} @title Acceleration */
    acceleration = 1.2;

    /** @attribute @type {number} @title Deceleration */
    deceleration = 1.8;

    /**
     * Seconds of extra braking anticipation. Larger values start slowing earlier.
     * @attribute
     * @type {number}
     */
    brakingTime = 5;

    /**
     * Speed easing time in seconds. Larger values make speed changes gentler.
     * @attribute
     * @type {number}
     */
    speedResponse = 1;

    /**
     * Metres before and after each waypoint used to round the corner.
     * @attribute
     * @type {number}
     */
    turnRadius = 6;

    /** @attribute @type {number} */
    carGap = 2;

    /** @attribute @type {number} */
    frontDistance = 1.5;

    /** @attribute @type {number} */
    crossingDistance = 1;

    /** @attribute @type {number} */
    yieldDistance = 4;

    /** @attribute @type {number} */
    resumeDelay = 1;

    /** @attribute @type {number} */
    turnRate = 4;

    /** @attribute @type {number} */
    yawOffset = 0;

    _points = [];
    _ends = [];
    _total = 0;
    _cars = [];
    _show = false;
    _player = null;
    _lodCamera = null;
    _groundFrom = new Vec3();
    _groundTo = new Vec3();
    _groundNormal = new Vec3();
    _groundForward = new Vec3();
    _groundRight = new Vec3();
    _groundMatrix = new Mat4();
    _groundRotation = new Quat();
    _groundOptions = {
        filterCollisionMask: BODYGROUP_STATIC,
        filterCallback: entity => entity === this.groundEntity
    };
    _crosswalks = [];
    _carStops = [];
    _stopLines = null;
    _noStops = [];
    _halfWidth = 0;
    _halfLength = 0;
    _boxHalf = new Vec3();
    _boxCenter = new Vec3();

    initialize() {
        const template = this.app.assets.find(this.carTemplate, 'template');
        if (!template?.resource) {
            throw new Error(`Traffic: no loaded template named "${this.carTemplate}" (enable preload).`);
        }
        const waypoints = this.entity.children.filter(e => e.enabled).map(e => e.getPosition().clone())
            .filter((p, i, points) => i === 0 || p.distance(points[i - 1]) > 0.001);
        this._points = this._roundCorners(waypoints);
        const wheelTemplate = this.wheelTemplate ? this.app.assets.find(this.wheelTemplate, 'template') : null;
        if (this.wheelTemplate && !wheelTemplate?.resource) {
            throw new Error(`Traffic: no loaded template named "${this.wheelTemplate}" (enable preload).`);
        }
        if (this._points.length < 2) {
            throw new Error('Traffic: add at least two waypoint children in driving order.');
        }
        for (let i = 1; i < this._points.length; i++) {
            this._total += this._points[i].distance(this._points[i - 1]);
            this._ends.push(this._total);
        }

        const shadowTexture = new Texture(this.app.graphicsDevice, {
            width: SHADOW_SIZE,
            height: SHADOW_SIZE,
            format: PIXELFORMAT_RGBA8,
            addressU: ADDRESS_CLAMP_TO_EDGE,
            addressV: ADDRESS_CLAMP_TO_EDGE
        });
        const pixels = shadowTexture.lock();
        for (let y = 0; y < SHADOW_SIZE; y++) {
            for (let x = 0; x < SHADOW_SIZE; x++) {
                const u = Math.abs((x + 0.5) / SHADOW_SIZE * 2 - 1);
                const v = Math.abs((y + 0.5) / SHADOW_SIZE * 2 - 1);
                const d = Math.pow(u ** 4 + v ** 4, 0.25);
                const a = 1 - math.smoothstep(0.45, 1, d);
                pixels.set([0, 0, 0, Math.round(a * 255)], (y * SHADOW_SIZE + x) * 4);
            }
        }
        shadowTexture.unlock();

        const shadowMaterial = new StandardMaterial();
        shadowMaterial.useLighting = false;
        shadowMaterial.useSkybox = false;
        shadowMaterial.diffuse = Color.BLACK;
        shadowMaterial.opacityMap = shadowTexture;
        shadowMaterial.opacityMapChannel = 'a';
        shadowMaterial.opacity = this.shadowOpacity;
        shadowMaterial.blendType = BLEND_NORMAL;
        shadowMaterial.depthWrite = false;
        shadowMaterial.update();

        const splatAssets = this.app.assets.list({ type: 'gsplat' });
        const pendingLods = new Map();
        const minSpeed = Math.max(0, Math.min(this.minSpeedKmh, this.maxSpeedKmh)) / 3.6;
        const maxSpeed = Math.max(0, Math.max(this.minSpeedKmh, this.maxSpeedKmh)) / 3.6;
        for (let i = 0; i < this.count; i++) {
            const model = template.resource.instantiate();
            for (const splat of model.findComponents('gsplat')) {
                splat.setWorkBufferModifier(CAR_SPLAT_OPACITY);
            }
            const meshes = model.findComponents('render').flatMap(r => r.meshInstances);
            if (i === 0) {
                const bounds = meshes.map(mi => mi.aabb);
                for (const splat of model.findComponents('gsplat')) {
                    const localBox = splat.customAabb;
                    if (!localBox) {
                        throw new Error('Traffic: preload the Gaussian Splat car asset before creating traffic.');
                    }
                    const splatBox = new BoundingBox();
                    splatBox.setFromTransformedAabb(localBox, splat.entity.getWorldTransform());
                    bounds.push(splatBox);
                }
                if (!bounds.length) {
                    throw new Error(`Traffic: template "${this.carTemplate}" has no render or gsplat bounds.`);
                }
                const box = bounds[0].clone();
                bounds.slice(1).forEach(bound => box.add(bound));
                this._halfWidth = box.halfExtents.x;
                this._halfLength = box.halfExtents.z;
                this._boxHalf.copy(box.halfExtents);
                this._boxCenter.copy(box.center);
            }

            const paint = meshes.filter(mi => mi.material.name === this.paintMaterial);
            if (paint.length) {
                const material = paint[0].material.clone();
                material.diffuse = randomHue(this.paintSaturation, this.paintLightness);
                material.metalness = this.paintMetalness;
                material.clearCoat = this.paintClearCoat;
                material.update();
                paint.forEach((mi) => {
                    mi.material = material;
                });
            }

            const shadow = new Entity('Shadow');
            shadow.addComponent('render', { type: 'plane', material: shadowMaterial, castShadows: false, receiveShadows: false });
            // Draw after the invisible street occluders, which write depth at -5e5.
            shadow.render.meshInstances[0].calculateSortDistance = () => -6e5;
            shadow.setLocalPosition(0, 0.02, 0);
            shadow.setLocalScale(2.2 * this.shadowScale, 1, 4.8 * this.shadowScale);

            const entity = new Entity('Car');
            entity.addChild(shadow);
            entity.addChild(model);
            entity.addComponent('collision', { type: 'box', halfExtents: this._boxHalf, linearOffset: this._boxCenter });
            entity.addComponent('rigidbody', { type: BODYTYPE_KINEMATIC, mask: BODYGROUP_DYNAMIC });

            let wheels = model.find(e => e.name.startsWith('Wheel_'));
            if (wheelTemplate) {
                const wheelRoot = wheelTemplate.resource.instantiate();
                for (const part of wheelRoot.findComponents('render')) {
                    const source = model.findByName(part.entity.name.slice(0, -3))?.render;
                    if (source) {
                        part.meshInstances.forEach((mi) => {
                            mi.material = source.meshInstances[0].material;
                        });
                        source.enabled = false;
                    }
                }
                wheels = wheelRoot.find(e => e.name.startsWith('Wheel_'));
                entity.addChild(wheelRoot);
            }

            const distance = (i * this._total) / this.count;
            this._sampleRoute(distance, position);
            this._sampleRoute(distance - 1, lookBehind);
            this._sampleRoute(distance + 1, lookAhead);
            heading.sub2(lookAhead, lookBehind);
            const yaw = Math.atan2(heading.x, heading.z) * math.RAD_TO_DEG + this.yawOffset;
            // Place cars before the first frame, including while the start screen pauses updates.
            entity.setPosition(position);
            entity.setEulerAngles(0, yaw, 0);
            this.app.root.addChild(entity);
            const speed = math.lerp(minSpeed, maxSpeed, Math.random());
            if (this.engineSound || this.skidSound || this.hornSound) {
                entity.addComponent('sound', {
                    positional: true,
                    refDistance: 3,
                    maxDistance: 35,
                    rollOffFactor: 1.4,
                    distanceModel: 'exponential'
                });
            }
            if (this.engineSound) {
                entity.sound.addSlot('driving', {
                    asset: this.engineSound.id,
                    loop: true,
                    autoPlay: false,
                    startTime: Math.random() * 4,
                    volume: this.engineVolume * 0.25,
                    pitch: 0.75
                });
            }
            if (this.skidSound) {
                entity.sound.addSlot('skid', { asset: this.skidSound.id, volume: 0.1625, overlap: false });
            }
            if (this.hornSound) {
                entity.sound.addSlot('horn', { asset: this.hornSound.id, volume: 0.5, overlap: false });
            }
            const splats = entity.findComponents('gsplat').map(component => {
                // Template clones can hold a direct resource instead of an asset id.
                const original = this.app.assets.get(component.asset) ??
                    splatAssets.find(asset => asset.resource === component.resource);
                if (!original) throw new Error('Traffic: car splats must reference a project asset.');
                const stem = original.name.replace(/(?:-lod\d+)?\.sog$/i, '');
                const lods = platform.mobile ? MOBILE_CAR_LODS : DESKTOP_CAR_LODS;
                const levels = lods.map(level => this.app.assets.find(`${stem}-lod${level}.sog`, 'gsplat'));
                levels.forEach((asset, index) => {
                    if (asset?.resource) return;
                    const name = `${stem}-lod${lods[index]}.sog`;
                    if (pendingLods.has(name)) return;
                    pendingLods.set(name, asset);
                });
                return { component, levels, original, stem };
            });
            const inverse = entity.getWorldTransform().clone().invert();
            const groundContacts = wheels.map(wheel => ({
                wheel,
                rest: inverse.transformPoint(wheel.getPosition(), new Vec3()),
                base: wheel.getLocalPosition().clone(),
                parentScale: wheel.parent.getWorldTransform().getScale(new Vec3()).y,
                height: null
            }));
            const car = { entity, shadow, groundContacts, wheels, splats, lod: -1, speed, currentSpeed: speed, spin: 0, distance, yaw, touching: false, stopped: false, yielding: false, clearTime: 0 };
            this.resolveCarLods(car);
            this._cars.push(car);
        }

        if (pendingLods.size) {
            const registry = this.app.assets;
            const lods = platform.mobile ? MOBILE_CAR_LODS : DESKTOP_CAR_LODS;
            const onLoad = asset => {
                if (asset.type !== 'gsplat' || !asset.resource || !pendingLods.delete(asset.name)) return;
                for (const car of this._cars) {
                    for (const splat of car.splats) {
                        const level = lods.findIndex(lod => asset.name === `${splat.stem}-lod${lod}.sog`);
                        if (level >= 0) splat.levels[level] = asset;
                    }
                    this.resolveCarLods(car);
                }
            };
            const loadHandle = registry.on('load', onLoad);
            const addHandle = registry.on('add', asset => {
                if (asset.type !== 'gsplat' || !pendingLods.has(asset.name)) return;
                if (asset.resource) onLoad(asset);
                else if (!asset.preload) registry.load(asset);
            });
            this.once('destroy', () => {
                loadHandle.off();
                addHandle.off();
            });
            for (const asset of pendingLods.values()) {
                if (asset?.resource) onLoad(asset);
                else if (asset) registry.load(asset);
            }
        }

        this.applyCarOpacity();
        this.on('attr:carSplatOpacity', this.applyCarOpacity, this);
        this.app.on('gamestate:showZones', this.onShowZones, this);
        this.app.on('segment:start', this.startDrivingSound, this);
        this.app.on('segment:complete', this.stopDrivingSound, this);
        this.on('destroy', () => {
            this.app.off('segment:start', this.startDrivingSound, this);
            this.app.off('segment:complete', this.stopDrivingSound, this);
            this.app.off('gamestate:showZones', this.onShowZones, this);
            this._cars.forEach(car => car.entity.destroy());
            shadowMaterial.destroy();
            shadowTexture.destroy();
        });
    }

    startDrivingSound() {
        if (!this.engineSound) return;
        this.app.soundManager.resume();
        for (const car of this._cars) car.entity.sound.play('driving');
    }

    stopDrivingSound() {
        for (const car of this._cars) car.entity.sound?.stop('driving');
    }

    groundHeight(x, y, z) {
        this._groundFrom.set(x, y + Math.max(0.1, this.groundProbeUp), z);
        this._groundTo.set(x, y - Math.max(0.1, this.groundProbeDown), z);
        const hit = this.app.systems.rigidbody.raycastFirst(this._groundFrom, this._groundTo, this._groundOptions);
        return hit && hit.normal.y > 0.5 ? hit.point.y : null;
    }

    placeCarOnGround(car, routePosition, yaw) {
        const entity = car.entity;
        entity.setPosition(routePosition);
        entity.setEulerAngles(0, yaw, 0);
        for (const contact of car.groundContacts) contact.wheel.setLocalPosition(contact.base);
        car.shadow.setLocalPosition(0, 0.02, 0);
        if (!this.groundFollow || !this.groundEntity || !car.groundContacts.length) return;

        if (car.simpleGroundFollow) {
            const height = this.groundHeight(routePosition.x, routePosition.y, routePosition.z);
            if (height !== null) {
                const wheelY = car.groundContacts.reduce((sum, contact) => sum + contact.rest.y, 0) / car.groundContacts.length;
                routePosition.y = height + this.wheelRadius - wheelY + this.groundClearance;
                entity.setPosition(routePosition);
                car.shadow.setLocalPosition(0, height - routePosition.y + 0.02, 0);
            }
            return;
        }

        const angle = yaw * math.DEG_TO_RAD;
        const sin = Math.sin(angle), cos = Math.cos(angle);
        let count = 0, meanX = 0, meanZ = 0, meanY = 0, wheelY = 0;
        for (const contact of car.groundContacts) {
            const { x, z } = contact.rest;
            const wx = routePosition.x + x * cos + z * sin;
            const wz = routePosition.z - x * sin + z * cos;
            contact.height = this.groundHeight(wx, routePosition.y, wz);
            if (contact.height === null) continue;
            count++;
            meanX += x; meanZ += z; meanY += contact.height; wheelY += contact.rest.y;
        }
        // Keep the authored route pose where the floor collider has no coverage.
        if (!count) return;
        meanX /= count; meanZ /= count; meanY /= count; wheelY /= count;
        let xx = 0, zz = 0, xz = 0, xy = 0, zy = 0;
        for (const contact of car.groundContacts) {
            if (contact.height === null) continue;
            const x = contact.rest.x - meanX, z = contact.rest.z - meanZ;
            const y = contact.height - meanY;
            xx += x * x; zz += z * z; xz += x * z; xy += x * y; zy += z * y;
        }
        const determinant = xx * zz - xz * xz;
        const a = determinant > 1e-8 ? (xy * zz - zy * xz) / determinant : 0;
        const b = determinant > 1e-8 ? (zy * xx - xy * xz) / determinant : 0;
        const floorY = meanY - a * meanX - b * meanZ;
        const normal = this._groundNormal.set(-a * cos - b * sin, 1, a * sin - b * cos).normalize();
        const forward = this._groundForward.set(sin, -(normal.x * sin + normal.z * cos) / normal.y, cos).normalize();
        const right = this._groundRight.cross(normal, forward).normalize();
        forward.cross(right, normal).normalize();
        const matrix = this._groundMatrix;
        matrix.setIdentity();
        const m = matrix.data;
        m[0] = right.x; m[1] = right.y; m[2] = right.z;
        m[4] = normal.x; m[5] = normal.y; m[6] = normal.z;
        m[8] = forward.x; m[9] = forward.y; m[10] = forward.z;
        entity.setRotation(this._groundRotation.setFromMat4(matrix));
        routePosition.y = floorY + (this.wheelRadius - wheelY) / normal.y + this.groundClearance;
        entity.setPosition(routePosition);

        // Let each wheel absorb small non-planar differences without moving its spin pivot in X/Z.
        for (const contact of car.groundContacts) {
            if (contact.height === null) continue;
            const center = contact.wheel.getPosition();
            const dx = center.x - routePosition.x, dz = center.z - routePosition.z;
            const x = dx * cos - dz * sin, z = dx * sin + dz * cos;
            const residual = contact.height - (a * contact.rest.x + b * contact.rest.z + floorY);
            const surfaceY = a * x + b * z + floorY + residual;
            const gap = this.wheelRadius + this.groundClearance * normal.y - (center.y - surfaceY) * normal.y;
            const base = contact.base;
            contact.wheel.setLocalPosition(base.x, base.y + gap / contact.parentScale, base.z);
        }
        car.shadow.setLocalPosition(0, (floorY - routePosition.y) * normal.y + 0.02, 0);
    }

    applyCarOpacity() {
        const opacity = Number.isFinite(this.carSplatOpacity) ? Math.max(0, this.carSplatOpacity) : 1;
        for (const car of this._cars) {
            for (const splat of car.entity.findComponents('gsplat')) {
                splat.setParameter('uCarOpacity', opacity);
            }
        }
    }

    resolveCarLods(car) {
        const lods = platform.mobile ? MOBILE_CAR_LODS : DESKTOP_CAR_LODS;
        const loaded = lods.map((_, level) => car.splats.every(splat => splat.levels[level]?.resource));
        car.resolvedLods = lods.map((_, level) => {
            const coarser = loaded.indexOf(true, level);
            return coarser >= 0 ? coarser : loaded.lastIndexOf(true);
        });
        car.lodSplatCounts = car.resolvedLods.map(level => car.splats.reduce((total, splat) =>
            total + ((level < 0 ? splat.original : splat.levels[level]).resource?.numSplats ?? 0), 0));
    }

    setCarLod(car, level, lods) {
        const resolved = car.resolvedLods[level];
        const lod = lods[resolved];
        const gsplat = this.app.scene.gsplat;
        const color = gsplat.debug === GSPLAT_DEBUG_LOD ?
            (gsplat.debugLodColors?.[lod] ?? LOD_DEBUG_COLORS[lod]) : null;
        const lodChanged = resolved !== car.appliedLod;
        car.lod = level;
        if (!lodChanged && color === car.lodDebugColor) return;
        if (lodChanged) {
            car.appliedLod = resolved;
            car.entity.name = lod === undefined ? 'Car' : `Car (LOD ${lod})`;
        }
        car.lodDebugColor = color;
        for (const { component, levels, original } of car.splats) {
            const asset = resolved < 0 ? original : levels[resolved];
            if (lodChanged && asset.resource) {
                component.resource = null;
                component.asset = asset.id;
            }
            // Each standalone SOG defaults to the engine's LOD 0 debug tint.
            if (color) component.setParameter('uColorMultiply', color);
            else if (component.getParameter('uColorMultiply') !== undefined) component.deleteParameter('uColorMultiply');
        }
    }

    updateCarLods() {
        if (!this._lodCamera) return;
        const cameraPosition = this._lodCamera.getPosition();
        const near = Math.max(0, this.carLod1Distance);
        const far = Math.max(near, this.carLod2Distance);
        const margin = Math.min(2, (far - near) * 0.25);
        for (const car of this._cars) {
            const level = this.carLodEnabled ?
                selectCarLod(car.entity.getPosition().distance(cameraPosition), car.lod, near, far, margin) : 0;
            this.setCarLod(car, level, DESKTOP_CAR_LODS);
        }
    }

    postInitialize() {
        this._player = this.app.root.find(e => !!e.script?.playerController)[0] ?? null;
        this._lodCamera = this._player?.script?.playerController?.camera ??
            this.app.root.findComponents('camera').find(camera => camera.enabled && camera.entity.enabled)?.entity;
        for (const car of this._cars) {
            this._sampleRoute(car.distance, position);
            this.placeCarOnGround(car, position, car.yaw);
        }
        if (platform.mobile) {
            let traffic = mobileTrafficByApp.get(this.app);
            if (!traffic) {
                traffic = { lanes: new Set(), focused: null };
                mobileTrafficByApp.set(this.app, traffic);
                // The app's update event runs after both lane scripts have moved their cars.
                traffic.update = this.app.on('update', () => updateMobileCarLods(traffic, this.app.scene.gsplat.splatBudget));
            }
            traffic.lanes.add(this);
            updateMobileCarLods(traffic, this.app.scene.gsplat.splatBudget);
            this.once('destroy', () => {
                traffic.lanes.delete(this);
                if (!traffic.lanes.size) {
                    traffic.update.off();
                    mobileTrafficByApp.delete(this.app);
                }
            });
        } else {
            this.updateCarLods();
        }
        const scripts = this.app.root.findComponents('script');
        this._crosswalks = scripts.map(s => s.crosswalk).filter(Boolean);
        this._carStops = scripts.map(s => s.zone).filter(z => z?.carStop);
        this._noStops = scripts.map(s => s.zone).filter(z => z?.noStop);
    }

    onShowZones(show) {
        this._show = show;
    }

    _roundCorners(points) {
        if (points.length < 3 || this.turnRadius <= 0) {
            return points;
        }
        const rounded = [points[0]];
        for (let i = 1; i < points.length - 1; i++) {
            const a = points[i - 1], b = points[i], c = points[i + 1];
            const before = a.distance(b), after = b.distance(c);
            const radius = Math.min(this.turnRadius, before * 0.3, after * 0.3);
            const entry = new Vec3().lerp(b, a, radius / before);
            const exit = new Vec3().lerp(b, c, radius / after);
            for (let step = 0; step <= 12; step++) {
                const t = step / 12;
                const p = new Vec3().lerp(entry, b, t);
                const q = new Vec3().lerp(b, exit, t);
                rounded.push(new Vec3().lerp(p, q, t));
            }
        }
        rounded.push(points[points.length - 1]);
        return rounded;
    }

    _sampleRoute(distance, out) {
        distance = Math.max(0, Math.min(this._total, distance));
        let lo = 0, hi = this._ends.length - 1;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (this._ends[mid] < distance) lo = mid + 1;
            else hi = mid;
        }
        const start = lo === 0 ? 0 : this._ends[lo - 1];
        return out.lerp(this._points[lo], this._points[lo + 1],
            (distance - start) / (this._ends[lo] - start));
    }

    _prepareStopLines() {
        const intervals = [];
        // Clip route segments against the actual triangles: a thin stop line can fall between samples.
        for (const zone of this._carStops) {
            const tris = zone._tris;
            for (let s = 0; s < this._points.length - 1; s++) {
                const a = this._points[s], b = this._points[s + 1];
                const start = s === 0 ? 0 : this._ends[s - 1];
                const length = this._ends[s] - start;
                for (let t = 0; t < tris.length; t += 6) {
                    const area = (tris[t + 2] - tris[t]) * (tris[t + 5] - tris[t + 1]) -
                        (tris[t + 3] - tris[t + 1]) * (tris[t + 4] - tris[t]);
                    if (Math.abs(area) < 1e-8) continue;
                    const sign = Math.sign(area);
                    let lo = 0, hi = 1;
                    for (let e = 0; e < 3 && lo <= hi; e++) {
                        const i = t + e * 2, j = t + ((e + 1) % 3) * 2;
                        const dx = tris[j] - tris[i], dz = tris[j + 1] - tris[i + 1];
                        const side = sign * (dx * (a.z - tris[i + 1]) - dz * (a.x - tris[i]));
                        const change = sign * (dx * (b.z - a.z) - dz * (b.x - a.x));
                        if (Math.abs(change) < 1e-8) {
                            if (side < 0) hi = -1;
                        } else if (change > 0) lo = Math.max(lo, -side / change);
                        else hi = Math.min(hi, -side / change);
                    }
                    if (lo <= hi) intervals.push({ start: start + lo * length, end: start + hi * length });
                }
            }
        }
        intervals.sort((a, b) => a.start - b.start);
        this._stopLines = [];
        for (const interval of intervals) {
            const previous = this._stopLines.at(-1);
            if (previous && interval.start <= previous.end + 1e-5) previous.end = Math.max(previous.end, interval.end);
            else this._stopLines.push(interval);
        }
        for (const line of this._stopLines) {
            this._sampleRoute(line.start, lookAhead);
            let nearest = Infinity;
            for (const signal of this._crosswalks) {
                const b = signal.entity.script.zone._bounds;
                const distance = Math.hypot((b.minX + b.maxX) / 2 - lookAhead.x, (b.minZ + b.maxZ) / 2 - lookAhead.z);
                if (distance < nearest) { nearest = distance; line.signal = signal; }
            }
        }
    }

    _crossingClearance(car, horizon) {
        if (!this._stopLines) {
            if (this._carStops.some(z => !z._tris) || this._crosswalks.some(c => !c.entity.script.zone._tris)) return 0;
            this._prepareStopLines();
        }
        const front = car.distance + this._halfLength;
        let gap = Infinity;
        for (const line of this._stopLines) {
            if (line.signal?.stopping && front < line.start) {
                const room = Math.max(0, line.start - front - this.crossingDistance);
                if (room <= horizon) gap = Math.min(gap, room);
            }
        }
        return gap;
    }

    _noStopClearance(car, gap, brake) {
        if (!Number.isFinite(gap) || !this._noStops.length) return gap;
        const inside = (d) => {
            this._sampleRoute(car.distance + d, lookAhead);
            return this._noStops.some(z => z.contains(lookAhead.x, lookAhead.z));
        };
        // ponytail: 0.5 m steps, and only the last no-stop zone under the stopped car counts; refine like _crossingClearance if stops look off.
        let d = gap + this._halfLength + this.crossingDistance;
        while (d >= gap - this._halfLength && !inside(d)) d -= 0.5;
        if (d < gap - this._halfLength) return gap;
        while (d > -this._halfLength && inside(d)) d -= 0.5;
        const entry = d + 0.5 - this._halfLength;
        const room = entry - this.crossingDistance;
        if (entry <= 0 || room < car.currentSpeed ** 2 / (4 * brake)) return Infinity;
        return Math.max(0, room);
    }

    _carAhead(car) {
        let ahead = null;
        let gap = Infinity;
        for (const other of this._cars) {
            const d = (other.distance - car.distance + this._total) % this._total;
            if (other !== car && d > 0 && d < gap) {
                ahead = other;
                gap = d;
            }
        }
        return { ahead, gap };
    }

    update(dt) {
        if (!platform.mobile) this.updateCarLods();
        if (dt <= 0) return;
        const player = this._player?.getPosition();
        const reach = this._player?.collision?.radius ?? 0;
        const minGap = this._halfLength * 2 + this.carGap;
        const brake = Math.max(0.1, this.deceleration);
        const anticipation = brake * Math.max(0, this.brakingTime);
        const response = 1 - Math.exp(-dt / Math.max(0.01, this.speedResponse));

        for (const car of this._cars) {
            if (car.yielding && player) {
                const yaw = (car.yaw - this.yawOffset) * math.DEG_TO_RAD;
                const p = car.entity.getPosition();
                const dx = player.x - p.x;
                const dz = player.z - p.z;
                const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
                const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
                const inPath = Math.abs(side) < this._halfWidth + reach + YIELD_MARGIN &&
                    along > -(this._halfLength + reach) &&
                    along < this._halfLength + this.yieldDistance;
                car.clearTime = inPath ? 0 : car.clearTime + dt;
                car.yielding = car.clearTime < this.resumeDelay;
            }

            const { ahead, gap } = this._carAhead(car);
            const freeGap = Math.max(0, gap - minGap);
            const horizon = car.speed * car.speed / (2 * brake) +
                car.speed * (Math.max(0, this.brakingTime) + Math.max(0, this.speedResponse)) + 1;
            const crossingGap = this._noStopClearance(car,
                Math.min(this._crossingClearance(car, horizon), ahead?.stopped ? freeGap : Infinity), brake);
            let targetSpeed = car.speed;
            if (ahead) {
                targetSpeed = Math.min(targetSpeed, Math.sqrt(ahead.currentSpeed ** 2 +
                    anticipation ** 2 + 2 * brake * freeGap) - anticipation);
            }
            if (Number.isFinite(crossingGap)) {
                targetSpeed = Math.min(targetSpeed,
                    Math.sqrt(anticipation ** 2 + 2 * brake * crossingGap) - anticipation);
            }
            const previousSpeed = car.currentSpeed;
            const change = (Math.max(0, targetSpeed) - previousSpeed) * response;
            car.currentSpeed += Math.max(-brake * dt,
                Math.min(Math.max(0.1, this.acceleration) * dt, change));
            if (car.touching || car.yielding) car.currentSpeed = 0;
            if (car.currentSpeed < 0.01 && targetSpeed < 0.01) car.currentSpeed = 0;

            const previous = car.distance;
            const travel = car.touching || car.yielding ? 0 : Math.min(
                (previousSpeed + car.currentSpeed) * 0.5 * dt, freeGap, crossingGap);
            if (travel > 0) {
                car.distance = (car.distance + travel) % this._total;
                car.spin = (car.spin + travel / this.wheelRadius * math.RAD_TO_DEG) % 360;
                car.wheels.forEach(wheel => wheel.setLocalEulerAngles(car.spin, 0, 0));
            }
            car.currentSpeed = Math.min(car.currentSpeed, travel / dt);
            if (!car.stopped && car.currentSpeed <= 0.5 && previousSpeed - car.currentSpeed >= 2 &&
                this._player?.script?.playerController?.enabled) {
                car.entity.sound?.slot('skid')?.play();
            }
            const driving = car.entity.sound?.slot('driving');
            if (driving) {
                const speedRatio = Math.min(1, car.currentSpeed / Math.max(0.1, car.speed));
                driving.pitch = 0.75 + speedRatio * 0.65;
                driving.volume = player && car.entity.getPosition().distance(player) > 35 ? 0 : this.engineVolume * (0.25 + speedRatio * 0.75);
            }
            car.stopped = travel < 0.0001;
            this._sampleRoute(car.distance, position);
            this._sampleRoute(car.distance - 1, lookBehind);
            this._sampleRoute(car.distance + 1, lookAhead);
            heading.sub2(lookAhead, lookBehind);

            const target = Math.atan2(heading.x, heading.z) * math.RAD_TO_DEG + this.yawOffset;
            if (car.yaw === null || car.distance < previous) {
                car.yaw = target;
            } else if (travel > 0) {
                car.yaw += wrapAngle(target - car.yaw) * (1 - Math.exp(-Math.max(0, this.turnRate) * dt));
            }
            this.placeCarOnGround(car, position, car.yaw);

            if (player) {
                const yaw = (car.yaw - this.yawOffset) * math.DEG_TO_RAD;
                const dx = player.x - position.x;
                const dz = player.z - position.z;
                const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
                const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
                const touching = Math.abs(side) < this._halfWidth + reach &&
                    along > -(this._halfLength + reach) &&
                    along < this._halfLength + reach + this.frontDistance &&
                    Math.abs(player.y - position.y) < HIT_HEIGHT;
                if (touching && !car.touching && !car.stopped) {
                    car.yielding = true;
                    car.clearTime = 0;
                    car.entity.sound?.slot('horn')?.play();
                    this.app.fire('car:hit', car.entity);
                }
                car.touching = touching;
            }
        }

        if (this._show) {
            for (let i = 1; i < this._points.length; i++) {
                this.app.drawLine(this._points[i - 1], this._points[i], ROUTE_COLOR, false);
            }
        }
    }
}

export { Traffic };
