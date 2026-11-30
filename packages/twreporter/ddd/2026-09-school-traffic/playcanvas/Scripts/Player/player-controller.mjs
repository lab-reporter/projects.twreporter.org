import {
    BODYGROUP_DYNAMIC,
    Entity,
    KEY_A,
    KEY_D,
    KEY_DOWN,
    KEY_E,
    KEY_Q,
    KEY_LEFT,
    KEY_RIGHT,
    KEY_S,
    KEY_SHIFT,
    KEY_W,
    KEY_UP,
    DualGestureSource,
    KeyboardMouseSource,
    Script,
    Vec3,
    math
} from 'playcanvas';

/** @import { Asset } from 'playcanvas' */

const direction = new Vec3();
const forward = new Vec3();

/**
 * Desktop first-person walking for a Player entity with a child camera.
 * The Player needs a static collision layer beneath and around its route.
 * Enabled only while a segment runs; segment 2 switches to the wheelchair.
 * Hold Shift to run at `runMultiplier` speed while stamina lasts; stamina refills while walking,
 * faster while standing, and fires `player:stamina` (0-1, exhausted) when it changes.
 * Once empty, running stays locked until stamina refills to `staminaRecover`.
 * The camera bobs once per step (`bobStepLength` metres) by the actual ground speed, so it stays
 * still against walls and settles back to eye height when stopping. Running lengthens the step by
 * the run boost, so the bob only speeds up half as much as the movement.
 * On `car:hit` the camera shakes by up to `hitShake` degrees, fading over `hitShakeTime` seconds.
 * Touch screens: a virtual joystick on the left half moves (pushed past `touchRunThreshold` it runs)
 * and dragging on the right half looks around at `touchLookSensitivity` degrees per pixel.
 * Fires `player:joystick` (base x, base y, stick x, stick y in CSS pixels; -1 when released) for the HUD.
 */
class PlayerController extends Script {
    static scriptName = 'playerController';

    /**
     * @attribute
     * @title Camera
     * @description The child camera used for looking around.
     * @type {Entity}
     */
    camera;

    /** @attribute @type {number} */
    walkSpeed = 1.24;

    /** @attribute @type {number} */
    walkEyeHeight = 1.28;

    /** @attribute @type {number} */
    wheelchairSpeed = 0.9;

    /** @attribute @type {number} */
    wheelchairEyeHeight = 1.08;

    /** @attribute @type {number} */
    wheelchairRadius = 0.35;

    /** @attribute @type {number} */
    runMultiplier = 2;

    /** @attribute @type {number} */
    runAcceleration = 4;

    /** @attribute @type {number} */
    staminaDrain = 0.2;

    /** @attribute @type {number} */
    staminaRegenWalk = 0.1;

    /** @attribute @type {number} */
    staminaRegenIdle = 0.25;

    /** @attribute @type {number} */
    staminaRecover = 0.3;

    /** @attribute @type {number} */
    bobAmplitude = 0.025;

    /** @attribute @type {number} */
    bobStepLength = 0.6;

    /** @attribute @type {number} */
    wheelchairBobAmplitude = 0.01;

    /** @attribute @type {number} */
    wheelchairBobStepLength = 1;

    /** @attribute @type {number} */
    hitShake = 3;

    /** @attribute @type {number} */
    hitShakeTime = 0.5;

    /** @attribute @type {number} */
    lookSensitivity = 0.08;

    /** Degrees turned per pixel dragged on the right half of a touch screen. @attribute @type {number} */
    touchLookSensitivity = 0.25;

    /** Joystick push (0-1) from which a touch player runs. @attribute @type {number} */
    touchRunThreshold = 0.9;

    /** Chance of getting stuck per DrainHole entry. @attribute @type {number} */
    drainStuckChance = 0.5;

    /** Escape progress gained per Space press (0–1). @attribute @type {number} */
    drainPushGain = 0.14;

    /** Seconds without a push before progress slips back. @attribute @type {number} */
    drainDecayDelay = 0.6;

    /** Escape progress lost per second after the grace period. @attribute @type {number} */
    drainDecayRate = 0.1;

    _input = new KeyboardMouseSource({ pointerLock: true });
    _touch = new DualGestureSource('joystick-touch');
    _pitch = 0;
    _yaw = 0;
    _pushIn = 1;
    speed = 0;
    wheelchair = false;
    /** @attribute @type {Asset} @assetType audio */
    runningBreath;

