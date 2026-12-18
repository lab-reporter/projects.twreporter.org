<script module lang="ts">
  import { getCmsPreviewMode } from '@lab-reporter/ddd-shared/utils/graphic/graphic-sync.svelte.ts'
  import EmbedCode from '@lab-reporter/ddd-shared/components/editor/EmbedCode.svelte'
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import { components } from '../../components.config.ts'
  import defaultConfig from '../../public/scroll-letters.json' with { type: 'json' }
  import { scrollLettersConfigSchema } from '../lib/components/scroll-letters/types.ts'
  import ScrollLetters from './ScrollLetters.wc.svelte'

  const { Story } = defineMeta({
    title: 'Components/ScrollLetters',
    component: ScrollLetters,
    args: { config: scrollLettersConfigSchema.parse(defaultConfig) },
    argTypes: { config: { control: 'object' } },
  })

  const preview = getCmsPreviewMode()
  const paragraph =
    '透過辯護律師、通譯，和記者學到的一點緬文，我們和金星號的 9 位緬甸船工展開書信往返，問題越問越多、他們也越答越細、字越寫越小。'
</script>

<Story name="Default">
  {#snippet template(args)}
    {@const stepIds = (
      scrollLettersConfigSchema.safeParse(args.config).data ?? defaultConfig
    ).steps.map(({ id }) => id)}
    <!-- ArticleSegments moves these blocks into the host when it mounts. -->
    {#key JSON.stringify(stepIds)}
      <article class="sample">
        <twreporter-2026-12-fishercrew-scroll-letters config={args.config}
        ></twreporter-2026-12-fishercrew-scroll-letters>
        {#if !preview}
          {#each stepIds as id, i (i)}
            {#if i > 0}<div class="ddd-anchor" data-step={id}></div>{/if}
            {#each { length: 4 }, p (p)}
              <p>{id}：{paragraph}</p>
            {/each}
          {/each}
          <div class="ddd-anchor" data-type="end"></div>
          <p>結束後回到一般文章版面。{paragraph}</p>
        {/if}
      </article>
    {/key}
    <EmbedCode
      componentName="scroll-letters"
      version={components['scroll-letters'].version}
      tagName="twreporter-2026-12-fishercrew-scroll-letters"
      {...args}
    />
  {/snippet}
</Story>

<style>
  .sample {
    background: rgb(8 25 45);
  }

  p {
    width: min(480px, 100% - 68px);
    margin: 40px auto;
    color: rgb(205 205 205);
    font-size: 18px;
    line-height: 2.11;
    letter-spacing: 0.6px;
  }
</style>
