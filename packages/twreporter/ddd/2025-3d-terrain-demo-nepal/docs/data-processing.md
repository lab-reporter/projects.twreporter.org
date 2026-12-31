# 資料製作方式

資料都放在 GCS，這裡說明如何重新產生。`$DATA_DIR` 是存放原始檔與成品的本機工作區，不在 repo 內。

`scripts/` 的 GDAL 腳本在容器內執行，不需要另外安裝 GDAL。以下指令都從專案資料夾執行。

## 地形圖磚

1. 從 Copernicus GLO-30 公開桶 <https://copernicus-dem-30m.s3.amazonaws.com/> 下載 82–89°E、25–30°N 的 35 個 1° 圖幅到 `$DATA_DIR/dem_tiles`。
2. 用 [`tum-gis/cesium-terrain-builder-docker`](https://github.com/tum-gis/cesium-terrain-builder-docker) 合併並切磚（zoom 0–14，約 39 萬檔、2.6 GB）：

   ```sh
   docker run -it --rm -v "$DATA_DIR:/data" -w /data tumgis/ctb-quantized-mesh

   gdalbuildvrt nepal_dem.vrt dem_tiles/*.tif
   gdal_translate nepal_dem.vrt nepal_dem.tif
   mkdir -p terrain
   ctb-tile -f Mesh -C -N -o terrain nepal_dem.tif
   ctb-tile -f Mesh -C -N -l -o terrain nepal_dem.tif
   ```

## Planet 衛星圖磚

原始 GeoTIFF 需另外取得，放在 `$DATA_DIR/Planet Labs PBC_尼泊爾衛星圖-2026-08-28下載/`。14 張影像的檔名、圖磚名稱與縮放層級列在腳本的 `IMAGES`，包含災後影像與同地點其他日期的對照影像。

```sh
docker run --rm -v "$DATA_DIR:/data" -v "$PWD/scripts:/scripts:ro" \
  ghcr.io/osgeo/gdal:ubuntu-small-latest \
  python3 /scripts/make_planet_tiles.py --data-dir /data
```

加上 `--only <圖磚名稱>` 可以只處理部分影像。各組圖磚的範圍會寫入 `$DATA_DIR/planet-tiles/manifest.tsv`，用於 Google Doc 的圖磚設定：

```
tile: planet-2026-08/<圖磚名稱>;rectangle=西,南,東,北;maximumLevel=<最大層級>
```

## 向量檔

把原始檔放進 `$DATA_DIR/raw`：

| 檔案 | 來源 |
| --- | --- |
| `ne_10m_admin_0_boundary_lines_land.geojson` | Natural Earth 5.1.2 |
| `flood_extent.geojson` | HDX [`hot_flood_npl`](https://data.humdata.org/dataset/hot_flood_npl) 的 flood extent |
| `waterways.geojson` | 同上資料集的 waterways（OSM GeoJSON） |

```sh
docker run --rm -v "$DATA_DIR:/data" -v "$PWD/scripts:/scripts:ro" \
  ghcr.io/osgeo/gdal:ubuntu-small-latest \
  python3 /scripts/make_vectors.py --data-dir /data
```

成品在 `$DATA_DIR/out`。`hot_flood_npl` 會持續更新，線上版本使用 2026-08-30 下載的資料。

## 上傳

```sh
gcloud auth login
python3 scripts/upload_to_gcs.py terrain --data-dir "$DATA_DIR"
python3 scripts/upload_to_gcs.py tiles --data-dir "$DATA_DIR"
python3 scripts/upload_to_gcs.py vectors --data-dir "$DATA_DIR"
```

上傳會覆寫線上頁面使用的檔案，可以先加 `--dry-run` 確認指令。