    /** @attribute @type {Asset} @assetType audio */
    recoveryBreath;

    /** @attribute @type {Asset} @assetType audio */
    wheelchairRolling;

    stamina = 1;
    _exhausted = false;
    _wheelchairBlockers = [];
    _runningBreathFade = 0;
    _boost = 1;
    _walkRadius = 0;
    _eyeY = 0;
    _bobPhase = 0;
    _bobWeight = 0;
    _shakeTime = 0;
    debugPaused = false;
    paused = false;
    debugFlying = false;
    _walkPosition = new Vec3();
    _slopeZones = [];
    _onSlope = false;
    _slopeDown = new Vec3();
    _slopeFrom = new Vec3();
    _slopeTo = new Vec3();

    initialize() {
        if (!this.camera) {
            throw new Error('PlayerController: assign a child camera.');
        }
        if (!this.app.systems.rigidbody) {
            throw new Error('PlayerController: enable Physics before attaching this script.');
        }

        if (!this.entity.collision) {
            this.entity.addComponent('collision', {
                type: 'capsule',
                radius: 0.3,
                height: 1.7
            });
        }
        if (!this.entity.rigidbody) {
            this.entity.addComponent('rigidbody', {
                type: 'dynamic',
                mass: 80,
                angularFactor: new Vec3(0, 0, 0),
                // ponytail: zero friction stops the capsule snagging on collision-mesh
                // triangle edges; speed is driven by linearVelocity, not friction.
                friction: 0,
                restitution: 0
            });
        }

        const look = this.camera.forward;
        this._pitch = Math.max(-85, Math.min(85, Math.asin(look.y) * math.RAD_TO_DEG));
        this._yaw = Math.atan2(-look.x, -look.z) * math.RAD_TO_DEG;
        this._fov = this.camera.camera.fov;

        // The body never rotates again: the capsule is radially symmetric, so its
        // yaw is meaningless to physics and all look input goes to the camera.
        this.entity.rigidbody.teleport(this.entity.getPosition(), Vec3.ZERO);
        this.camera.setLocalEulerAngles(this._pitch, this._yaw, 0);

        this._walkRadius = this.entity.collision.radius;
        this.setWheelchair(false);

        if (this.runningBreath || this.recoveryBreath || this.wheelchairRolling) {
            this.entity.addComponent('sound', { positional: false });
            if (this.runningBreath) {
                this.entity.sound.addSlot('running-breath', { asset: this.runningBreath.id, loop: true, volume: 0 });
            }
            if (this.recoveryBreath) {
                this.entity.sound.addSlot('recovery-breath', { asset: this.recoveryBreath.id, loop: true, volume: 0.65 });
            }
            if (this.wheelchairRolling) {
                this.entity.sound.addSlot('wheelchair-rolling', { asset: this.wheelchairRolling.id, loop: true, volume: 0.3 });
            }
            this.on('disable', () => this.updateMovementAudio(null, 0));
            this.on('destroy', () => this.updateMovementAudio(null, 0));
        }

        this._drainTrap = new DrainTrap(this);
        this._slopeHint = document.createElement('div');
        this._slopeHint.id = 'slope-hint';
        this._slopeHint.className = 'wheelchair-hint';
        this._slopeHint.hidden = true;
        this._slopeHint.setAttribute('role', 'status');
        const slopeKey = window.matchMedia?.('(pointer: coarse)').matches ? '搖桿推到底' : '按住 Shift';
        this._slopeHint.innerHTML = `<div class="drain-heading"><span class="drain-title">騎樓坡度過陡需用力輪椅才上得去！</span><kbd>${slopeKey}</kbd></div>`;
        document.body.appendChild(this._slopeHint);
        this.on('destroy', () => this._slopeHint.remove());
        this._input.attach(this.app.graphicsDevice.canvas);
        this._touch.attach(this.app.graphicsDevice.canvas);
        const preventArrowScroll = event => {
            if (!this.enabled || this.paused || this.debugPaused || event.ctrlKey || event.altKey || event.metaKey) return;
            if (event.target?.closest?.('input,textarea,select,button,[contenteditable="true"]')) return;
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
        };
        window.addEventListener('keydown', preventArrowScroll);
        this.on('destroy', () => window.removeEventListener('keydown', preventArrowScroll));
        this._touch.on('joystick:position:left', ([bx, by, sx, sy]) => this.app.fire('player:joystick', bx, by, sx, sy));
        this.on('destroy', this._input.destroy, this._input);
        this.on('destroy', this._touch.destroy, this._touch);

        this.enabled = false;
        this.app.on('segment:start', this.onSegmentStart, this);
        this.app.on('segment:complete', this.onSegmentComplete, this);
        this.app.on('game:explore', this.onExplore, this);
        this.app.on('car:hit', this.onHit, this);
        this.app.on('game:pause', this.onPause, this);
        this.on('destroy', () => {
            this.app.off('segment:start', this.onSegmentStart, this);
            this.app.off('segment:complete', this.onSegmentComplete, this);
            this.app.off('game:explore', this.onExplore, this);
            this.app.off('car:hit', this.onHit, this);
            this.app.off('game:pause', this.onPause, this);
        });
    }

