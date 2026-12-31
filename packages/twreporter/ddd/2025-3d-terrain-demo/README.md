# 2025-3d-terrain-demo

台灣版 3D 地形敘事頁支援標記、水位與底圖重新上色。在網址末尾加上 `#design` 即可開啟設計出圖頁。

## 使用文章／專題

- [「高深」莫測，三度發布紅色警戒又解除：花蓮萬里溪堰塞湖穩定溢流，互動地圖看災防過程](https://www.twreporter.org/a/hualien-wanli-creek-barrier-lake)
- [【圖解新聞】「聽到雨聲就收行囊！」馬太鞍溪堰塞湖災害9個月後，地貌發生什麼變化？出現哪些新的危機炸彈？](https://kids.twreporter.org/article/infographic-mataian-creek-barrier-lake-2026)

## twreporter-3d-terrain

### Usage

#### Import script tag

`type="module"` is important to make sure the script doesn't affect `window` property.

```html
<script
  type="module"
  src="https://projects.twreporter.org/twreporter/ddd/2025-3d-terrain-demo/js/assets/index-{timestamp}.js"
></script>
```

#### Use in HTML

This is a standard [Web Component](https://developer.mozilla.org/en-US/docs/Web/Web_Components), you can use it directly in your html like so:

```html
<div>... Existing html</div>

<twreporter-3d-terrain></twreporter-3d-terrain>

<div>... Existing html</div>
```

Use `doc-id` to select a specific ArchieML Google document:

```html
<twreporter-3d-terrain doc-id="<archieml_doc_id>"></twreporter-3d-terrain>
```

When `doc-id` is omitted, the component falls back to the existing URL search-param behavior.

### Local preview

```bash
pnpm dev
```

Open the URL printed by Vite for preview mode, append `?edit` for edit mode or `#design` for the design/export page. Use `?doc=<docId>` to load another document.

## 效能說明

### gzip 上傳（deploy script）

`pnpm run deploy` 用 `gcloud storage cp --gzip-local` 在本機壓縮 JS、CSS、HTML 與 `static/` 下的 Cesium Workers（js/css/json），再上傳到 GCS。含 Cesium 的 JS bundle 約 6.4 MB，壓縮後約為原來的 1/4。GCS 以 `Content-Encoding: gzip` 提供檔案，瀏覽器會自動解壓。影像等已壓縮的檔案則原樣上傳。

### 程式內的效能設計

以下優化的細節說明請見各檔案內的「效能改良」註解：

- 延遲初始化與視口外暫停渲染：`src/lib/runes/cesium.svelte.ts`
- `requestRenderMode`（有變化才重繪）、關閉用不到的場景元素、行動裝置降圖磚精度：`src/lib/runes/cesium.svelte.ts`
- 三個嵌入實例共用 terrainProvider：`src/lib/runes/cesium.svelte.ts`
- rAF 節流相機更新、資源 reconcile（差異化增刪）：`src/lib/card.svelte.ts`
- parseCamera 結果快取：`src/lib/content.ts`
