"""把 Planet 衛星 GeoTIFF 切成 XYZ PNG 圖磚。

在 GDAL 3.x 容器內執行（用法見 docs/data-processing.md）：
    python3 make_planet_tiles.py --data-dir /data [--only betrawoti timure]

每張影像的處理步驟：
    1. 近黑像素改成透明，去掉影像內部的黑色掃描邊條。
    2. 重投影到 Web Mercator。
    3. 用 gdal2tiles 切成 XYZ 圖磚，輸出到 <data-dir>/planet-tiles/planet-2026-08/<slug>。
最後把縮放層級與 WGS84 範圍寫入 <data-dir>/planet-tiles/manifest.tsv。
"""

import argparse
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import NamedTuple

import numpy as np
from osgeo import gdal

gdal.UseExceptions()

SOURCE_DIR = "Planet Labs PBC_尼泊爾衛星圖-2026-08-28下載"
DATED_DIR = "新增衛星圖轉圖磚"
# R+G+B 不超過此值（三通道平均約 6）視為近黑
BLACK_THRESHOLD = 18
CREATION_OPTIONS = ["TILED=YES", "COMPRESS=DEFLATE"]


class Image(NamedTuple):
    slug: str
    min_zoom: int
    max_zoom: int
    path: str


IMAGES = [
    # 災後影像
    Image("rasuwagadhi-detail", 11, 18, "吉隆岸口_拉蘇瓦嘉迪_rusuwagadi/flooding_rusuwagadi-nepal-tibet-border_20260827_0609_3009_visual_rgb_flat_50cm_4320px_logo_geo.tif"),
    Image("rasuwagadhi-overview", 11, 18, "吉隆岸口_拉蘇瓦嘉迪_rusuwagadi/overview-flooding_nepal-tibet-border_20260827_0609_3009_visual_rgb_flat_50cm_7680px_geo.tif"),
    Image("landslide-detail", 10, 16, "崩塌點/flooding_nepal-tibet-border_20260828_0457_2544_rgb_flat_3m_2160px_logo_geo.tif"),
    Image("landslide-wide", 10, 16, "崩塌點/flooding_nepal-tibet-border_20260828_2571-2544_rgb_flat_3m_5760px_logo_geo.tif"),
    Image("timure", 11, 18, "蒂穆雷_timure/wide-overview-flooding_timure-nepal_20260827_060956_98_3009_rgb_flat_50cm_2160px_logo_geo.tif"),
    Image("syabrubesi-detail", 10, 16, "薩普魯貝希_Syabrubesi/flooding_syapru-besi-nepal_20260826_251f_rgb_flat_3m_1920px_logo_geo.tif"),
    Image("syabrubesi-wide", 10, 16, "薩普魯貝希_Syabrubesi/flooding_syapru-besi-nepal_20260826_251f_rgb_flat_3m_3840px_logo_geo.tif"),
    Image("betrawoti", 10, 16, "貝特拉瓦蒂_betrawoti/flooding_betrawoti-bazaar-nepal_20260827_045820_09_2562_rgb_flat_3m_2880px_logo_geo.tif"),
    # 同地點其他日期的對照影像，slug 以拍攝日期結尾
    Image("rasuwagadhi-detail-20251001", 11, 18, f"{DATED_DIR}/吉隆岸口-拉蘇瓦嘉迪-flooding_rusuwagadi-nepal-tibet-border_20251001_020757_ssc4_rgb_flat_50cm_4320px_logo_geo.tif"),
    Image("timure-20251001", 11, 18, f"{DATED_DIR}/蒂穆雷timure-wide-overview-flooding_timure-nepal_20251001_020757_ssc4_rgb_flat_50cm_2160px_logo_geo.tif"),
    Image("landslide-wide-20260825", 10, 16, f"{DATED_DIR}/崩塌點-flooding_nepal-tibet-border_20260825_2558_rgb_flat_3m_5760px_logo_geo.tif"),
    Image("betrawoti-20260812", 10, 16, f"{DATED_DIR}/flooding_betrawoti-bazaar-nepal_20260812_2560_rgb_flat_2880px_logo_geo.tif"),
    Image("syabrubesi-detail-20260807", 10, 16, f"{DATED_DIR}/flooding_syapru-besi-nepal_20260807_2575_rgb_flat_3m_1920px_logo_geo.tif"),
    Image("syabrubesi-wide-20260807", 10, 16, f"{DATED_DIR}/flooding_syapru-besi-nepal_20260807_2575_rgb_flat_3m_3840px_logo_geo.tif"),
]


