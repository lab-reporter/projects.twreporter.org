import { Script } from 'playcanvas';

/** Parse quoted UTF-8 CSV, including BOM, escaped quotes and multiline cells. */
export function parseCsv(resource, label) {
    if (typeof resource !== 'string') {
        if (!(resource instanceof ArrayBuffer) && !ArrayBuffer.isView(resource)) {
            throw new Error(`${label}: assign a preloaded binary or text CSV asset.`);
        }
        resource = new TextDecoder('utf-8', { fatal: true }).decode(resource);
    }
    const text = resource.replace(/^\uFEFF/, '');
    const rows = [];
    let row = [], field = '', quoted = false, closed = false;
    const endField = () => { row.push(field); field = ''; closed = false; };
    const endRow = () => { endField(); rows.push(row); row = []; };
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c !== '"') field += c;
            else if (text[i + 1] === '"') { field += '"'; i++; }
            else { quoted = false; closed = true; }
        } else if (c === ',') endField();
        else if (c === '\n' || c === '\r') {
            endRow();
            if (c === '\r' && text[i + 1] === '\n') i++;
        } else if (c === '"' && field === '' && !closed) quoted = true;
        else {
            if (closed || c === '"') throw new Error(`${label}: invalid CSV quoting near character ${i + 1}.`);
            field += c;
        }
    }
    if (quoted) throw new Error(`${label}: unclosed quoted cell.`);
    if (row.length || field || closed) endRow();
    const header = rows.shift()?.map(s => s.trim());
    if (!header?.length || header.some(s => !s) || new Set(header).size !== header.length) {
        throw new Error(`${label}: headers must be nonempty and unique.`);
    }
    return {
        header,
        rows: rows.filter(r => r.some(s => s.trim())).map((r, i) => {
            if (r.length !== header.length) throw new Error(`${label}: record ${i + 2} has ${r.length} columns; expected ${header.length}.`);
            return Object.fromEntries(header.map((key, j) => [key, r[j]]));
        })
    };
}

export function buildContent(infoResource, dialogResource) {
    const info = parseCsv(infoResource, 'info.csv');
    const dialog = parseCsv(dialogResource, 'dialog.csv');
    for (const [table, required, label] of [
        [info, ['zoneId', 'zoneType', 'infoName', 'infoContent', 'inspectItemSequence', 'law-1', 'law-2', 'law-3'], 'info.csv'],
        [dialog, ['zoneId', 'trigger', 'order', 'sender', 'text'], 'dialog.csv']
    ]) {
        for (const key of required) {
            if (!table.header.includes(key)) throw new Error(`${label}: missing column ${key}.`);
        }
    }
    const zones = new Map();
    for (const row of info.rows) {
        row.zoneId = row.zoneId.trim();
        row.zoneType = row.zoneType.trim();
        if (!row.zoneId || zones.has(row.zoneId)) throw new Error(`info.csv: empty or duplicate zoneId "${row.zoneId}".`);
        if (!['goal', 'hazard', 'tips'].includes(row.zoneType)) throw new Error(`info.csv: invalid zoneType for ${row.zoneId}.`);
        zones.set(row.zoneId, { ...row, dialogs: { enter: [], start: [], complete: [] } });
    }
    const orders = new Set();
    for (const row of dialog.rows) {
        if (!row.text.trim()) continue;
        const id = row.zoneId.trim(), trigger = row.trigger.trim(), order = Number(row.order);
        if (!id) throw new Error('dialog.csv: zoneId must not be empty.');
        if (!['enter', 'start', 'complete'].includes(trigger)) throw new Error(`dialog.csv: invalid trigger for ${id}.`);
        if (!Number.isSafeInteger(order) || order < 1) throw new Error(`dialog.csv: order must be a positive integer for ${id}/${trigger}.`);
        const key = JSON.stringify([id, trigger, order]);
        if (orders.has(key)) throw new Error(`dialog.csv: duplicate order ${order} for ${id}/${trigger}.`);
        orders.add(key);
        // A dialog-only zone does not need an empty row in info.csv.
        if (!zones.has(id)) zones.set(id, { zoneId: id, dialogs: { enter: [], start: [], complete: [] } });
        const zone = zones.get(id);
        const delayValue = row.delay?.trim();
        const delay = delayValue ? Number(delayValue) : NaN;
        zone.dialogs[trigger].push({
            order, sender: row.sender, text: row.text,
            delay: Number.isFinite(delay) && delay >= 0 ? delay : null
        });
    }
    for (const zone of zones.values()) {
        for (const trigger of ['enter', 'start', 'complete']) {
            zone.dialogs[trigger] = zone.dialogs[trigger].sort((a, b) => a.order - b.order)
                .map(({ order, ...line }) => line);
        }
    }
    return zones;
}

/** Shared by infoBox and dialog on the UI entity. Both CSV assets must preload. */
export class CsvContent extends Script {
    static scriptName = 'csvContent';

    /** Preloaded info CSV asset filename. @attribute */
    infoCsv = 'info.csv';

    /** Preloaded dialog CSV asset filename. @attribute */
    dialogCsv = 'dialog.csv';

    _zones = null;
    _missing = new Set();

    initialize() {
        try {
            const info = this.app.assets.find(this.infoCsv);
            const dialog = this.app.assets.find(this.dialogCsv);
            this._zones = buildContent(info?.resource, dialog?.resource);
            console.info(`[CsvContent] Loaded ${this._zones.size} zones from ${this.infoCsv} and ${this.dialogCsv}.`);
        } catch (error) {
            console.error(`[CsvContent] ${error.message} CSV content is unavailable.`);
        }
    }

    _get(zone) {
        if (!this._zones) return null;
        const data = this._zones.get(zone.zoneId);
        const key = zone.zoneId || zone;
        if (!data && !this._missing.has(key)) {
            this._missing.add(key);
            console.error(zone.zoneId
                ? `[CsvContent] Unknown zoneId "${zone.zoneId}" in info.csv / dialog.csv.`
                : `[CsvContent] ${zone.entity?.name ?? 'Zone'} has no zoneId.`);
        }
        return data ?? null;
    }

    infoFor(zone) {
        return this._get(zone);
    }

    hasInfo(zone) {
        return !!this._zones?.get(zone.zoneId)?.infoContent?.trim();
    }

    linesFor(zone, trigger) {
        return this._zones?.get(zone.zoneId)?.dialogs[trigger] ?? [];
    }
}