    postInitialize() {
        this._drainTrap.bindCollisions();
        this._slopeZones = this.app.root.findComponents('script')
            .map(component => component.zone)
            .filter(zone => /^slope(?:_|$)/i.test(zone?.zoneId ?? ''));

        for (const { zone } of this.app.root.findComponents('script')) {
            if (!zone?.enabled || zone.zoneId !== 'wheelchairblock') continue;
            const trigger = zone.entity.collision;
            if (trigger?.type !== 'box') continue;
            // Keep the original trigger available for CSV content and zone events.
            const blocker = new Entity('Wheelchair collision');
            blocker.enabled = this.wheelchair;
            zone.entity.addChild(blocker);
            blocker.addComponent('collision', {
                type: 'box',
                halfExtents: trigger.halfExtents.clone(),
                linearOffset: trigger.linearOffset.clone(),
                angularOffset: trigger.angularOffset.clone()
            });
            blocker.addComponent('rigidbody', { type: 'static', mask: BODYGROUP_DYNAMIC });
            this._wheelchairBlockers.push(blocker);
        }
        this.on('destroy', () => {
            for (const blocker of this._wheelchairBlockers) blocker.destroy();
        });
    }

    onHit() {
        this._shakeTime = this.hitShakeTime;
    }

    onPause(paused) {
        this.paused = paused;
        this._input.read();
        if (paused) {
            this.updateMovementAudio(null, 0);
            this.entity.rigidbody.linearVelocity = Vec3.ZERO;
        }
    }

    onSegmentStart(n) {
        this.setWheelchair(n === 2);
        this.stamina = 1;
        this._exhausted = false;
        this._boost = 1;
        this.app.fire('player:stamina', 1, false);
        if (n === 1) this._pushIn = 0;
        this._input.read();
        this._touch.read();
        this.enabled = true;
        if (this._drainTrap.inside.size) this._drainTrap.tryStuck();
    }

    onExplore() {
        this._input.read();
        this._touch.read();
        this.enabled = true;
    }

    updateMovementAudio(mode, dt, rolling = false) {
        const sound = this.entity.sound;
        if (!sound) return;
        const fadeOut = (slot, maxVolume) => {
            if (!slot?.isPlaying) return;
            slot.volume = dt > 0 ? Math.max(0, slot.volume - maxVolume * dt / 0.5) : 0;
            if (slot.volume === 0) slot.stop();
        };
        const running = sound.slot('running-breath');
        const recovery = sound.slot('recovery-breath');
        const wheelchair = sound.slot('wheelchair-rolling');
        if (rolling && wheelchair) {
            wheelchair.volume = 0.3;
            if (!wheelchair.isPlaying) wheelchair.play();
        } else {
            fadeOut(wheelchair, 0.3);
        }

        const breathVolume = math.lerp(0.12, 0.65, 1 - this.stamina);
        if (mode === 'running-breath' && running) {
            if (!running.isPlaying) {
                this._runningBreathFade = 0;
                running.volume = 0;
                running.play();
            }
            this._runningBreathFade = Math.min(1, this._runningBreathFade + Math.max(0, dt));
            running.volume = breathVolume * this._runningBreathFade;
        } else {
            fadeOut(running, 0.65);
        }

        if (mode === 'recovery-breath' && recovery) {
            recovery.volume = breathVolume;
            if (!recovery.isPlaying) recovery.play();
        } else {
            fadeOut(recovery, 0.65);
        }
    }

    onSegmentComplete() {
        this._slopeHint.hidden = true;
        this.enabled = false;
        this.entity.rigidbody.linearVelocity = Vec3.ZERO;
    }

