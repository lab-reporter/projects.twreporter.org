import { Script, Vec3 } from 'playcanvas';
import { scoreTotals } from '../Mission/stats.mjs';

const CODE = 'twreporter';

export class CheatMenu extends Script {
    static scriptName = 'cheatMenu';

    initialize() {
        this._player = this.entity.script.playerController;
        if (!this._player) throw new Error('CheatMenu: attach after playerController on Player.');
        this._code = '';
        this._host = document.createElement('div');
        this._host.id = 'cheat-menu';
        const root = this._host.attachShadow({ mode: 'open' });
        root.innerHTML = `
            <style>
                :host { position:fixed; right:max(12px, env(safe-area-inset-right)); bottom:max(12px, env(safe-area-inset-bottom));
                    z-index:10000; display:none; pointer-events:auto;
                    font:14px/1.5 'Noto Sans TC',system-ui,sans-serif; color:var(--text, #1f2420); }
                :host([open]) { display:block; }
                section { box-sizing:border-box; width:min(360px,calc(100vw - 32px)); padding:16px;
                    max-height:calc(100dvh - 32px); overflow:auto;
                    border-radius:12px; border:1px solid var(--panel-border, #e2ddcf);
                    box-shadow:var(--card-shadow);
                    background:linear-gradient(rgba(226,221,207,0.4) 1px, transparent 1px) 0 0 / 25px 25px,
                        linear-gradient(90deg, rgba(226,221,207,0.4) 1px, transparent 1px) 0 0 / 25px 25px,
                        var(--panel, #f4f1e7); }
                .eyebrow { font-size:12px; letter-spacing:0.08em; color:var(--muted, #6c7066); }
                h2 { margin:2px 0 10px; font-size:24px; font-weight:500; letter-spacing:0.02em; }
                .row { display:flex; align-items:center; justify-content:space-between; gap:16px;
                    padding:10px 0; border-top:1px solid var(--panel-border, #e2ddcf); cursor:pointer; }
                .row small { display:block; font-size:12px; color:var(--muted, #6c7066); }
                .score { margin-top:12px; padding-top:10px; border-top:1px solid var(--panel-border, #e2ddcf); }
                .score pre { margin:4px 0; font:12px/1.6 'DM Mono',monospace; }
                .score small { font-size:12px; color:var(--muted, #6c7066); }
                .speed { padding-bottom:4px; }
                input[type=number], select { padding:4px 8px; font:inherit; color:inherit; background:var(--track, #e6e1d2);
                    border:1px solid var(--line, rgba(31,36,32,0.2)); border-radius:6px; }
                input[type=number] { width:64px; text-align:right; font-family:'DM Mono',monospace; }
                select { max-width:160px; }
                input[type=range] { display:block; width:100%; margin:0 0 6px; accent-color:var(--accent, #3f5a33); cursor:pointer; }
                input:focus-visible, select:focus-visible, button:focus-visible { outline:2px solid var(--accent, #3f5a33); outline-offset:2px; }
                input[type=checkbox] { appearance:none; position:relative; flex:none; width:40px; height:22px; margin:0;
                    border-radius:11px; background:var(--track, #e6e1d2); border:1px solid var(--panel-border, #e2ddcf);
                    cursor:pointer; transition:background 0.15s; }
                input[type=checkbox]::after { content:''; position:absolute; top:2px; left:2px; width:16px; height:16px;
                    border-radius:50%; background:var(--panel, #f4f1e7); box-shadow:0 1px 2px rgba(31,36,32,0.3);
                    transition:transform 0.15s; }
                input[type=checkbox]:checked { background:var(--accent, #3f5a33); }
                input[type=checkbox]:checked::after { transform:translateX(18px); }
                p { margin:12px 0 0; font-size:12px; line-height:1.8; color:var(--muted, #6c7066); }
                kbd { padding:1px 6px; font:500 11px 'Noto Sans TC',sans-serif; color:var(--text, #1f2420);
                    background:var(--track, #e6e1d2); border:1px solid var(--line, rgba(31,36,32,0.2));
                    border-bottom-width:2px; border-radius:4px; }
                footer { display:flex; gap:10px; margin-top:16px; }
                button { flex:1; display:inline-flex; align-items:center; justify-content:center; gap:12px; padding:8px 14px;
                    font:500 14px 'Noto Sans TC',sans-serif; letter-spacing:0.02em; color:var(--text, #1f2420); cursor:pointer;
                    background:var(--panel, #f4f1e7); border:1px solid var(--panel-border, #e2ddcf); border-radius:12px;
                    box-shadow:var(--card-shadow); }
                button:hover { background:var(--highlight); }
                #restore, #play { flex:2; white-space:nowrap; }
                footer button { padding-inline:6px; }
            </style>
            <section role="dialog" aria-labelledby="title">
                <div class="eyebrow">DEBUG</div>
                <h2 id="title">Cheat Menu</h2>
                <div class="score">
                    <div class="eyebrow">SCORE · LOWER IS BETTER</div>
                    <pre id="score"></pre>
                    <small>Totals across both segments</small>
                </div>
                <label class="row speed"><span>移動速度<small>m/s</small></span><input id="speed" type="number" min="0.1" max="50" step="0.1"></label>
                <input id="speedRange" type="range" min="0.1" max="10" step="0.1" aria-label="移動速度">
                <label class="row"><span>飛行模式<small>穿越碰撞・E 上升／Q 下降</small></span><input id="fly" type="checkbox"></label>
                <label class="row"><span>輪椅<small>速度、視線高度、寬度</small></span><input id="wheelchair" type="checkbox"></label>
                <label class="row"><span>傳送到目標<small>依任務順序</small></span><select id="goal"></select></label>
                <p>關閉飛行會回到啟用前的位置・<kbd>Enter</kbd> 套用速度・<kbd>Esc</kbd> 釋放滑鼠<br>輸入 twreporter + <kbd>Enter</kbd> 再次開啟</p>
                <footer><button id="restore">恢復預設速度</button><button id="apply">OK</button><button id="play">繼續試玩</button><button id="close">關閉</button></footer>
            </section>`;
        document.body.appendChild(this._host);
        this._speed = root.querySelector('#speed');
        this._speedRange = root.querySelector('#speedRange');
        this._fly = root.querySelector('#fly');
        this._wheelchair = root.querySelector('#wheelchair');
        this._goal = root.querySelector('#goal');
        this._score = root.querySelector('#score');
        this._goals = [];
        this._speed.addEventListener('change', () => this._applySpeed());
        root.querySelector('#apply').addEventListener('click', () => this._applySpeed());
        this._speedRange.addEventListener('input', () => {
            this._player.speed = this._speedRange.valueAsNumber;
            this.showSpeed();
        });
        this._fly.addEventListener('change', () => this._player.setDebugFlying(this._fly.checked));
        this._wheelchair.addEventListener('change', () => {
            this._player.setWheelchair(this._wheelchair.checked);
            this.showSpeed();
        });
        this._goal.addEventListener('change', () => {
            const goal = this._goals[this._goal.selectedIndex - 1];
            this._goal.selectedIndex = 0;
            if (!goal) return;
            const p = goal.getPosition();
            const bottom = p.y - goal.collision.halfExtents.y;
            this._player.respawn(new Vec3(p.x, bottom + this._player.entity.collision.height / 2 + 0.05, p.z));
            this._fly.checked = false;
        });
        root.querySelector('#restore').addEventListener('click', () => {
            this._player.setWheelchair(this._player.wheelchair);
            this.showSpeed();
        });
        root.addEventListener('keydown', event => event.stopPropagation());
        root.querySelector('#play').addEventListener('click', () => {
            root.activeElement?.blur();
            const canvas = this.app.graphicsDevice.canvas;
            canvas.focus();
            if (!window.matchMedia('(pointer: coarse)').matches) {
                canvas.requestPointerLock?.()?.catch(() => {});
            }
        });
        root.querySelector('#close').addEventListener('click', () => this._close());
        this._keydown = event => this._onKey(event);
        window.addEventListener('keydown', this._keydown, true);
        this.on('disable', () => {
            this._close();
            this._player.setDebugFlying(false);
        });
        this.on('destroy', this._cleanup, this);
    }

