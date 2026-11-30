import { Script } from 'playcanvas';

const PLAYER_NAME = '玩家名字';
const MAX_VISIBLE_LINES = 4;

/**
 * Touch screens: caps #dialog at the height of its newest MAX_VISIBLE_LINES lines (class `piled`);
 * older lines pile up below and scroll into view. `more-above` / `more-below` mark hidden lines
 * so ui.css can fade that edge.
 */
function fitDialogList(list, coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false) {
    const lines = [...list.children];
    const piled = coarse && !list.classList.contains('ending') && lines.length > MAX_VISIBLE_LINES;
    list.classList.toggle('piled', piled);
    if (!piled) {
        list.style.maxHeight = '';
        list.classList.remove('more-above', 'more-below');
        return;
    }
    const style = getComputedStyle(list);
    const height = lines.slice(-MAX_VISIBLE_LINES).reduce((sum, el) => sum + el.offsetHeight, 0) +
        (parseFloat(style.rowGap) || 0) * (MAX_VISIBLE_LINES - 1) +
        parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    list.style.maxHeight = `${Math.ceil(height)}px`;
    markDialogOverflow(list);
}

function markDialogOverflow(list) {
    if (!list.classList.contains('piled')) return;
    const style = getComputedStyle(list);
    const box = list.getBoundingClientRect();
    // The newest line is the last child and sits on top (column-reverse).
    const newest = list.lastElementChild.getBoundingClientRect();
    const oldest = list.firstElementChild.getBoundingClientRect();
    list.classList.toggle('more-above', newest.top < box.top + parseFloat(style.paddingTop) - 1);
    list.classList.toggle('more-below', oldest.bottom > box.bottom - parseFloat(style.paddingBottom) + 1);
}

/**
 * Plays dialog groups into #dialog, using each line's CSV delay or the default interval, stacking like a chat
 * (layout in ui.html #dialog-line template / ui.css).
 * Groups come from dialog.csv by zoneId and start / complete / enter trigger.
 * An enter group plays once per game: re-entering a zone with the same zoneId stays silent.
 * Only nonblank CSV lines are queued. Each line is { sender, text, delay }.
 * 「玩家名字」 in a sender or text is replaced with the name sent by `game:start`.
 * Each line lives `duration` seconds, then gets the `leaving` class and is removed when its
 * CSS animation ends. Hazard lines stay while the player is in the zone and for 5 seconds after leaving.
 * A group still waiting to be shown is not added again.
 * On touch screens a line follows the finger while dragged (class `dragging`) and is dismissed
 * when released at least 48px to either side (class `swiped-right` when thrown right); otherwise it springs back.
 * On touch screens at most four lines show at once; see fitDialogList.
 */
class Dialog extends Script {
    static scriptName = 'dialog';

    /** @attribute @type {number} */
    lineDelay = 1.5;

    /** @attribute @type {number} */
    duration = 8;

    /** Seconds from the final completion line to the next group. @attribute @type {number} @min 0 */
    completeGap = 5;

    _list;
    _template;
    _queue = [];
    _live = [];
    _secondsSinceLine = Infinity;
    _nextGap = 0;
    _name = '';
    _exploring = false;
    _ending = null;
    _enterPlayed = new Set();

    initialize() {
        const catalog = this.entity.script.csvContent;
        if (!catalog) throw new Error('Dialog: add csvContent to the UI entity.');
        this._list = document.getElementById('dialog');
        this._template = document.getElementById('dialog-line');
        if (!this._list || !this._template) {
            throw new Error('Dialog: #dialog / #dialog-line not found. Put the ui script before dialog.');
        }
        const list = this._list;
        const refit = () => fitDialogList(list);
        const mark = () => markDialogOverflow(list);
        list.addEventListener('scroll', mark, { passive: true });
        window.addEventListener('resize', refit);
        this.on('destroy', () => {
            list.removeEventListener('scroll', mark);
            window.removeEventListener('resize', refit);
        });

        const handlers = {
            'game:start': (name) => {
                this._name = name ?? '';
                this._exploring = false;
                this._enterPlayed.clear();
            },
            'game:explore': () => {
                this._exploring = true;
                this._queue = [];
                this._live = [];
                this._secondsSinceLine = Infinity;
                this._nextGap = 0;
                this._list.replaceChildren();
                fitDialogList(this._list);
            },
            'goal:start': goal => {
                if (!this._exploring) this.play(catalog.linesFor(goal.script.goalZone, 'start'));
            },
            'goal:reached': goal => {
                if (!this._exploring) this.play(catalog.linesFor(goal.script.goalZone, 'complete'), null, true);
            },
            'zone:enter': (zone) => {
                const z = zone.script.zone;
                const lines = catalog.linesFor(z, 'enter');
                if (this._enterPlayed.has(lines)) return;
                if (this.play(lines, z.hazard ? zone : null)) this._enterPlayed.add(lines);
            },
            'zone:leave': zone => this.release(zone)
        };

        for (const name in handlers) {
            this.app.on(name, handlers[name]);
        }
        this.on('destroy', () => {
            for (const name in handlers) {
                this.app.off(name, handlers[name]);
            }
        });
    }

    playEnding(lines, done) {
        this._queue = [];
        this._live = [];
        this._list.replaceChildren();
        fitDialogList(this._list);
        if (!lines.length) {
            done();
            return;
        }
        this._secondsSinceLine = Infinity;
        this._nextGap = 0;
        this.play(lines);
        this._ending = { remaining: 5, done };
        document.exitPointerLock?.();
    }

