import { Asset, Color, Script, Vec3 } from 'playcanvas';

/** @import { Entity, Mesh } from 'playcanvas' */

const point = new Vec3();

const COLOR_INFO = new Color(0, 1, 1);
const COLOR_HAZARD = new Color(1, 0.2, 0.2);
const COLOR_WARNING = new Color(1, 0.6, 0);
const COLOR_SAFE = new Color(0.2, 1, 0.4);
const COLOR_INSIDE = new Color(1, 1, 0);

// Upright lines drawn on the offset shell.
const PILLARS = 1;

// Mesh edges between faces closer to flat than this are not drawn (hides diagonals on flat sides).
const FEATURE_COS = Math.cos((20 * Math.PI) / 180);

const TAU = Math.PI * 2;
const ARC_STEP = Math.PI / 12;

const segmentDistSq = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq)) : 0;
    const ex = ax + dx * t - px;
    const ez = az + dz * t - pz;
    return ex * ex + ez * ez;
};

/**
 * True when (px, pz) is inside, or within `reach` of, any triangle in `tris` (x0,z0,x1,z1,x2,z2 per triangle).
 *
 * @param {number} px - Point x.
 * @param {number} pz - Point z.
 * @param {Float32Array} tris - Triangles on the ground plane.
 * @param {number} reach - Max distance.
 * @returns {boolean} Whether the point is within reach.
 */
const withinFootprint = (px, pz, tris, reach) => {
    const reachSq = reach * reach;
    for (let i = 0; i < tris.length; i += 6) {
        const ax = tris[i], az = tris[i + 1];
        const bx = tris[i + 2], bz = tris[i + 3];
        const cx = tris[i + 4], cz = tris[i + 5];

        // Degenerate (zero area) triangles only get the edge test.
        const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
        if (area !== 0) {
            const d1 = (bx - ax) * (pz - az) - (bz - az) * (px - ax);
            const d2 = (cx - bx) * (pz - bz) - (cz - bz) * (px - bx);
            const d3 = (ax - cx) * (pz - cz) - (az - cz) * (px - cx);
            if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) {
                return true;
            }
        }

        if (reach > 0 && (segmentDistSq(px, pz, ax, az, bx, bz) <= reachSq ||
            segmentDistSq(px, pz, bx, bz, cx, cz) <= reachSq ||
            segmentDistSq(px, pz, cx, cz, ax, az) <= reachSq)) {
            return true;
        }
    }
    return false;
};

/**
 * Monotone chain convex hull, counter-clockwise in (x, z).
 *
 * @param {number[][]} pts - Points as [x, z].
 * @returns {number[][]} Hull points.
 */
const convexHull = (pts) => {
    if (pts.length < 3) {
        return pts;
    }
    const sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list) => {
        const out = [];
        for (const p of list) {
            while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) {
                out.pop();
            }
            out.push(p);
        }
        out.pop();
        return out;
    };
    return half(sorted).concat(half(sorted.reverse()));
};

/**
 * The hull pushed out by `r` with rounded corners, as a closed ring of [x, z] points.
 *
 * @param {number[][]} hull - Counter-clockwise hull.
 * @param {number} r - Offset distance.
 * @returns {number[][]} Ring points.
 */
const roundedRing = (hull, r) => {
    const n = hull.length;
    // Angle of each edge's outward normal (dz, -dx).
    const normals = hull.map((a, i) => {
        const b = hull[(i + 1) % n];
        return Math.atan2(-(b[0] - a[0]), b[1] - a[1]);
    });
    const ring = [];
    for (let i = 0; i < n; i++) {
        const from = normals[(i + n - 1) % n];
        const sweep = n === 1 ? TAU : (((normals[i] - from) % TAU) + TAU) % TAU;
        const steps = Math.max(1, Math.ceil(sweep / ARC_STEP));
        for (let s = 0; s <= steps; s++) {
            const a = from + (sweep * s) / steps;
            ring.push([hull[i][0] + Math.cos(a) * r, hull[i][1] + Math.sin(a) * r]);
        }
    }
    return ring;
};

/**
 * The zones that count right now: inside any `safe` zone only safe zones count, then only hazard / warning ones.
 *
 * @param {Iterable<Zone>} zones - Zones the Player is inside.
 * @returns {Zone[]} The counting hazard / warning zones.
 */
const activeHazards = (zones) => {
    const all = [...zones];
    return (all.some(z => z.safe) ? all.filter(z => z.safe) : all).filter(z => z.hazard || z.warning);
};

