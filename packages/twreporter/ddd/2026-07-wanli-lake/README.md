# 2026-07-wanli-lake

萬里溪堰塞湖 3D 地形敘事報導的向量資料與文件備份。這個資料夾只有資料，沒有程式；頁面由 [`2025-3d-terrain-demo-design`](../2025-3d-terrain-demo-design) 搭配 Google Doc 產生。

因為不是 npm 套件，所以沒有列入 `pnpm-workspace.yaml`。

## 重現頁面

報導的文字、鏡頭與圖層設定都在 Google Doc `1PU09lSAqiSl8Kb4-6uFG49D3hjjUKU6jdfU6KEQ0oQs`（需開放知道連結者檢視）。

1. 依 `2025-3d-terrain-demo-design` 的 README 啟動開發伺服器。
2. 在網址後加上 `?doc=1PU09lSAqiSl8Kb4-6uFG49D3hjjUKU6jdfU6KEQ0oQs`。

`content/wanli-story.archieml.txt` 是 2026-12-28 的文字備份。若原文件失效，把備份貼進新的 Google Doc、開放檢視，再換成新文件的 ID。

頁面仍需讀取線上的地形、衛星圖磚、照片與影片，刪除這些檔案會讓頁面壞掉。

## 向量檔

內容與線上頁面讀取的檔案相同，座標系統為 WGS84。

| 檔案 | 內容 | 線上位置 |
| --- | --- | --- |
| `influ_range.geojson` | 溢流可能影響範圍 | `gs://projects.twreporter.org/twreporter/ddd/2025-3d-terrain-demo/assets/Wanli_2026/influ_range.geojson` |
| `influ_range_20260707.geojson` | 2026-07-07 後的溢流可能影響範圍 | `gs://data-reporter-infographics/Wanli_2026/萬里溪堰塞湖溢流可能影響範圍20260707.geojson` |
| `expedition_track.geojson` | 特遣隊探勘路線 | `gs://data-reporter-infographics/Wanli_2026/萬里溪探勘隊路線_編輯後_航跡.geojson` |
| `wanli_lake_extent.geojson` | 堰塞湖範圍，用於水位模擬 | `gs://data-reporter-infographics/dev/2025-3d-terrain-demo/vectors/wanli_lake_extent.geojson` |

## 未放進 repo 的素材

- **福衛八號衛星影像與圖磚**：國家太空中心的授權協議不允許散布原始影像與加值產品。線上圖磚名稱為 `Wanli_2026_0623_TASA_image`。
- **照片與影片**：由林保署花蓮分署、花蓮縣政府、農業部等單位提供，線上檔案在 `gs://projects.twreporter.org/twreporter/ddd/2025-3d-terrain-demo/assets/Wanli_2026/`。
- **Sentinel-2 原始影像、簡報與草圖**：製作過程素材，頁面不會讀取。