    play(lines, holdUntilLeave = null, complete = false) {
        if (this._ending || !lines?.length || this._queue.some(g => g.lines === lines)) {
            return false;
        }
        const group = { lines, shown: 0, hold: holdUntilLeave, complete };
        // Mission can emit the next goal:start before this goal:reached listener runs.
        if (complete) {
            this._queue.splice(this._queue[0]?.shown ? 1 : 0, 0, group);
        } else {
            this._queue.push(group);
        }
        return true;
    }

    release(zone) {
        // A group dropped before any of its lines showed may play on a later visit.
        for (const g of this._queue) {
            if (g.hold === zone && !g.shown) this._enterPlayed.delete(g.lines);
        }
        this._queue = this._queue.filter(g => g.hold !== zone);
        for (const line of this._live) {
            if (line.hold === zone) {
                line.hold = null;
                line.age = this.duration - 5;
            }
        }
    }

    update(dt) {
        if (dt <= 0) return;
        if (this._ending && !this._queue.length) {
            this._ending.remaining -= dt;
            if (this._ending.remaining <= 0) {
                const { done } = this._ending;
                this._ending = null;
                this._live = [];
                this._list.classList.remove('ending');
                this._list.replaceChildren();
                done();
            }
            return;
        }
        this._secondsSinceLine += dt;
        const g = this._queue[0];
        const next = g?.lines[g.shown];
        if (next && this._secondsSinceLine >= (next.delay ?? this._nextGap)) {
            const { sender, text } = next;
            g.shown++;
            this._secondsSinceLine = 0;
            const el = this._template.content.firstElementChild.cloneNode(true);
            el.querySelector('.dialog-sender').textContent = sender.replaceAll(PLAYER_NAME, this._name);
            renderCsvEmphasis(el.querySelector('.dialog-text'), text,
                part => part.replaceAll(PLAYER_NAME, this._name));
            if (this._ending) {
                this._list.classList.add('ending');
            } else {
                let swipeStart = null;
                const springBack = () => {
                    el.classList.remove('dragging');
                    el.style.transform = '';
                    el.style.opacity = '';
                };
                el.addEventListener('pointerdown', event => {
                    if (event.pointerType !== 'touch' || !event.isPrimary || el.classList.contains('leaving')) return;
                    swipeStart = { x: event.clientX, y: event.clientY };
                    el.setPointerCapture(event.pointerId);
                });
                el.addEventListener('pointermove', event => {
                    if (event.pointerType !== 'touch' || !event.isPrimary || !swipeStart) return;
                    if (el.classList.contains('leaving')) return;
                    const dx = event.clientX - swipeStart.x;
                    el.classList.add('dragging');
                    el.style.transform = `translateX(${dx}px)`;
                    el.style.opacity = String(1 - Math.min(1, Math.abs(dx) / 240) * 0.6);
                });
                el.addEventListener('pointercancel', () => {
                    swipeStart = null;
                    springBack();
                });
                el.addEventListener('pointerup', event => {
                    if (event.pointerType !== 'touch' || !event.isPrimary || !swipeStart) return;
                    const dx = event.clientX - swipeStart.x;
                    const vertical = Math.abs(swipeStart.y - event.clientY);
                    swipeStart = null;
                    if (el.classList.contains('leaving')) return;
                    if (Math.abs(dx) < 48 || Math.abs(dx) <= vertical) {
                        springBack();
                        return;
                    }
                    this._live = this._live.filter(line => line.el !== el);
                    el.addEventListener('animationend', () => this._remove(el), { once: true });
                    // The inline transform stays so the swipe-out animation continues from the finger.
                    el.classList.remove('dragging');
                    el.classList.add('leaving', 'swiped');
                    el.classList.toggle('swiped-right', dx > 0);
                });
            }
            this._list.appendChild(el);
            fitDialogList(this._list);
            // A new line always brings the newest (top) end back into view.
            if (this._list.classList.contains('piled')) {
                this._list.scrollTop = -this._list.scrollHeight;
                markDialogOverflow(this._list);
            }
            this._live.push({ el, age: 0, hold: g.hold });
            if (g.shown === g.lines.length) {
                this._queue.shift();
            }
            this._nextGap = g.complete && g.shown === g.lines.length
                ? this.completeGap
                : this.lineDelay;
        }

        if (this._ending) return;
        for (const line of this._live) {
            if (!line.hold && !line.el.classList.contains('dragging')) {
                line.age += dt;
            }
            if (line.age >= this.duration) {
                line.el.addEventListener('animationend', () => this._remove(line.el), { once: true });
                line.el.classList.add('leaving');
            }
        }
        this._live = this._live.filter(line => line.age < this.duration);
    }

    _remove(el) {
        el.remove();
        fitDialogList(this._list);
    }
}

function renderCsvEmphasis(target, text, replace = part => part) {
    const parts = [];
    let offset = 0;
    for (const match of text.matchAll(/(?<!\*)(\*{1,2})([^*\r\n]+)\1(?!\*)/g)) {
        parts.push(replace(text.slice(offset, match.index)));
        const emphasis = document.createElement(match[1].length === 2 ? 'strong' : 'b');
        emphasis.textContent = replace(match[2]);
        parts.push(emphasis);
        offset = match.index + match[0].length;
    }
    parts.push(replace(text.slice(offset)));
    target.replaceChildren(...parts);
}

export { Dialog, fitDialogList, markDialogOverflow, renderCsvEmphasis };
