<script lang="ts">
  import * as Cesium from 'cesium'
  import { rectangles, useCesium } from './lib/runes/cesium.svelte'
  import { parseCamera } from './lib/content'

  let { containerId, docId }: { containerId: string; docId?: string } =
    $props()

  Cesium.Camera.DEFAULT_VIEW_RECTANGLE = rectangles.taiwan
  Cesium.Camera.DEFAULT_VIEW_FACTOR = 0
  let mapElement: HTMLDivElement | undefined = $state()

  let result = useCesium({
    getContainer: () => mapElement,
    docId,
    options: {
      interaction: true,
    },
    viewerConfig: {
      navigationHelpButton: true,
    },
    onViewerMount: (viewer) => {
      const handleCameraMove = () => {
        if (!viewer) return

        position = viewer.camera.position.toString()
        perspective = `${viewer.camera.heading.toString()};${viewer.camera.pitch.toString()};${viewer.camera.roll.toString()}`
        console.log(position)
      }

      viewer.camera.changed.addEventListener(handleCameraMove)
    },
  })

  let viewer = $derived(result.viewer)

  let position: string | undefined = $state()
  let perspective: string | undefined = $state()
  let cameraString = $derived(
    position && perspective ? `${position}|${perspective}` : ''
  )
  let copied: boolean = $state(false)
  let pasteInput: string = $state('')
  let pasteError: string = $state('')

  function applyPastedCamera() {
    if (!viewer || !pasteInput.trim()) return
    try {
      const { position: pos, orientation } = parseCamera(pasteInput.trim())
      viewer.camera.setView({
        destination: Cesium.Cartesian3.fromArray([pos.x, pos.y, pos.z]),
        orientation: {
          heading: orientation.heading,
          pitch: orientation.pitch,
          roll: orientation.roll,
        },
      })
      pasteError = ''
    } catch {
      pasteError = '參數格式錯誤，請確認格式為 (x, y, z)|heading;pitch;roll'
    }
  }
</script>

<div bind:this={mapElement} id={containerId} class="map"></div>
<div class="info">
  <h1>編輯模式</h1>
  <p>按住 Control 可拖動視角</p>
  <div class="camera-control">
    <button
      onclick={() => {
        if (!viewer) return

        viewer.camera.setView({
          orientation: {
            heading: 0,
          },
        })
      }}>轉回正北</button
    >
    <button
      onclick={() => {
        if (!result.toStart) return

        result.toStart()
      }}
    >
      回敘事起點
    </button>
    <button
      onclick={() => {
        if (!viewer) return

        viewer.camera.flyHome(0)
      }}>回全景</button
    >
  </div>
  <h1>鏡頭資訊</h1>
  <textarea disabled>{cameraString}</textarea>
  <div style="display:flex;gap:10px;align-items:center">
    <button
      onclick={() => {
        position = result.viewer?.camera.position.toString()
        perspective = `${result.viewer?.camera.heading.toString()};${result.viewer?.camera.pitch.toString()};${result.viewer?.camera.roll.toString()}`
        navigator.clipboard.writeText(cameraString).then(() => {
          copied = true
          setTimeout(() => {
            copied = false
          }, 3000)
        })
      }}>複製</button
    >
    {#if copied}
      <span>已複製成功</span>
    {/if}
  </div>
  <h1>套用鏡頭參數</h1>
  <textarea
    bind:value={pasteInput}
    placeholder="貼上鏡頭參數，例如：(x, y, z)|heading;pitch;roll"
  ></textarea>
  <div style="display:flex;gap:10px;align-items:center">
    <button onclick={applyPastedCamera}>套用</button>
    {#if pasteError}
      <span class="error">{pasteError}</span>
    {/if}
  </div>
</div>

<style>
  .map {
    width: 100vw;
    height: 100vh;
  }

  .info {
    position: absolute;
    top: 10px;
    left: 10px;
    background: rgba(0, 0, 0, 0.6);
    padding: 10px 20px;
    font-size: 0.8rem;
    color: white;
    display: flex;
    align-items: start;
    justify-content: center;
    flex-direction: column;
    gap: 15px;
  }

  .info * {
    color: white;
  }

  .info h1 {
    font-weight: bold;
    font-size: 1.2rem;
  }

  .info span {
    font-size: 0.65rem;
  }

  textarea {
    resize: none;
    padding: 5px 10px;
    background: transparent;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 2px;
    width: 250px;
    font-family: monospace;
    font-size: 0.5rem;
    height: 50px;
  }

  button {
    border: 1px solid rgba(255, 255, 255, 0.5);
    border-radius: 2px;
    padding: 4px 8px;
  }

  .error {
    color: #ff6b6b !important;
    font-size: 0.6rem;
  }

  .camera-control {
    display: flex;
    flex-direction: row;
    justify-content: start;
    align-items: center;
    gap: 10px;
  }
</style>
