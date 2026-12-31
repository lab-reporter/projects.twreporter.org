<script module lang="ts">
  import EmbedCode from '../../components/editor/EmbedCode.svelte'
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import Papa from 'papaparse'
  import { components } from '../../../components.config.ts'
  import TableElement from './Table.wc.svelte'

  const { Story } = defineMeta({
    title: 'Components/Table',
    component: TableElement,
    args: {
      src: Papa.unparse([
        {
          年分: '2019',
          當事人: '何韻詩',
          跨國鎮壓樣態: '潑漆',
          結果: '台灣籍被告、統促黨自忠黨部主委胡志偉，判處有期徒刑3個月（得易科罰金）；其餘涉案者無罪或不起訴',
        },
        {
          年分: '2019',
          當事人: '鍾翰林',
          跨國鎮壓樣態: '跟蹤、偷拍',
          結果: '台灣徵信業者不起訴；中間人香港僑生李彬豪遭廢止居留並驅逐出境',
        },
        {
          年分: '2020',
          當事人: '林榮基',
          跨國鎮壓樣態: '跟蹤、潑漆',
          結果: '台灣籍被告鄭啟龍、曾士峰、曾士晟，判處有期徒刑6到8個月',
        },
        {
          年分: '2020',
          當事人: '保護傘餐廳',
          跨國鎮壓樣態: '潑糞',
          結果: '台灣籍被告莫凡、李昭慶、江啓榮、李昭信，判處有期徒刑4至6個月',
        },
        {
          年分: '2023',
          當事人: '札西慈仁',
          跨國鎮壓樣態: '衝撞、錄影',
          結果: '警方現場制止',
        },
        {
          年分: '2025',
          當事人: '朱江瑋',
          跨國鎮壓樣態: '跟蹤、威脅訊息',
          結果: '我國相關單位曾關切',
        },
        {
          年分: '2025、2026',
          當事人: '湯偉雄',
          跨國鎮壓樣態: '潑漆',
          結果: '涉案台籍港人已搭機離境，案件偵辦中',
        },
        {
          年分: '2026',
          當事人: '西藏台灣連線',
          跨國鎮壓樣態: '錄影、丟煙霧彈',
          結果: '警方現場制止',
        },
        {
          年分: '2026',
          當事人: '矢板明夫',
          跨國鎮壓樣態: '毆打',
          結果: '具中國國籍、持香港護照入境的嫌犯廖港發遭逮捕，案件偵辦中',
        },
      ]),
      config: {
        title: '近年在台發生的指標性跨國鎮壓案',
        footnotes: [
          '資料來源：司法院裁判書、公開新聞資料彙整',
          '資料整理：許詩愷 ｜ 設計：江世民',
        ],
        columns: [
          { key: '年分', label: '年分' },
          { key: '當事人', label: '當事人' },
          { key: '跨國鎮壓樣態', label: '跨國鎮壓樣態' },
          { key: '結果', label: '結果' },
        ],
        mobileWidth: 150,
      },
    },
    argTypes: {
      src: { control: 'text' },
      config: { control: 'object' },
      ratio: { control: 'number' },
    },
  })
</script>

<Story name="Default">
  {#snippet template(args)}
    <TableElement {...args} />
    <EmbedCode
      componentName="table"
      version={components.table.version}
      tagName="twreporter-table"
      {...args}
    />
  {/snippet}
</Story>
