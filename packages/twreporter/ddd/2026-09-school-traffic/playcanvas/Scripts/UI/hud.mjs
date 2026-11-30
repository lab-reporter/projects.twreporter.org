import { Color, Script, math } from 'playcanvas';
import { activeHazards } from '../Mission/zone.mjs';
import { scoreTotals } from '../Mission/stats.mjs';

/** @import { Entity } from 'playcanvas' */

const HALF_RANGE = 90;

const bearing = (x, z) => Math.atan2(x, -z) * math.RAD_TO_DEG;
const wrap = a => ((a % 360) + 540) % 360 - 180;
const clock = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const role = n => (n === 2 ? '輪椅' : '步行');
const toMinutes = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
};
const timeOfDay = minutes => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`;
const SEGMENT_NAME = { 1: '步行上學路段', 2: '輪椅下課路段' };
const percent = (seconds, total) => `${total > 0 ? Math.round((seconds / total) * 100) : 0}%`;
const GRADES = [[400, 'S'], [700, 'A'], [1300, 'B'], [1900, 'C'], [2400, 'D'], [2900, 'E']];
const grade = danger => (GRADES.find(([max]) => danger <= max) ?? [0, 'F'])[1];

class Hud extends Script {
    static scriptName = 'hud';

    /**
     * @attribute
     * @type {Entity}
     */
    camera;

    /** @attribute */
    clockStart1 = '07:30';

    /** @attribute */
    clockStart2 = '15:00';

    /** @attribute @type {number} */
    clockScale = 1;

    /** @attribute */
    hazardLabel = '注意安全';

    /** @attribute */
    hazardColor = new Color(1, 0.25, 0.25);

    /** @attribute */
    warningLabel = '路肩・注意來車';

    /** @attribute */
    warningColor = new Color(1, 0.63, 0.19);

    _goal = null;
    _clockStart = 0;
    _distance = -1;
    _hazards = new Set();
    _last = false;
    _hitCount = 0;

    initialize() {
        const catalog = this.entity.script.csvContent;
        const $ = id => document.getElementById(id);
        const el = this._el = {
            hud: $('hud'),
            compass: $('compass'),
            marker: $('compass-goal'),
            segment: $('hud-segment'),
            time: $('hud-time'),
            goalName: $('hud-goal-name'),
            goalDistance: $('hud-goal-distance'),
            hazard: $('hazard'),
            hazardText: document.querySelector('#hazard .hazard-label'),
            summary: $('summary'),
            summaryTitle: $('summary-title'),
            summaryBody: $('summary-body'),
            summaryButton: $('summary-button'),
            summaryGrade: $('summary-grade'),
            summaryStory: $('summary-story'),
            summaryExplore: $('summary-explore'),
            summaryRead: $('summary-read'),
            replayConfirm: $('replay-confirm'),
            replayButton: $('replay-confirm-button'),
            replayExplore: $('replay-explore'),
            replayRead: $('replay-read'),
            stamina: $('stamina'),
            staminaFill: $('stamina-fill'),
            hitFlash: $('hit-flash'),
            hitToast: $('hit-toast'),
            joystick: $('joystick'),
            stick: $('joystick-stick')
        };
        if (!this.camera || !catalog || Object.values(el).some(e => !e)) {
            throw new Error('Hud: assign the camera, and put csvContent and ui before hud.');
        }
        const controls = document.querySelector('#tutorial .tut-controls').cloneNode(true);
        controls.classList.remove('tut-item');
        controls.classList.add('hud-controls');
        controls.insertAdjacentHTML('beforeend', `
            <div class="hud-touch-controls">
                <div><strong>移動</strong><span>在左半邊拖動</span></div>
                <div><strong>觀看</strong><span>在右半邊滑動</span></div>
            </div>
        `);
        el.hud.appendChild(controls);

        const goalGuides = [
            ['compass', el.compass.parentElement, '羅盤圓點指向下一個目標'],
            ['goal', el.goalName.parentElement, '下一個目標的名稱與距離']
        ].map(([kind, target, label]) => {
            const example = document.querySelector(`#tutorial .tut-${kind}`);
            const guide = document.createElement('div');
            guide.className = `hud-goal-guide hud-goal-guide-${kind}`;
            const leader = example.querySelector('.tut-leader').cloneNode(true);
            const note = example.querySelector('.tut-note').cloneNode(true);
            note.textContent = label;
            guide.append(leader, note);
            target.appendChild(guide);
            return guide;
        });
        let goalsStarted = 0;
        let guidesDismissed = false;
        const dismissGuides = () => {
            guidesDismissed = true;
            controls.classList.remove('active');
            el.hud.classList.remove('show-goal-guide');
        };
        for (const panel of [controls, goalGuides[1]]) {
            const close = document.createElement('button');
            close.type = 'button';
            close.className = 'hud-guide-close';
            close.setAttribute('aria-label', '關閉所有操作指引');
            close.textContent = '×';
            close.addEventListener('click', dismissGuides);
            panel.appendChild(close);
        }

        this._ticks = [...el.compass.querySelectorAll('[data-bearing]')];

        el.hitToast.addEventListener('animationend', event => {
            if (event.target === el.hitToast) el.hitToast.classList.add('hidden');
        });
        const resizeHit = () => {
            if (!el.hitToast.classList.contains('hidden')) this.placeHitFeedback();
        };
        window.addEventListener('resize', resizeHit);

        const summaryAction = () => {
            if (this._last) {
                if (!el.replayConfirm.open) el.replayConfirm.showModal();
                return;
            }
            el.summary.classList.add('hidden');
            this.app.graphicsDevice.canvas.requestPointerLock?.();
            this.app.fire('segment:next');
        };
        el.summaryButton.addEventListener('click', summaryAction);

        const replay = () => {
            if (el.replayConfirm.open) location.reload();
        };
        el.replayButton.addEventListener('click', replay);

        const explore = () => {
            if (!this._last || el.summary.classList.contains('hidden')) return;
            el.replayConfirm.close();
            el.summary.classList.add('hidden');
            el.segment.textContent = '自由探索';
            this.app.fire('game:explore');
            this.app.fire('wrapper:lock');
            if (window.matchMedia('(pointer: fine)').matches) {
                this.app.graphicsDevice.canvas.requestPointerLock?.()?.catch(() => {});
            }
        };
        el.summaryExplore.addEventListener('click', explore);

        el.replayExplore.addEventListener('click', explore);

        const read = () => {
            el.replayConfirm.close();
            this.app.fire('wrapper:release');
        };
        el.summaryRead.addEventListener('click', read);
        el.replayRead.addEventListener('click', read);

        const handlers = {
            'game:start': () => {
                this._hitCount = 0;
                [...el.hitToast.querySelectorAll('.hit-exclamation')].slice(1).forEach(piece => piece.remove());
                el.hitToast.classList.add('hidden');
            },
            'segment:start': (n) => {
                if (n === 1) {
                    goalsStarted = 0;
                    guidesDismissed = false;
                }
                el.segment.textContent = `第 ${n} 段・${role(n)}`;
                this._clockStart = toMinutes(n === 2 ? this.clockStart2 : this.clockStart1);
                el.time.textContent = timeOfDay(this._clockStart);
                controls.classList.toggle('active', n === 1);
                el.hud.classList.remove('hidden');
            },
            'goal:start': (goal) => {
                this._goal = goal;
                goalsStarted++;
                el.hud.classList.toggle('show-goal-guide', goalsStarted === 2 && !guidesDismissed);
                this._distance = -1;
                el.goalName.textContent = catalog.infoFor(goal.script.goalZone)?.editorNote ?? '';
            },
            'goal:reached': () => controls.classList.remove('active'),
            'segment:complete': () => {
                this._goal = null;
                el.hud.classList.remove('show-goal-guide');
            },
            'stats:time': (t) => {
                const text = timeOfDay(this._clockStart + (t * this.clockScale) / 60);
                if (el.time.textContent !== text) {
                    el.time.textContent = text;
                }
            },
            'stats:segment': (segment, last, stats) => {
                const dialog = this.entity.script.dialog;
                if (dialog) {
                    const zoneId = last ? 'goal_08' : 'goal_03';
                    const lines = catalog.linesFor({ zoneId }, 'complete');
                    dialog.playEnding(lines, () => this.showSummary(segment, last, stats));
                } else {
                    this.showSummary(segment, last, stats);
                }
            },
            'player:joystick': (bx, by, sx, sy) => {
                el.joystick.classList.toggle('hidden', bx < 0);
                el.joystick.style.transform = `translate(${bx}px, ${by}px)`;
                el.stick.style.transform = `translate(${sx - bx}px, ${sy - by}px)`;
            },
            'player:stamina': (value, exhausted) => {
                el.staminaFill.style.transform = `scaleX(${value})`;
                el.stamina.classList.toggle('full', value >= 1);
                el.stamina.classList.toggle('low', exhausted);
            },
            'stats:hit': () => {
                this._hitCount++;
                if (this._hitCount > 1) {
                    el.hitToast.appendChild(el.hitToast.querySelector('.hit-exclamation').cloneNode(true));
                }
                el.hitToast.classList.remove('hidden', 'active');
                this.placeHitFeedback();
                for (const e of [el.hitFlash, el.hitToast]) {
                    e.classList.remove('hidden', 'active');
                    void e.offsetWidth;
                    e.classList.add('active');
                }
            },
            'zone:enter': (zone) => {
                if (zone.script.zone.hazard || zone.script.zone.warning || zone.script.zone.safe) {
                    this._hazards.add(zone.script.zone);
                    this.showHazard();
                }
            },
            'zone:change': (zone) => {
                if (this._hazards.has(zone.script.zone)) {
                    this.showHazard();
                }
            },
            'zone:leave': (zone) => {
                if (this._hazards.has(zone.script.zone)) {
                    this._hazards.delete(zone.script.zone);
                    this.showHazard();
                }
            }
        };

        for (const name in handlers) {
            this.app.on(name, handlers[name]);
        }
        this.on('destroy', () => {
            controls.remove();
            for (const guide of goalGuides) guide.remove();
            window.removeEventListener('resize', resizeHit);
            el.replayConfirm.close();
            el.summaryButton.removeEventListener('click', summaryAction);
            el.replayButton.removeEventListener('click', replay);
            el.replayExplore.removeEventListener('click', explore);
            el.replayRead.removeEventListener('click', read);
            el.summaryExplore.removeEventListener('click', explore);
            el.summaryRead.removeEventListener('click', read);
            for (const name in handlers) {
                this.app.off(name, handlers[name]);
            }
        });
    }

    placeHitFeedback() {
        const toast = this._el.hitToast;
        const { width, height } = toast.getBoundingClientRect();
        const top = Math.min(96, height * 0.2);
        const bottom = height - Math.min(140, height * 0.22);
        const band = (bottom - top) / 3;
        const xRanges = [[0.15, 0.35], [0.48, 0.62], [0.35, 0.6]];
        const random = (min, max) => min + Math.random() * (max - min);
        [...toast.children].forEach(piece => {
            piece.style.width = '';
            if (piece.classList.contains('hit-exclamation')) {
                const angle = random(-65, 65);
                const radians = angle * Math.PI / 180;
                const cos = Math.abs(Math.cos(radians));
                const sin = Math.abs(Math.sin(radians));
                const w = piece.offsetWidth, h = piece.offsetHeight;
                const rotatedWidth = (w * cos + h * sin) * 1.08;
                const rotatedHeight = (h * cos + w * sin) * 1.08;
                const insetY = Math.min(64, height * 0.1);
                const scale = Math.min(random(0.45, 2.2), (width - 24) / rotatedWidth, (height - insetY * 2) / rotatedHeight);
                piece.style.width = `${w * scale}px`;
                piece.style.left = `${random(12 + rotatedWidth * scale / 2, width - 12 - rotatedWidth * scale / 2)}px`;
                piece.style.top = `${random(insetY + rotatedHeight * scale / 2, height - insetY - rotatedHeight * scale / 2)}px`;
                piece.style.setProperty('--hit-angle', `${angle}deg`);
                return;
            }
            const index = piece.classList.contains('hit-title') ? 1 : 2;
            const angle = random(-6, 6);
            const radians = Math.abs(angle) * Math.PI / 180;
            const w = piece.offsetWidth;
            const h = piece.offsetHeight;
            const halfWidth = (w * Math.cos(radians) + h * Math.sin(radians)) * 0.54;
            const halfHeight = (h * Math.cos(radians) + w * Math.sin(radians)) * 0.54;
            const [minX, maxX] = xRanges[index];
            const x = Math.max(halfWidth + 12, Math.min(width - halfWidth - 12, width * random(minX, maxX)));
            const room = Math.max(0, band / 2 - halfHeight);
            const y = top + index * band + band / 2 + random(-room, room);
            piece.style.left = `${x}px`;
            piece.style.top = `${y}px`;
            piece.style.setProperty('--hit-angle', `${angle}deg`);
        });
    }

    showHazard() {
        const el = this._el;
        const zones = activeHazards(this._hazards);
        const hazard = zones.some(z => z.hazard);
        this.app.fire('hud:hazard-level', hazard ? 'red' : zones.length ? 'orange' : null);
        el.hazard.classList.toggle('hidden', zones.length === 0);
        el.hazard.classList.toggle('warning', !hazard);
        const custom = zones.find(z => (hazard ? z.hazard : z.warning) && z.hudLabel)?.hudLabel;
        el.hazardText.textContent = custom || (hazard ? this.hazardLabel : this.warningLabel);
        el.hazard.style.setProperty('--zone-color', (hazard ? this.hazardColor : this.warningColor).toString(false));
    }

    showSummary(segment, last, stats) {
        const el = this._el;
        this._last = last;
        const shown = last ? stats.segments : [segment];
        const block = (s) => {
            const runs = s.timeline.map((r, i) => ({ kind: r.kind, from: r.t, to: s.timeline[i + 1]?.t ?? s.time }));
            const seconds = kind => runs.filter(r => r.kind === kind).reduce((sum, r) => sum + r.to - r.from, 0);
            const at = t => (s.time > 0 ? (t / s.time) * 100 : 0);
            const stat = kind => `<span><b>${percent(seconds(kind), s.time)}</b></span>`;
            const marks = runs.map(r => `<i class="${r.kind}" style="left:${at(r.from)}%;width:${at(r.to) - at(r.from)}%"></i>`)
                .concat(s.hitTimes.map(t => `<i class="hit" style="left:${at(t)}%"></i>`)).join('');
            return `
            <div class="summary-row">
                <span>${SEGMENT_NAME[s.segment] ?? `第 ${s.segment} 段`}</span>
                <span class="summary-time">${clock(s.time)}</span>
                ${stat('safe')}${stat('road')}${stat('shoulder')}
                <span class="summary-hits${s.hits ? ' hit' : ''}">${s.hits ? `${s.hits}次` : '—'}</span>
            </div>
            <div class="summary-bar">${marks}</div>`;
        };
        const g = grade(scoreTotals(stats).score);
        el.summaryTitle.textContent = last ? '完成兩段路程' : `第 ${segment.segment} 段完成`;
        el.summaryGrade.textContent = g;
        el.summaryGrade.classList.toggle('hidden', !last);
        el.summaryGrade.classList.toggle('bad', 'DEF'.includes(g));
        el.summaryBody.innerHTML = `
            <div class="summary-head"><span>路段</span><span>時間</span><span class="key safe">人行道</span><span class="key road">車道</span><span class="key shoulder">路肩</span><span class="key hit">車撞</span></div>` +
            shown.map(block).join('');
        el.summaryStory.classList.toggle('hidden', last);
        el.summaryExplore.classList.toggle('hidden', !last);
        if (last) {
            el.summaryButton.textContent = '重玩';
        } else {
            el.summaryButton.innerHTML = '<span>體驗<strong>輪椅下課</strong>時段</span>';
        }
        el.summaryButton.classList.toggle('back', last);
        el.summaryRead.classList.toggle('hidden', !last);
        el.summary.classList.add('final-debrief');
        el.summary.classList.remove('hidden');
        document.exitPointerLock?.();
    }

    update() {
        const fwd = this.camera.forward;
        const heading = bearing(fwd.x, fwd.z);
        for (const tick of this._ticks) {
            const rel = wrap(Number(tick.dataset.bearing) - heading);
            tick.style.left = `${50 + (rel / HALF_RANGE) * 50}%`;
            tick.style.visibility = Math.abs(rel) > HALF_RANGE ? 'hidden' : '';
        }

        const el = this._el;
        const p = this.camera.getPosition();
        el.marker.classList.toggle('hidden', !this._goal);
        if (!this._goal) {
            return;
        }

        const g = this._goal.getPosition();
        const dx = g.x - p.x;
        const dz = g.z - p.z;
        const rel = math.clamp(wrap(bearing(dx, dz) - heading), -HALF_RANGE, HALF_RANGE);
        el.marker.style.left = `${50 + (rel / HALF_RANGE) * 50}%`;

        const distance = Math.round(Math.hypot(dx, dz));
        if (distance !== this._distance) {
            this._distance = distance;
            el.goalDistance.textContent = `${distance} m`;
        }
    }
}

export { Hud };
