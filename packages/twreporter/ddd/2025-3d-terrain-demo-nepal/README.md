# 2025-3d-terrain-demo-nepal

## 使用文章／專題

- [【Hello World】從天而降的「高山海嘯」：冰河退縮、救災矛盾和沉默的跨境預警，如何加劇尼泊爾世紀洪災？](https://www.twreporter.org/a/hello-world-2026-08-31)

## 專案說明

尼泊爾山崩洪災的 3D 地形敘事頁，由 `2025-3d-terrain-demo`（台灣版）改作。Svelte 5 + Cesium，輸出為 `<twreporter-3d-terrain>` web component。

線上頁面：<https://projects.twreporter.org/twreporter/ddd/2025-3d-terrain-demo-nepal/index.prod.html>

## 本機執行

需要 Node.js 22 與 pnpm 10。在 `packages/twreporter/ddd`：

```sh
pnpm install
cd 2025-3d-terrain-demo-nepal
pnpm dev
```

打開終端機印出的網址：

| 網址 | 頁面 |
| --- | --- |
| 網址本身 | 讀者頁，預設載入尼泊爾報導 |
| `?edit` | 編輯頁，取得鏡頭參數 |
| `#design` | 設計頁，調整樣式與出圖 |
| `?doc=<docId>` | 改用另一份 Google Doc，可與上面並用 |

`pnpm check-types` 檢查型別，`pnpm build` 建置。

## 頁面依賴的外部資料

資料都放在 GCS 與 Google Doc，repo 只有產生資料的程式。**刪除下列資料或改變權限都會讓頁面壞掉**：

| 內容 | 位置 |
| --- | --- |
| 文字、鏡頭、圖層設定 | Google Doc `1TZj3f4iCcVlNankBOdJO-f_fhi8wiSmXnmxqwrtqNYU`（需開放知道連結者檢視） |
| 地形圖磚 | `gs://data-reporter-infographics/dev/2025-3d-terrain-demo-nepal/terrain` |
| Planet 衛星圖磚 | `gs://data-reporter-infographics/dev/2025-3d-terrain-demo-nepal/tiles/planet-2026-08` |
| 國界、淹水範圍、洪流路徑 | `gs://data-reporter-infographics/dev/2025-3d-terrain-demo-nepal/vectors` |
| Sentinel-2 底圖 | EOX 圖磚服務 |
| 本機開發用的 Cesium 靜態檔 | `gs://data-reporter-infographics/dev/2025-3d-terrain-demo/static/cesium` |

產生與上傳資料的方式見 [docs/data-processing.md](docs/data-processing.md)。

## 部署

先執行 `gcloud auth login`，再執行：

- `pnpm deploy:dev`：`gs://data-reporter-infographics/dev/2025-3d-terrain-demo-nepal`
- `pnpm deploy:prod`：`gs://projects.twreporter.org/twreporter/ddd/2025-3d-terrain-demo-nepal`，會更新線上頁面

JS、CSS、HTML 會以 gzip 上傳。

## 嵌入

```html
<script
  type="module"
  src="https://projects.twreporter.org/twreporter/ddd/2025-3d-terrain-demo-nepal/js/assets/index-{timestamp}.js"
></script>

<twreporter-3d-terrain doc-id="<archieml_doc_id>"></twreporter-3d-terrain>
```

## 資料來源與授權

- **Sentinel-2 cloudless 2023**：EOX IT Services GmbH（Contains modified Copernicus Sentinel data 2023），CC BY-NC-SA 4.0，需標示來源與連結；商業使用需另向 EOX 取得授權。
- **Planet 衛星影像**：Planet Labs PBC。原始影像與圖磚不放進 repo，使用前請確認授權。
- **地形**：Copernicus DEM GLO-30。
- **國界**：Natural Earth，公共領域。
- **淹水範圍、河道**：HOT `hot_flood_npl` 資料集，© OpenStreetMap contributors，ODbL。
