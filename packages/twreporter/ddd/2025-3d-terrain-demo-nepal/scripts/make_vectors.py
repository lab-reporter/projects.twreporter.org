"""產生頁面使用的向量檔：國界、淹水範圍、洪流路徑。

在 GDAL 3.x 容器內執行（用法見 docs/data-processing.md）：
    python3 make_vectors.py --data-dir /data

讀取 <data-dir>/raw 的原始檔，輸出到 <data-dir>/out。
"""

import argparse
import json
import math
from pathlib import Path

from osgeo import gdal

gdal.UseExceptions()

Point = list[float]

# 報導鏡頭涵蓋的範圍：西、南、東、北
BORDER_EXTENT = (60, 5, 106, 40)
# 約 3 公里；國界頂點過多會讓 iOS 記憶體不足
BORDER_TOLERANCE = 0.03

# 洪水行經的河道。吉隆藏布（Kyirong Tsangpo）不是這次洪水的來源，所以不列入
RIVER_NAMES = {
    "name": {"भोटे कोशी", "Trishuli Ganga River", "त्रिशुली नदी", "Trishuli River", "Trisuli", "东林藏布"},
    "name_en": {"Bhote Koshi", "Trishuli Ganga River", "Trisuli", "Trishuli River", "Lende Khola"},
    "name_ne": {"लेन्डे खोला"},
}  # fmt: skip

# 崩塌處新湖泊到 OSM 東林藏布（Lende Khola）起點的谷底線。OSM 沒有這段河道，
# 由 Copernicus GLO-30 DEM 的最低成本路徑描出
SOURCE_CONNECTOR = [
    [85.51094, 28.29288],
    [85.51083, 28.295],
    [85.5075, 28.29833],
    [85.50694, 28.29972],
    [85.50333, 28.30333],
    [85.49944, 28.30833],
    [85.49056, 28.31778],
    [85.49047, 28.33099],
    [85.48667, 28.33111],
    [85.48444, 28.33278],
    [85.47083, 28.33361],
    [85.46944, 28.33417],
    [85.46833, 28.33528],
    [85.46639, 28.33528],
    [85.465, 28.33583],
    [85.45417, 28.33611],
    [85.45306, 28.33528],
    [85.43944, 28.33528],
    [85.43694, 28.33472],
    [85.435, 28.33389],
    [85.43069, 28.33037],
]
# 河段端點相距超過此值（約 2 公里）就不再串接
MAX_GAP = 0.02

# 名稱、經度、緯度、洪水抵達時間、時速（公里）、海拔（公尺）
STATIONS = [
    ("崩塌源頭（新湖泊）", 85.51094, 28.29288, "08:37", None, 5000),
    ("吉隆口岸 Gyirong", 85.3778, 28.2797, "08:44", 170, 1850),
    ("蒂穆雷 Timure", 85.3702, 28.2555, "08:47", None, 1830),
    ("薩普魯貝希 Syabrubesi", 85.3344, 28.1633, "08:50", 75, 1460),
    ("邁隆 Mailung", 85.207, 28.0718, "09:05", None, 1250),
    ("貝特拉瓦蒂 Betrawati", 85.186, 27.9731, "09:20", 34, 630),
    ("加爾奇 Galchhi", 85.0003, 27.7961, "10:30", None, 427),
    ("馬勒庫 Malekhu", 84.8273, 27.8138, "11:50", None, 408),
    ("穆格林 Mugling", 84.5616, 27.858, "13:00", None, 229),
    ("德夫加特 Devghat", 84.42199, 27.74124, "15:20", None, 182),
]


def translate(source: Path | str, target: Path | str, **options) -> None:
    gdal.VectorTranslate(str(target), str(source), format="GeoJSON", **options)


def make_borders(raw: Path, out: Path) -> None:
    clipped = "/vsimem/clipped.geojson"
    international = "/vsimem/international.geojson"
    translate(
        raw / "ne_10m_admin_0_boundary_lines_land.geojson",
        clipped,
        clipSrc=BORDER_EXTENT,
    )
    translate(
        clipped, international, where="FEATURECLA='International boundary (verify)'"
    )
    target = out / "border_international.geojson"
    translate(
        international,
        target,
        simplifyTolerance=BORDER_TOLERANCE,
        layerCreationOptions=["COORDINATE_PRECISION=4", "RFC7946=YES"],
    )
    keep_lines(target)


def keep_lines(path: Path) -> None:
    """簡化後極短的線會變成點，讓整條國界變成 GeometryCollection；只留下線段。"""
    collection = json.loads(path.read_text())
    for feature in collection["features"]:
        geometry = feature["geometry"]
        if geometry["type"] != "GeometryCollection":
            continue
        lines = []
        for part in geometry["geometries"]:
            if part["type"] == "LineString":
                lines.append(part["coordinates"])
            elif part["type"] == "MultiLineString":
                lines += part["coordinates"]
        feature["geometry"] = {"type": "MultiLineString", "coordinates": lines}
    path.write_text(json.dumps(collection, ensure_ascii=False, separators=(",", ":")))


def make_flood_extent(raw: Path, out: Path) -> None:
    translate(
        raw / "flood_extent.geojson",
        out / "flood_extent.geojson",
        layerCreationOptions=["COORDINATE_PRECISION=6", "RFC7946=YES"],
    )


def river_segments(raw: Path) -> list[list[Point]]:
    features = json.loads((raw / "waterways.geojson").read_text())["features"]
    return [
        [[round(value, 5) for value in point] for point in f["geometry"]["coordinates"]]
        for f in features
        if f["geometry"]["type"] == "LineString"
        and any(f["properties"].get(key) in names for key, names in RIVER_NAMES.items())
    ]


def stitch(segments: list[list[Point]], start: Point) -> list[Point]:
    """從 start 開始，每次接上端點最近的河段，串成由上游到下游的單一條線。"""
    path = [start]
    remaining = list(segments)
    while remaining:
        gap, index, reverse = min(
            (math.dist(segment[end], path[-1]), index, end == -1)
            for index, segment in enumerate(remaining)
            for end in (0, -1)
        )
        if gap > MAX_GAP:
            break
        segment = remaining.pop(index)
        if reverse:
            segment = segment[::-1]
        path += segment[1:] if gap < 1e-9 else segment
    return path


def make_flood_flow(raw: Path, out: Path) -> None:
    *connector, junction = SOURCE_CONNECTOR
    line = connector + stitch(river_segments(raw), junction)

    distances = [0.0]
    for previous, current in zip(line, line[1:]):
        distances.append(distances[-1] + math.dist(previous, current))
    fractions = [distance / distances[-1] for distance in distances]

    waypoints = []
    for name, lon, lat, time, speed, elevation in STATIONS:
        nearest = min(range(len(line)), key=lambda i: math.dist(line[i], (lon, lat)))
        waypoints.append(
            {
                "name": name,
                "frac": round(fractions[nearest], 4),
                "time": time,
                "speed": speed,
                "elev": elevation,
                "lon": lon,
                "lat": lat,
            }
        )

    flow = {
        "line": line,
        "cumFrac": [round(fraction, 5) for fraction in fractions],
        "waypoints": waypoints,
    }
    (out / "flood_flow.json").write_text(
        json.dumps(flow, ensure_ascii=False, separators=(",", ":"))
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data-dir", type=Path, required=True)
    args = parser.parse_args()

    raw, out = args.data_dir / "raw", args.data_dir / "out"
    out.mkdir(exist_ok=True)
    make_borders(raw, out)
    make_flood_extent(raw, out)
    make_flood_flow(raw, out)


if __name__ == "__main__":
    main()