// Box corners are numbered by bits: 1 = +x, 2 = +y, 4 = +z. Each edge joins corners one bit apart.
const boxGeometry = ({ x, y, z }) => {
    const positions = [];
    const edges = [];
    for (let i = 0; i < 8; i++) {
        positions.push(i & 1 ? x : -x, i & 2 ? y : -y, i & 4 ? z : -z);
        for (const bit of [1, 2, 4]) {
            if (!(i & bit)) {
                edges.push(i, i | bit);
            }
        }
    }
    return { positions, edges };
};

// Vertex 2i is ring point i at the bottom, 2i+1 at the top.
const cylinderGeometry = (radius, height, axis, segments = 24) => {
    const positions = [];
    const edges = [];
    for (let i = 0; i < segments; i++) {
        const a = (i / segments) * TAU;
        const u = Math.cos(a) * radius;
        const v = Math.sin(a) * radius;
        for (const w of [-height / 2, height / 2]) {
            positions.push(...(axis === 0 ? [w, u, v] : axis === 1 ? [u, w, v] : [u, v, w]));
        }
        const j = (i + 1) % segments;
        edges.push(i * 2, j * 2, i * 2 + 1, j * 2 + 1);
        if (i % (segments / 4) === 0) {
            edges.push(i * 2, i * 2 + 1);
        }
    }
    return { positions, edges };
};

/**
 * Outline of a mesh: only its open edges and the edges where neighbouring faces bend by more than
 * 20 degrees, so flat sides show as plain outlines instead of triangles.
 *
 * @param {Mesh} mesh - A render asset mesh.
 * @returns {{ positions: number[], edges: number[], triangles: number[] }} Welded vertex positions,
 * outline edges and triangles.
 */
const meshGeometry = (mesh) => {
    const raw = [];
    const indices = [];
    mesh.getPositions(raw);
    mesh.getIndices(indices);
    const idx = indices.length ? indices : Array.from({ length: raw.length / 3 }, (_, i) => i);

    // Weld vertices that share a position (imported meshes split them per normal / UV).
    const weld = new Map();
    const positions = [];
    const remap = [];
    for (let i = 0; i < raw.length; i += 3) {
        const key = `${raw[i].toFixed(4)},${raw[i + 1].toFixed(4)},${raw[i + 2].toFixed(4)}`;
        let v = weld.get(key);
        if (v === undefined) {
            v = positions.length / 3;
            weld.set(key, v);
            positions.push(raw[i], raw[i + 1], raw[i + 2]);
        }
        remap.push(v);
    }

    // Normals of the faces on each edge, keyed by its two welded vertices.
    const faces = new Map();
    const triangles = [];
    const a = new Vec3();
    const b = new Vec3();
    const c = new Vec3();
    for (let i = 0; i + 2 < idx.length; i += 3) {
        const t = [remap[idx[i]], remap[idx[i + 1]], remap[idx[i + 2]]];
        a.set(positions[t[0] * 3], positions[t[0] * 3 + 1], positions[t[0] * 3 + 2]);
        b.set(positions[t[1] * 3], positions[t[1] * 3 + 1], positions[t[1] * 3 + 2]).sub(a);
        c.set(positions[t[2] * 3], positions[t[2] * 3 + 1], positions[t[2] * 3 + 2]).sub(a);
        const normal = new Vec3().cross(b, c);
        if (normal.lengthSq() === 0) {
            continue;
        }
        normal.normalize();
        triangles.push(...t);
        for (const [p, q] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
            const key = Math.min(p, q) * 0x1000000 + Math.max(p, q);
            if (!faces.has(key)) {
                faces.set(key, []);
            }
            faces.get(key).push(normal);
        }
    }

    // abs() so faces with flipped winding still count as flat.
    const edges = [];
    for (const [key, normals] of faces) {
        if (normals.length !== 2 || Math.abs(normals[0].dot(normals[1])) < FEATURE_COS) {
            edges.push(Math.floor(key / 0x1000000), key % 0x1000000);
        }
    }
    return { positions, edges, triangles };
};