    update(dt) {
        if (this._pushIn < 1) {
            this._pushIn = Math.min(1, this._pushIn + dt / 1.2);
            this.camera.camera.fov = this._fov + 6 * (1 - this._pushIn) ** 3;
        }
        const { mouse } = this._input.read();
        const { leftInput, rightInput } = this._touch.read();
        this._slopeHint.hidden = !this.wheelchair || this.paused || this.debugPaused || this.debugFlying ||
            this._drainTrap.stuck || !this._slopeZones.some(zone => zone.enabled && zone.entity.enabled && zone._inside);

        if (this.paused || this.debugPaused) {
            this.updateMovementAudio(null, 0);
            if (!this.debugFlying) this.entity.rigidbody.linearVelocity = Vec3.ZERO;
            return;
        }

        this._yaw = (this._yaw - mouse[0] * this.lookSensitivity - rightInput[0] * this.touchLookSensitivity) % 360;
        this._pitch = Math.max(-85, Math.min(85,
            this._pitch - mouse[1] * this.lookSensitivity - rightInput[1] * this.touchLookSensitivity));
        this._shakeTime = Math.max(0, this._shakeTime - dt);
        const shake = this.hitShakeTime > 0 ? this.hitShake * this._shakeTime / this.hitShakeTime : 0;
        const jitter = () => (Math.random() * 2 - 1) * shake;
        this.camera.setLocalEulerAngles(this._pitch + jitter(), this._yaw + jitter(), jitter());

        if (!this.debugFlying && this._drainTrap.update(dt)) {
            this.updateMovementAudio(null, dt);
            this._bob(0, dt);
            this._drainTrap.applyMotion();
            return;
        }

        const inputX = (this.app.keyboard.isPressed(KEY_D) || this.app.keyboard.isPressed(KEY_RIGHT)) -
            (this.app.keyboard.isPressed(KEY_A) || this.app.keyboard.isPressed(KEY_LEFT)) + leftInput[0];
        const inputZ = (this.app.keyboard.isPressed(KEY_S) || this.app.keyboard.isPressed(KEY_DOWN)) -
            (this.app.keyboard.isPressed(KEY_W) || this.app.keyboard.isPressed(KEY_UP)) + leftInput[1];
        const joystickRun = Math.hypot(leftInput[0], leftInput[1]) >= this.touchRunThreshold;

        // ponytail: safe to normalize because pitch is clamped to +-85, so the
        // flattened forward vector is never shorter than cos(85) = 0.087.
        forward.copy(this.camera.forward);
        if (!this.debugFlying) forward.y = 0;
        forward.normalize();

        direction.set(0, 0, 0)
            .addScaled(forward, -inputZ)
            .addScaled(this.camera.right, inputX);
        if (this.debugFlying) {
            direction.y += this.app.keyboard.isPressed(KEY_E) - this.app.keyboard.isPressed(KEY_Q);
        }
        if (direction.lengthSq() > 1) {
            direction.normalize();
        }

        const moving = direction.lengthSq() > 0;
        const running = moving && !this._exhausted && (this.app.keyboard.isPressed(KEY_SHIFT) || joystickRun);
        const before = this.stamina;
        if (running) {
            this.stamina = Math.max(0, this.stamina - this.staminaDrain * dt);
            this._exhausted = this.stamina === 0;
        } else {
            this.stamina = Math.min(1, this.stamina + (moving ? this.staminaRegenWalk : this.staminaRegenIdle) * dt);
            this._exhausted = this._exhausted && this.stamina < this.staminaRecover;
        }
        if (this.stamina !== before) {
            this.app.fire('player:stamina', this.stamina, this._exhausted);
        }
        let breathing = null;
        if (!this.debugFlying) {
            if (this.stamina > before && this.stamina < 1) breathing = 'recovery-breath';
            else if (running && !this.wheelchair) breathing = 'running-breath';
        }
        const velocity = this.entity.rigidbody.linearVelocity;
        const groundSpeed = Math.hypot(velocity.x, velocity.z);
        this.updateMovementAudio(breathing, dt, this.wheelchair && !this.debugFlying && moving && groundSpeed > 0.1);

        this._boost += ((running ? this.runMultiplier : 1) - this._boost) * Math.min(1, this.runAcceleration * dt);
        const speed = this.speed * this._boost;

        if (this.debugFlying) {
            this.entity.setPosition(this.entity.getPosition().clone().addScaled(direction, speed * dt));
            return;
        }

        velocity.x = direction.x * speed;
        velocity.z = direction.z * speed;
        this._applySlope(velocity, !this._exhausted && (this.app.keyboard.isPressed(KEY_SHIFT) || joystickRun));
        this.entity.rigidbody.linearVelocity = velocity;

        this._bob(groundSpeed, dt);
        this._drainTrap.applyMotion();
    }