def add_alpha(source: Path, target: Path) -> None:
    """輸出 RGBA GeoTIFF，近黑像素為透明。"""
    dataset = gdal.Open(str(source))
    bands = [dataset.GetRasterBand(i).ReadAsArray() for i in (1, 2, 3)]
    brightness = sum(band.astype(np.int16) for band in bands)
    alpha = np.where(brightness > BLACK_THRESHOLD, 255, 0).astype(np.uint8)

    output = gdal.GetDriverByName("GTiff").Create(
        str(target),
        dataset.RasterXSize,
        dataset.RasterYSize,
        4,
        gdal.GDT_Byte,
        CREATION_OPTIONS,
    )
    output.SetGeoTransform(dataset.GetGeoTransform())
    output.SetProjection(dataset.GetProjection())
    for index, band in enumerate([*bands, alpha], start=1):
        output.GetRasterBand(index).WriteArray(band)
    output.GetRasterBand(4).SetColorInterpretation(gdal.GCI_AlphaBand)
    output.FlushCache()


def wgs84_bounds(source: Path) -> tuple[float, float, float, float]:
    ring = gdal.Info(str(source), format="json")["wgs84Extent"]["coordinates"][0]
    lons, lats = [p[0] for p in ring], [p[1] for p in ring]
    return min(lons), min(lats), max(lons), max(lats)


def make_tiles(image: Image, source: Path, target: Path, processes: int) -> None:
    if target.exists():
        shutil.rmtree(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        rgba, warped = Path(tmp, "rgba.tif"), Path(tmp, "3857.tif")
        add_alpha(source, rgba)
        gdal.Warp(
            str(warped),
            str(rgba),
            dstSRS="EPSG:3857",
            resampleAlg="bilinear",
            creationOptions=CREATION_OPTIONS,
        )
        subprocess.run(
            [
                "gdal2tiles.py", "--xyz", "-w", "none", "-r", "average",
                "-z", f"{image.min_zoom}-{image.max_zoom}",
                f"--processes={processes}", "--quiet",
                str(warped), str(target),
            ],
            check=True,
        )  # fmt: skip


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data-dir", type=Path, required=True)
    parser.add_argument("--only", nargs="+", choices=[i.slug for i in IMAGES])
    parser.add_argument("--processes", type=int, default=4)
    args = parser.parse_args()

    output = args.data_dir / "planet-tiles"
    images = [i for i in IMAGES if not args.only or i.slug in args.only]
    rows = ["slug\tminz\tmaxz\twest\tsouth\teast\tnorth"]
    for image in images:
        source = args.data_dir / SOURCE_DIR / image.path
        target = output / "planet-2026-08" / image.slug
        make_tiles(image, source, target, args.processes)
        bounds = "\t".join(f"{value:.6f}" for value in wgs84_bounds(source))
        rows.append(f"{image.slug}\t{image.min_zoom}\t{image.max_zoom}\t{bounds}")
        print(f"{image.slug}: {sum(1 for _ in target.rglob('*.png'))} tiles")

    # 只處理部分影像時不覆寫完整清單
    if args.only:
        print("\n".join(rows))
    else:
        (output / "manifest.tsv").write_text("\n".join(rows) + "\n")


if __name__ == "__main__":
    main()
