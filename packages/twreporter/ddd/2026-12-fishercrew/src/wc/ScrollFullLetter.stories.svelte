<script module lang="ts">
  import { getCmsPreviewMode } from '@lab-reporter/ddd-shared/utils/graphic/graphic-sync.svelte.ts'
  import EmbedCode from '@lab-reporter/ddd-shared/components/editor/EmbedCode.svelte'
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import { components } from '../../components.config.ts'
  import defaultConfig from '../../public/scroll-full-letter.json' with { type: 'json' }
  import { scrollFullLetterConfigSchema } from '../lib/components/scroll-full-letter/types.ts'
  import ScrollFullLetter from './ScrollFullLetter.wc.svelte'

  const { Story } = defineMeta({
    title: 'Components/ScrollFullLetter',
    component: ScrollFullLetter,
    args: { config: scrollFullLetterConfigSchema.parse(defaultConfig) },
    argTypes: { config: { control: 'object' } },
  })

  const preview = getCmsPreviewMode()
</script>

<Story name="Default">
  {#snippet template(args)}
    {#if !preview}<p class="spacer">往下捲動</p>{/if}
    <twreporter-2026-12-fishercrew-scroll-full-letter config={args.config}
    ></twreporter-2026-12-fishercrew-scroll-full-letter>
    {#if !preview}<p class="spacer">結束</p>{/if}
    {#if preview !== 'edit'}
      <EmbedCode
        componentName="scroll-full-letter"
        version={components['scroll-full-letter'].version}
        tagName="twreporter-2026-12-fishercrew-scroll-full-letter"
        {...args}
      />
    {/if}
  {/snippet}
</Story>

<style>
  .spacer {
    display: grid;
    place-items: center;
    height: 60vh;
    margin: 0;
  }
</style>