    _applySlope(velocity, pushing) {
        if (!this.wheelchair || !this._slopeZones.some(zone => zone.enabled && zone.entity.enabled && zone._inside)) {
            this._onSlope = false;
            return;
        }
        if (!this._onSlope) {
            // Flat/missing ground mesh: retain the entry heading as the uphill direction.
            this._slopeDown.copy(this.camera.forward);
            this._slopeDown.y = 0;
            this._slopeDown.normalize().mulScalar(-1);
            this._onSlope = true;
        }
        const p = this.entity.getPosition();
        this._slopeFrom.copy(p).y += 0.2;
        this._slopeTo.copy(p).y -= this.entity.collision.height / 2 + 0.6;
        const hit = this.app.systems.rigidbody.raycastFirst(this._slopeFrom, this._slopeTo, {
            filterCallback: entity => entity.rigidbody?.type === 'static'
        });
        if (hit && Math.hypot(hit.normal.x, hit.normal.z) > 0.02 && hit.normal.y > 0.5) {
            this._slopeDown.set(hit.normal.x, 0, hit.normal.z).normalize();
        }
        if (!pushing) {
            const uphill = Math.min(0, velocity.x * this._slopeDown.x + velocity.z * this._slopeDown.z);
            velocity.x -= this._slopeDown.x * uphill;
            velocity.z -= this._slopeDown.z * uphill;
        }
    }

    _bob(groundSpeed, dt) {
        const amplitude = this.wheelchair ? this.wheelchairBobAmplitude : this.bobAmplitude;
        const stepLength = (this.wheelchair ? this.wheelchairBobStepLength : this.bobStepLength) * this._boost;
        this._bobPhase = (this._bobPhase + (groundSpeed / stepLength) * Math.PI * 2 * dt) % (Math.PI * 2);
        this._bobWeight += (groundSpeed / this.speed - this._bobWeight) * Math.min(1, 6 * dt);
        this.camera.setLocalPosition(0, this._eyeY + Math.sin(this._bobPhase) * amplitude * this._bobWeight, 0);
    }

    setWheelchair(enabled) {
        this._drainTrap?.clear();
        this._onSlope = false;
        this.wheelchair = enabled;
        for (const blocker of this._wheelchairBlockers) blocker.enabled = enabled;
        this.speed = enabled ? this.wheelchairSpeed : this.walkSpeed;
        const collision = this.entity.collision;
        collision.radius = enabled ? this.wheelchairRadius : this._walkRadius;
        const eye = enabled ? this.wheelchairEyeHeight : this.walkEyeHeight;
        this._eyeY = eye - collision.height / 2;
        this.camera.setLocalPosition(0, this._eyeY, 0);
    }

    setDebugFlying(enabled) {
        if (enabled === this.debugFlying) return;
        const body = this.entity.rigidbody;
        if (enabled) {
            this._walkPosition.copy(this.entity.getPosition());
            this._walkPitch = this._pitch;
            this._walkYaw = this._yaw;
            this._bodyEnabled = body.enabled;
            this._collisionEnabled = this.entity.collision.enabled;
            body.linearVelocity = Vec3.ZERO;
            body.angularVelocity = Vec3.ZERO;
            body.enabled = false;
            this.entity.collision.enabled = false;
        } else {
            this.entity.setPosition(this._walkPosition);
            this.entity.collision.enabled = this._collisionEnabled;
            body.enabled = this._bodyEnabled;
            body.teleport(this._walkPosition, Vec3.ZERO);
            body.linearVelocity = Vec3.ZERO;
            body.angularVelocity = Vec3.ZERO;
            this._pitch = this._walkPitch;
            this._yaw = this._walkYaw;
            this.camera.setLocalEulerAngles(this._pitch, this._yaw, 0);
        }
        this.debugFlying = enabled;
    }