/**
 * Trigger zone. Fires `zone:enter` / `zone:leave` with this entity when the Player crosses it.
 * Physics features are separate checkboxes, so one zone can have any combination:
 * hazard (stats + red HUD style, e.g. road), warning (stats + orange HUD style, e.g. shoulder),
 * safe (e.g. zebra crossing: while inside, overlapping hazard / warning zones are ignored),
 * noStop (e.g. intersection: traffic never stops inside it and waits before it instead).
 * `carStop` marks the collision footprint as a vehicle stop line, using the nearest crosswalk's signal.
 * Dialog and clickable info are enabled by nonblank text in dialog.csv / info.csv.
 * `hazardWeight` multiplies hazard / warning seconds in the danger index (road 2, shoulder 1).
 * `hudLabel` replaces the HUD's default hazard / warning text while this zone sets the HUD style.
 * Needs a box, cylinder, capsule, sphere or mesh collision component and no rigidbody.
 * `offset` widens the zone: the Player also counts as inside while within that many metres of the
 * collision shape's convex outline on the ground (and within `offset` of its height range).
 * It only affects enter/leave, not the crosshair ray.
 * `footprint` (mesh collision only) uses the mesh's exact ground outline instead of its convex outline,
 * for large non-convex areas such as roads: the Player is inside while above or below the mesh at any
 * height (single-level map). Use it with `convexHull` off.
 * While Game State's Show Zones is on, the zone draws its collision shape as a wireframe, plus the
 * offset shell when `offset` > 0: red for hazard, orange for warning, green for safe, cyan otherwise,
 * yellow while the Player is inside.
 */
class Zone extends Script {
    static scriptName = 'zone';

    /**
     * Matches content in info.csv / dialog.csv when this zone has text.
     * @attribute
     */
    zoneId = '';

    /** @attribute */
    hazard = false;

    /** @attribute */
    warning = false;

    /** @attribute */
    safe = false;

    /** @attribute @type {number} */
    hazardWeight = 2;

    /** @attribute */
    hudLabel = '';

    /** @attribute */
    noStop = false;

    /** @attribute */
    carStop = false;

    /**
     * @attribute
     * @title Offset
     * @description Extra metres around the collision shape that still count as inside the zone.
     * @type {number}
     */
    offset = 0;

    /** @attribute */
    footprint = false;

    /** @type {Entity|null} */
    _player = null;

    _touching = false;

    _near = false;

    _inside = false;

    _show = false;

    /** @type {Float32Array|null} */
    _tris = null;

    /** @type {number[]|null} */
    _wireframe = null;

