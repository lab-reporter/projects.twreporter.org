// @ts-check
import { Entity } from "playcanvas";
import { Stats } from "../Mission/stats.mjs";
import { Zone } from "../Mission/zone.mjs";
import { CsvContent } from "../UI/csv-content.mjs";

/** @param {import('playcanvas').AppBase} app */
export function createPlayerApi(app) {
  return {
    /** @returns {import('../Mission/stats.mjs').TrackPoint[]} */
    getTrack() {
      const mission = app.root.findByName("Mission");
      const stats =
        mission instanceof Entity ? mission.script?.get("stats") : undefined;
      if (!(stats instanceof Stats))
        throw new Error("The player stats are not available");
      return stats.stats.track;
    },
    getInfoBoxes() {
      const ui = app.root.findByName("UI");
      const catalog =
        ui instanceof Entity ? ui.script?.get("csvContent") : undefined;
      if (!(catalog instanceof CsvContent)) {
        throw new Error("The info catalog is not available");
      }
      if (!catalog._zones) {
        throw new Error("The info catalog is not loaded");
      }
      return app.root.findComponents("script").flatMap((component) => {
        const entity = component.entity;
        if (!entity.enabled || !component.enabled) return [];
        const zone = component.get("zone");
        if (!(zone instanceof Zone) || !zone.enabled || !catalog.hasInfo(zone))
          return [];
        if (!zone._tris)
          throw new Error(`Zone geometry is not loaded: ${zone.zoneId}`);
        const data = catalog.infoFor(zone);
        const bounds = zone._bounds;
        return [
          {
            id: entity.guid,
            zoneId: zone.zoneId,
            x: (bounds.minX + bounds.maxX) / 2,
            z: (bounds.minZ + bounds.maxZ) / 2,
            infoName: data.infoName,
            infoContent: data.infoContent,
            inspectItemSequence: data.inspectItemSequence,
            laws: ["law-1", "law-2", "law-3"]
              .map((key) => data[key])
              .filter((text) => text.trim()),
          },
        ];
      });
    },
  };
}