    respawn(position) {
        this._drainTrap.reset();
        this.setDebugFlying(false);
        this.entity.rigidbody.teleport(position, Vec3.ZERO);
        this.entity.rigidbody.linearVelocity = Vec3.ZERO;
        this.entity.rigidbody.angularVelocity = Vec3.ZERO;
    }
}

export { PlayerController };

/** Actual DrainHole contacts only; informational zone offsets never trigger the trap. */
class DrainTrap {
    constructor(player) {
        this.player = player;
        this.inside = new Set();
        this.stuck = false;
        this.progress = 0;
        this.idle = 0;
        this.strokeAge = 1;
        this.successAge = 1;
        this.pulseTime = 0;
        this.removers = [];
        this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        this.panel = document.createElement('div');
        this.panel.id = 'drain-escape';
        this.panel.className = 'wheelchair-hint';
        this.panel.hidden = true;
        const key = window.matchMedia?.('(pointer: coarse)').matches ? '連續點擊' : 'SPACE';
        this.panel.innerHTML = `<div class="drain-heading"><span class="drain-title">水溝蓋孔距太大, 讓輪子陷入卡住了！</span><kbd>${key}</kbd></div>
            <div class="drain-meter" role="progressbar" aria-label="輪椅脫困進度" aria-valuemin="0" aria-valuemax="100"><div class="drain-fill"></div></div>`;
        this.title = this.panel.querySelector('.drain-title');
        this.meter = this.panel.querySelector('.drain-meter');
        this.fill = this.panel.querySelector('.drain-fill');
        this.key = this.panel.querySelector('kbd');
        this.panel.addEventListener('pointerdown', (event) => {
            if (!this.canPush()) return;
            event.preventDefault();
            this.push();
        });
        document.body.appendChild(this.panel);
        const listen = (target, event, handler) => {
            target.on(event, handler);
            this.removers.push(() => target.off(event, handler));
        };
        this.effectsEnabled = true;
        listen(player.app, 'audio:effects', enabled => {
            this.effectsEnabled = enabled;
            if (this.effectsOutput) this.effectsOutput.gain.value = enabled ? 1 : 0;
        });
        listen(player.app, 'segment:complete', () => this.clear());
        listen(player, 'destroy', () => this.destroy());
        // Event edges retain quick taps even if down and up land within the same rendered frame.
        this.onKeyDown = event => {
            if (event.code !== 'Space' || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
            if (!this.canPush() || !document.hasFocus()) return;
            if (event.target?.closest?.('input,textarea,select,button,[contenteditable="true"]')) return;
            event.preventDefault();
            this.push();
        };
        window.addEventListener('keydown', this.onKeyDown);
    }

    canPush() {
        const p = this.player;
        return this.stuck && p.enabled && !p.paused && !p.debugPaused && !p.debugFlying;
    }

    isDrain(entity) {
        return entity.tags?.has('drain-hole') || /drain[\s_-]*hole/i.test(entity.name);
    }

    bindCollisions() {
        for (const collision of this.player.app.root.findComponents('collision')) {
            if (!this.isDrain(collision.entity)) continue;
            const enter = other => { if (other === this.player.entity) this.enter(collision.entity); };
            const leave = other => { if (other === this.player.entity) this.inside.delete(collision.entity); };
            const contact = result => enter(result.other);
            collision.on('collisionstart', contact);
            collision.on('collisionend', leave);
            collision.on('triggerenter', enter);
            collision.on('triggerleave', leave);
            this.removers.push(() => {
                collision.off('collisionstart', contact);
                collision.off('collisionend', leave);
                collision.off('triggerenter', enter);
                collision.off('triggerleave', leave);
            });
        }
    }

    enter(entity) {
        if (!this.isDrain(entity) || this.inside.has(entity)) return;
        this.inside.add(entity);
        this.tryStuck();
    }

    tryStuck() {
        const p = this.player;
        if (!p.enabled || !p.wheelchair || p.debugFlying || p.debugPaused || this.stuck) return;
        if (Math.random() >= p.drainStuckChance) return;
        this.clear();
        this.stuck = true;
        this.lockMovement();
        this.show();
    }

    lockMovement() {
        const body = this.player.entity.rigidbody;
        const velocity = body.linearVelocity;
        velocity.x = velocity.z = 0;
        body.linearVelocity = velocity;
    }

    push() {
        if (!this.stuck) return;
        this.progress = Math.min(1, this.progress + this.player.drainPushGain);
        this.idle = 0;
        this.strokeAge = 0;
        this.sound(false);
        if (this.progress >= 1) {
            this.stuck = false;
            this.successAge = 0;
            this.sound(true);
        }
        this.show();
    }

    show() {
        const success = !this.stuck && this.successAge < 0.9;
        const urgent = this.stuck && this.progress >= 0.75;
        this.panel.hidden = !this.stuck && !success;
        this.panel.classList.toggle('urgent', urgent);
        this.panel.classList.toggle('success', success);
        this.title.textContent = success ? '脫困了！' : urgent ? '快脫困了！繼續出力' : '水溝蓋孔距太大, 讓輪子陷入卡住了！';
        const percent = Math.round(this.progress * 100);
        this.meter.setAttribute('aria-valuenow', String(percent));
        this.fill.style.width = `${percent}%`;
    }

    update(dt) {
        this.strokeAge += dt;
        this.successAge += dt;
        if (!this.stuck) {
            if (this.successAge >= 0.9) this.panel.hidden = true;
            return false;
        }
        // Do not lose progress when a tab is hidden or the game has lost focus.
        if (document.hasFocus() && !document.hidden) {
            const before = this.idle;
            this.idle += dt;
            const decaySeconds = Math.max(0, this.idle - this.player.drainDecayDelay) -
                Math.max(0, before - this.player.drainDecayDelay);
            this.progress = Math.max(0, this.progress - decaySeconds * this.player.drainDecayRate);
            this.pulseTime += dt;
            if (this.progress >= 0.75 && this.pulseTime >= 0.65) {
                this.pulseTime = 0;
                this.sound(false, true);
            }
        }
        this.lockMovement();
        this.show();
        const impulse = Math.exp(-this.strokeAge * 14);
        this.key.style.transform = `translateY(${2 * impulse}px)`;
        this.meter.style.transform = this.reducedMotion ? '' : `scaleY(${1 + 0.18 * impulse})`;
        return true;
    }

    applyMotion() {
        if (this.reducedMotion) return;
        const camera = this.player.camera;
        const base = camera.getLocalPosition();
        if (this.stuck && this.strokeAge < 0.55) {
            const rock = Math.sin(this.strokeAge * 24) * Math.exp(-this.strokeAge * 9);
            camera.setLocalPosition(base.x, base.y + rock * 0.012, base.z + rock * 0.025);
        } else if (!this.stuck && this.successAge < 0.55) {
            // A brief lift and settle; never displaces the physics capsule into traffic.
            const lift = Math.sin(this.successAge / 0.55 * Math.PI) * 0.065;
            camera.setLocalPosition(base.x, base.y + lift, base.z);
        }
    }

    sound(success, pulse = false) {
        if (!this.effectsEnabled) return;
        try {
            const Audio = window.AudioContext || window.webkitAudioContext;
            if (!Audio) return;
            // Unlock on a real key press; never interrupt or duck the existing traffic audio.
            if (!this.audio && pulse) return;
            this.audio ??= new Audio();
            if (this.audio.state === 'suspended') this.audio.resume().catch(() => {});
            const context = this.audio;
            if (!this.effectsOutput) {
                this.effectsOutput = context.createGain();
                this.effectsOutput.connect(context.destination);
            }
            const now = context.currentTime;
            const duration = success ? 0.32 : pulse ? 0.05 : 0.09;
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            oscillator.type = success ? 'triangle' : 'square';
            oscillator.frequency.setValueAtTime(success ? 260 : pulse ? 110 : 160, now);
            oscillator.frequency.exponentialRampToValueAtTime(success ? 680 : 55, now + duration);
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(pulse ? 0.008 : 0.025, now + 0.006);
            gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
            oscillator.connect(gain);
            gain.connect(this.effectsOutput);
            oscillator.start(now);
            oscillator.stop(now + duration + 0.01);
            oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        } catch (_) { /* A blocked audio device must never block escape. */ }
    }

    clear() {
        this.stuck = false;
        this.progress = 0;
        this.idle = 0;
        this.strokeAge = 1;
        this.successAge = 1;
        this.pulseTime = 0;
        this.panel.hidden = true;
        this.key.style.transform = '';
        this.meter.style.transform = '';
    }

    reset() {
        this.clear();
        this.inside.clear();
    }

    destroy() {
        this.removers.forEach(remove => remove());
        window.removeEventListener('keydown', this.onKeyDown);
        this.audio?.close().catch(() => {});
        this.panel.remove();
    }
}
