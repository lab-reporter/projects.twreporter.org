import { Script } from 'playcanvas';

/**
 * Spawns this entity's enabled child goals one at a time, in hierarchy order, from `game:start`.
 * Reorder, add or remove goals in the hierarchy; untick a child to leave it out.
 * The first `firstSegmentGoals` goals are segment 1 (walking); the rest are segment 2 (wheelchair).
 * Fires `segment:start` (n) and `segment:complete` (n, isLast); `segment:next` starts segment 2.
 */
class Mission extends Script {
    static scriptName = 'mission';

    /** @attribute @type {number} */
    firstSegmentGoals = 3;

    _goals = [];
    _index = 0;
    _segment = 0;

    get goals() {
        return this._goals;
    }

    initialize() {
        this._goals = this.entity.children.filter(e => e.enabled);
        this._goals.forEach((e) => {
            e.enabled = false;
        });

        this.app.on('goal:reached', this.onGoalReached, this);
        this.app.on('segment:next', this.onNext, this);
        this.app.once('game:start', this.onStart, this);
        this.on('destroy', () => {
            this.app.off('goal:reached', this.onGoalReached, this);
            this.app.off('segment:next', this.onNext, this);
            this.app.off('game:start', this.onStart, this);
        });
    }

    onStart() {
        this.startSegment(1);
    }

    onNext() {
        if (this._segment === 1 && this._index === this.firstSegmentGoals) {
            this.startSegment(2);
        }
    }

    startSegment(n) {
        this._segment = n;
        const intersection = this.app.root.findByName('Intersection_free');
        if (intersection?.script?.zone) {
            intersection.script.zone.safe = n !== 2;
            this.app.fire('zone:change', intersection);
        }
        this.app.fire('segment:start', n);
        this.startGoal();
    }

    startGoal() {
        const goal = this._goals[this._index];
        if (goal) {
            goal.enabled = true;
            this.app.fire('goal:start', goal);
        }
    }

    onGoalReached(goal) {
        if (goal !== this._goals[this._index]) {
            return;
        }

        this._index++;
        const last = this._index >= this._goals.length;
        if (last || this._index === this.firstSegmentGoals) {
            this.app.fire('segment:complete', this._segment, last);
        } else {
            this.startGoal();
        }
    }
}

export { Mission };
