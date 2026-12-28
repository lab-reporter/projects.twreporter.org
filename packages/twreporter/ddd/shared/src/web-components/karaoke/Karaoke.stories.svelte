<script module lang="ts">
  import { defineMeta, type StoryContext } from '@storybook/addon-svelte-csf'
  import type { ComponentProps } from 'svelte'
  import EmbedCode from '../../components/editor/EmbedCode.svelte'
  import KaraokeElement from './Karaoke.wc.svelte'
  import {
    karaokeConfig,
    type Captions,
    type KaraokeConfig,
  } from '../../components/karaoke/types.ts'

  type Args = ComponentProps<typeof KaraokeElement>

  const sentences = new Intl.Segmenter('zh-TW', { granularity: 'sentence' })

  function timed(text: string, from: number, to: number): Captions {
    const timePerUnit = (to - from) / text.length
    return Array.from(sentences.segment(text), ({ segment, index }) => ({
      start: from + index * timePerUnit,
      end: from + (index + segment.length) * timePerUnit,
      text: segment,
    }))
  }

  const statement =
    '那時候我覺得，我們被騙了。感覺很沮喪，也覺得很害怕。毒品被發現在船上，怎麼可能不害怕？那時候想著，我一定會入獄。即便我不知道裡面是什麼，但船上有這些禁忌的物品，法庭所需要的證據，都在我們的船上。要責怪誰？那只能怪我們。'
  const statementMyanmar =
    'ထိုအချိန်တွင် ကျွန်တော်တို့ လိမ်လည်လှည့်ဖြားခံလိုက်ရပြီဟု ခံစားလိုက်ရသည်။ ကျွန်တော် အလွန်အမင်း စိတ်ဓာတ်ကျပြီး ကြောက်လန့်တကြား ဖြစ်သွားခဲ့သည်။ သင်္ဘောပေါ်တွင် မူးယစ်ဆေးဝါးများ တွေ့ရှိထားသည် မဟုတ်ပါလား - မကြောက်ဘဲ နေနိုင်ပါ့မလား။ ကျွန်တော် ထောင်ကျတော့မည်မှာ သေချာနေပြီဟု ယူဆလိုက်မိသည်။ အထဲတွင် ဘာတွေပါဝင်သည်ကို မသိခဲ့သော်လည်း၊ တရားရုံးအတွက် လိုအပ်မည့် အထောက်အထားအားလုံးသည် ကျွန်တော်တို့၏ သင်္ဘောပေါ်တွင် ရှိနေနှင့်ပြီး ဖြစ်သည်။ ဤကိစ္စအတွက် ဘယ်သူ့ကို အပြစ်တင်နိုင်မည်နည်း။ ကိုယ့်ကိုယ်ကိုယ်သာ အပြစ်တင်စရာ ရှိတော့သည်။'

  const audioUrl =
    'https://projects.twreporter.org/twreporter/ddd/2026-03-baseball/audios/A02/01.mp3'

  const paragraph = {
    audioUrl,
    intro: '雅信說，他是在那刻才從阿桑的口中知道真相。',
    captions: timed(statement, 0, 3),
    font: 'chenYuluoyanThin',
    alternativeCaptions: [{ captions: timed(statementMyanmar, 0, 3) }],
    alternativeFont: 'notoSansMyanmar',
    theme: {
      background: '#08192d',
      textPrimary: '#cdcdcd',
      textSecondary: '#808080',
      textMuted: '#143071',
    },
  } satisfies KaraokeConfig

  const textPath = {
    ...paragraph,
    intro: '我們問雅信，你還記得那是怎樣的場景嗎？',
    wide: true,
    textAlign: 'center',
    alternativeTextAlign: 'center',
    captions: timed(
      '那時候啊，有浪、陰天、風也很強。\n唉，那麼不好的事我怎麼可能不記得。',
      0,
      3,
    ),
    // A wave of one and a half periods, flipped on every other line.
    textPaths: Array.from({ length: 10 }, (_, line) =>
      line % 2
        ? 'M0 40 C110 80 223 80 333 40 S556 0 666 40 S889 80 1000 40'
        : 'M0 40 C110 0 223 0 333 40 S556 80 666 40 S889 0 1000 40',
    ),
    alternativeCaptions: [
      {
        captions: timed(
          'ထိုနေ့က လှိုင်းလုံးကြီးများ ထန်နေပြီး ကောင်းကင်တစ်ခုလုံးလည်း မည်းမှောင်သော တိမ်တိုက်များဖြင့် ဖုံးလွှမ်းနေကာ လေပြင်းများလည်း တိုက်ခတ်နေခဲ့သည်။ ၎င်းသည် ကျွန်ုပ်ဘဝတွင် အဆိုးရွားဆုံးနေ့ ဖြစ်ခဲ့ရာ၊ ထိုနေ့ကို ကျွန်ုပ် မည်သို့လျှင် မေ့ပစ်နိုင်ပါမည်နည်း။',
          0,
          3,
        ),
      },
    ],
  } satisfies KaraokeConfig

  const backgroundImage = {
    ...paragraph,
    intro: undefined,
    backgroundImageUrl: 'https://picsum.photos/id/1067/1920/1280',
  } satisfies KaraokeConfig

  const { Story } = defineMeta({
    title: 'Components/Karaoke',
    component: KaraokeElement,
    parameters: { layout: 'padded' },
    render: template,
    args: { config: paragraph },
    argTypes: { config: { control: 'object' } },
  })
</script>

{#snippet template(args: Args, context: StoryContext<Args>)}
  <KaraokeElement {...args} />
  <EmbedCode
    componentName="karaoke"
    version={karaokeConfig.version}
    previewStoryId={context.id}
    config={args.config}
  />
{/snippet}

<Story name="Paragraph" />

<Story name="Text path" args={{ config: textPath }} />

<Story name="Background image" args={{ config: backgroundImage }} />