    _onKey(event) {
        if (this.app.timeScale === 0) return;
        if (!this.enabled || !this.entity.enabled) return;
        if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
        if (this._host.hasAttribute('open')) {
            if (event.key === 'Enter' && this._host.shadowRoot.activeElement === this._speed) {
                event.preventDefault();
                event.stopImmediatePropagation();
                this._applySpeed();
            }
            return;
        }
        if (event.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
        if (event.repeat) return;
        const key = event.key.toLowerCase();
        if (key === 'enter') {
            const unlock = this._code === CODE;
            this._clearCode();
            if (unlock) {
                event.preventDefault();
                event.stopImmediatePropagation();
                this._open();
            }
            return;
        }
        if (key === 'escape') { this._clearCode(); return; }
        if (key.length !== 1 && key !== 'backspace') return;
        const next = key === 'backspace' ? this._code.slice(0, -1) : this._code + key;
        this._code = CODE.startsWith(next) ? next : (key === CODE[0] ? key : '');
        clearTimeout(this._timer);
        this._player.debugPaused = !!this._code;
        if (this._code) {
            event.preventDefault();
            event.stopImmediatePropagation();
            this._timer = setTimeout(() => this._clearCode(), 3000);
        }
    }

    _clearCode() {
        clearTimeout(this._timer);
        this._code = '';
        this._player.debugPaused = false;
    }

    _open() {
        this._host.setAttribute('open', '');
        document.exitPointerLock?.();
        this.showSpeed();
        this._fly.checked = this._player.debugFlying;
        this._wheelchair.checked = this._player.wheelchair;
        const scripts = this.app.root.findComponents('script');
        this._stats = scripts.find(s => s.stats)?.stats;
        this.showScore();
        const catalog = scripts.find(s => s.csvContent)?.csvContent;
        this._goals = scripts.find(s => s.mission)?.mission.goals ?? [];
        this._goal.replaceChildren(new Option('選擇目標', ''), ...this._goals.map((g, i) =>
            new Option(`${i + 1}. ${catalog?.infoFor(g.script.goalZone)?.editorNote || g.name}`)));
        this._speed.focus();
        console.info('[CheatMenu] Open');
    }

    update() {
        if (this._host.hasAttribute('open')) this.showScore();
    }

    showScore() {
        const { score, roadSeconds, warningSeconds, totalSeconds, collisions } = scoreTotals(
            this._stats?.stats ?? { segments: [], hitPenalty: 0 }
        );
        this._score.textContent = [
            `score          ${score.toFixed(2)}`,
            `roadSeconds    ${roadSeconds.toFixed(1)}`,
            `warningSeconds ${warningSeconds.toFixed(1)}`,
            `totalSeconds   ${totalSeconds.toFixed(1)}`,
            `collisions     ${collisions}`
        ].join('\n');
    }

    _applySpeed() {
        const value = this._speed.valueAsNumber;
        if (Number.isFinite(value) && value >= 0.1 && value <= 50) this._player.speed = value;
        this.showSpeed();
    }

    showSpeed() {
        this._speed.value = this._player.speed;
        this._speedRange.value = this._player.speed;
    }

    _close() {
        this._host.removeAttribute('open');
        this._speed.blur();
        this._clearCode();
        this.app.graphicsDevice.canvas.focus();
    }

    _cleanup() {
        clearTimeout(this._timer);
        window.removeEventListener('keydown', this._keydown, true);
        this._player.setDebugFlying(false);
        this._player.debugPaused = false;
        this._host.remove();
    }
}
