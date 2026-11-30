import { Script } from "playcanvas";
import { activeHazards } from "./zone.mjs";

/** @typedef {'road' | 'shoulder' | 'safe'} TrackKind */
/** @typedef {{segment: number, t: number, x: number, y: number, z: number, zone: string | null, kind: TrackKind}} TrackPoint */

/** @import { Entity } from 'playcanvas' */

/**
 * Records stats per segment in memory. Put it on the Mission entity.
 * Time, hazard seconds and car hits only count between `segment:start` and `segment:complete`.
 * Hazard and warning seconds are kept per zone `hazardWeight` (overlapping zones count once, at the highest weight).
 * While the Player is inside a `safe` zone, only safe zones count (e.g. a zebra crossing's own warning).
 * Danger index = sum of seconds x weight + hits x `hitPenalty` seconds.
 * Fires `stats:time` (seconds) every frame while a segment runs, `stats:hit` (hits this segment, penalty)
 * on each counted car hit, and `stats:segment`
 * (segment, isLast, stats) when one ends.
 * `track` holds player positions every `sampleInterval` seconds plus one point at each hazard enter/leave.
 * Each track point includes its road / shoulder / safe kind.
 * Each segment also keeps `timeline` ({ t, kind } with kind road / shoulder / safe, one entry per change)
 * and `hitTimes` (segment seconds of each counted hit) for the summary bars.
 */
export const scoreTotals = ({ segments, hitPenalty }) => {
  let roadSeconds = 0;
  let warningSeconds = 0;
  let totalSeconds = 0;
  let collisions = 0;
  for (const segment of segments) {
    totalSeconds += segment.time;
    collisions += segment.hits;
    for (const [weight, seconds] of Object.entries(segment.byWeight)) {
      if (Number(weight) >= 2) roadSeconds += seconds;
      else if (Number(weight) > 0) warningSeconds += seconds;
    }
  }
  const score = 3 * roadSeconds
    + Math.max(0, warningSeconds - 200)
    + 0.25 * totalSeconds
    + hitPenalty * collisions;
  return { score, roadSeconds, warningSeconds, totalSeconds, collisions };
};

class Stats extends Script {
  static scriptName = "stats";

  /**
   * @attribute
   * @type {Entity}
   */
  player;

  /** @attribute @type {number} */
  sampleInterval = 0.5;

  /** @attribute @type {number} */
  hitPenalty = 120;

  stats = { segments: [], track: [] };

  _segment = null;
  _zone = null;
  _hazards = new Set();
  _sinceSample = 0;

  initialize() {
    this.stats.hitPenalty = this.hitPenalty;
    const handlers = {
      "segment:start": (n) => {
        this._segment = {
          segment: n,
          time: 0,
          byWeight: {},
          hits: 0,
          danger: 0,
          timeline: [],
          hitTimes: [],
        };
        this.stats.segments.push(this._segment);
        this._sample();
      },
      "segment:complete": (n, last) => {
        this._sample();
        const segment = this._segment;
        this._segment = null;
        this.app.fire("stats:segment", segment, last, this.stats);
      },
      "zone:enter": (zone) => {
        if (
          zone.script.zone.hazard ||
          zone.script.zone.warning ||
          zone.script.zone.safe
        ) {
          this._hazards.add(zone.script.zone);
          this._zone = zone.name;
          this._sample();
        }
      },
      "zone:leave": (zone) => {
        if (this._hazards.has(zone.script.zone)) {
          this._hazards.delete(zone.script.zone);
          if (this._hazards.size === 0) {
            this._zone = null;
          }
          this._sample();
        }
      },
      "car:hit": () => {
        if (this._segment) {
          this._segment.hits++;
          this._segment.hitTimes.push(this._segment.time);
          this._segment.danger += this.hitPenalty;
          this.app.fire("stats:hit", this._segment.hits, this.hitPenalty);
        }
      },
    };

    for (const name in handlers) {
      this.app.on(name, handlers[name]);
    }
    this.on("destroy", () => {
      for (const name in handlers) {
        this.app.off(name, handlers[name]);
      }
    });
  }

  update(dt) {
    const segment = this._segment;
    if (!segment) {
      return;
    }

    const { weight, kind } = this._hazardState();
    if (segment.timeline.at(-1)?.kind !== kind) {
      segment.timeline.push({ t: segment.time, kind });
    }
    segment.time += dt;
    if (weight > 0) {
      segment.byWeight[weight] = (segment.byWeight[weight] ?? 0) + dt;
      segment.danger += weight * dt;
    }
    this.app.fire("stats:time", segment.time);

    this._sinceSample += dt;
    if (this._sinceSample >= this.sampleInterval) {
      this._sample();
    }
  }

  /** @returns {{ weight: number, kind: TrackKind }} */
  _hazardState() {
    const zones = activeHazards(this._hazards);
    const weight =
      zones.length > 0 ? Math.max(...zones.map((z) => z.hazardWeight)) : 0;
    return {
      weight,
      kind: weight >= 2 ? "road" : weight > 0 ? "shoulder" : "safe",
    };
  }

  _sample() {
    if (!this._segment) {
      return;
    }
    const p = this.player.getPosition();
    this.stats.track.push({
      segment: this._segment.segment,
      t: this._segment.time,
      x: p.x,
      y: p.y,
      z: p.z,
      zone: this._zone,
      kind: this._hazardState().kind,
    });
    this._sinceSample = 0;
  }
}

export { Stats };
