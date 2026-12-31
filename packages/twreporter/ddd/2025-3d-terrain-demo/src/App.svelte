<script lang="ts">
  const searchParams = new URLSearchParams(window.location.search)
  const editMode = searchParams.has('edit')
  // 設計出圖頁改用 hash（#design）判定：Vite dev 首次載入重整依賴會整頁重載，
  // 會把 query string 洗掉，但 hash 不受影響，重載後仍保留。
  const designMode = window.location.hash
    .slice(1)
    .split('&')
    .includes('design')
  const docId = searchParams.get('doc')
</script>

<main>
  <twreporter-3d-terrain
    edit={editMode}
    design={designMode}
    doc-id={docId ?? undefined}
  ></twreporter-3d-terrain>
</main>