    _bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };

    initialize() {
        const collision = this.entity.collision;
        if (!collision || this.entity.rigidbody) {
            throw new Error('Zone: add a collision component and no rigidbody.');
        }

        collision.on('triggerenter', this.onTriggerEnter, this);
        collision.on('triggerleave', this.onTriggerLeave, this);
        this.app.on('gamestate:showZones', this.onShowZones, this);
        this.on('destroy', () => {
            collision.off('triggerenter', this.onTriggerEnter, this);
            collision.off('triggerleave', this.onTriggerLeave, this);
            this.app.off('gamestate:showZones', this.onShowZones, this);
        });

        this._loadShape(collision);
    }

    postInitialize() {
        this._player = this.app.root.find(e => !!e.script?.playerController)[0] ?? null;
    }

    onTriggerEnter(other) {
        if (other.script?.playerController) {
            this._touching = true;
            this._updateInside();
        }
    }

    onTriggerLeave(other) {
        if (other.script?.playerController) {
            this._touching = false;
            this._updateInside();
        }
    }

    onShowZones(show) {
        this._show = show;
    }

    update() {
        if (!this._tris) {
            return;
        }

        if ((this.offset > 0 || this.footprint) && this._player) {
            const p = this._player.getPosition();
            const capsule = this._player.collision;
            const reach = this.offset + (capsule?.radius ?? 0);
            const halfHeight = (capsule?.height ?? 0) / 2;
            const b = this._bounds;
            const near = (this.footprint || (p.y - halfHeight <= b.maxY + this.offset &&
                p.y + halfHeight >= b.minY - this.offset)) &&
                p.x >= b.minX - reach && p.x <= b.maxX + reach &&
                p.z >= b.minZ - reach && p.z <= b.maxZ + reach &&
                withinFootprint(p.x, p.z, this._tris, reach);

            if (near !== this._near) {
                this._near = near;
                this._updateInside();
            }
        }

        if (this._show) {
            const color = this._inside ? COLOR_INSIDE : this.hazard ? COLOR_HAZARD : this.warning ? COLOR_WARNING : this.safe ? COLOR_SAFE : COLOR_INFO;
            this.app.drawLineArrays(this._wireframe, color, false);
        }
    }

    /**
     * Whether the ground point (x, z) is over this zone's outline (exact with `footprint`, else convex).
     *
     * @param {number} x - World x.
     * @param {number} z - World z.
     * @returns {boolean} True when inside.
     */
    contains(x, z) {
        const b = this._bounds;
        return !!this._tris && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ &&
            withinFootprint(x, z, this._tris, 0);
    }

    _updateInside() {
        const inside = this._touching || this._near;
        if (inside !== this._inside) {
            this._inside = inside;
            this.app.fire(inside ? 'zone:enter' : 'zone:leave', this.entity);
        }
    }

    _loadShape(collision) {
        switch (collision.type) {
            case 'box':
                this._bakeShape([boxGeometry(collision.halfExtents)]);
                return;
            case 'cylinder':
            case 'capsule':
                this._bakeShape([cylinderGeometry(collision.radius, collision.height, collision.axis)]);
                return;
            case 'sphere':
                this._bakeShape([cylinderGeometry(collision.radius, collision.radius * 2, 1)]);
                return;
            case 'mesh': {
                const ref = collision.renderAsset;
                const asset = ref instanceof Asset ? ref : this.app.assets.get(ref);
                if (asset) {
                    asset.ready(a => this._bakeShape(a.resource.meshes.map(meshGeometry)));
                    this.app.assets.load(asset);
                    return;
                }
            }
        }
        console.warn(`Zone "${this.entity.name}": offset and Show Zones do not support this collision (${collision.type}).`);
    }

    /**
     * Bakes the collision shape into world space once (zones are static): the convex ground outline
     * used by `offset` (as fan triangles), the height range, and the debug wireframe lines.
     *
     * @param {{ positions: number[], edges: number[], triangles?: number[] }[]} geometries - Local-space shapes.
     */
    _bakeShape(geometries) {
        const wtm = this.entity.getWorldTransform();
        const b = this._bounds;
        b.minX = b.minY = b.minZ = Infinity;
        b.maxX = b.maxY = b.maxZ = -Infinity;

        const points = [];
        const lines = [];
        const tris = [];
        for (const { positions, edges, triangles = [] } of geometries) {
            const world = new Float32Array(positions.length);
            for (let i = 0; i < positions.length; i += 3) {
                wtm.transformPoint(point.set(positions[i], positions[i + 1], positions[i + 2]), point);
                world[i] = point.x;
                world[i + 1] = point.y;
                world[i + 2] = point.z;
                points.push([point.x, point.z]);
                b.minX = Math.min(b.minX, point.x);
                b.maxX = Math.max(b.maxX, point.x);
                b.minY = Math.min(b.minY, point.y);
                b.maxY = Math.max(b.maxY, point.y);
                b.minZ = Math.min(b.minZ, point.z);
                b.maxZ = Math.max(b.maxZ, point.z);
            }
            for (let e = 0; e < edges.length; e += 2) {
                const p = edges[e] * 3;
                const q = edges[e + 1] * 3;
                lines.push(world[p], world[p + 1], world[p + 2], world[q], world[q + 1], world[q + 2]);
            }

            // ponytail: only one facing is kept (top or bottom, they share the outline of an extruded area); walls project to nothing.
            if (this.footprint) {
                for (let t = 0; t < triangles.length; t += 3) {
                    const p = triangles[t] * 3;
                    const q = triangles[t + 1] * 3;
                    const r = triangles[t + 2] * 3;
                    const area = (world[q] - world[p]) * (world[r + 2] - world[p + 2]) - (world[q + 2] - world[p + 2]) * (world[r] - world[p]);
                    if (area < -1e-6) {
                        tris.push(world[p], world[p + 2], world[q], world[q + 2], world[r], world[r + 2]);
                    }
                }
            }
        }

        if (this.footprint) {
            this._tris = new Float32Array(tris);
            this._wireframe = lines;
            return;
        }

        // Fan-triangulate the hull; a 1 or 2 point hull becomes one degenerate triangle.
        const hull = convexHull(points);
        if (hull.length < 3) {
            const a = hull[0];
            const c = hull[hull.length - 1];
            tris.push(a[0], a[1], c[0], c[1], c[0], c[1]);
        }
        for (let i = 1; i + 1 < hull.length; i++) {
            tris.push(hull[0][0], hull[0][1], hull[i][0], hull[i][1], hull[i + 1][0], hull[i + 1][1]);
        }

        if (this.offset > 0) {
            const r = this.offset;
            const bottom = b.minY - r;
            const top = b.maxY + r;
            const ring = roundedRing(hull, r);
            for (let k = 0; k < ring.length; k++) {
                const [ax, az] = ring[k];
                const [bx, bz] = ring[(k + 1) % ring.length];
                lines.push(ax, bottom, az, bx, bottom, bz, ax, top, az, bx, top, bz);
            }
            for (let k = 0; k < PILLARS; k++) {
                const [x, z] = ring[Math.floor((k * ring.length) / PILLARS)];
                lines.push(x, bottom, z, x, top, z);
            }
        }

        this._tris = new Float32Array(tris);
        this._wireframe = lines;
    }
}

export { Zone, activeHazards };
