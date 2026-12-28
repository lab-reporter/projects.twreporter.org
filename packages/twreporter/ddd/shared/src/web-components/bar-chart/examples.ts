import Papa from 'papaparse'
import type { ComponentProps } from 'svelte'
import type BarChartElement from './BarChart.wc.svelte'

type Example = ComponentProps<typeof BarChartElement>

export const verticalExample = {
  src: Papa.unparse([
    { group: '民進黨', series: '民進黨', label: '2016', value: 56 },
    { group: '民進黨', series: '民進黨', label: '2020', value: 57 },
    { group: '民進黨', series: '民進黨', label: '2024', value: 40 },
    { group: '國民黨', series: '國民黨', label: '2016', value: 31 },
    { group: '國民黨', series: '國民黨', label: '2020', value: 39 },
    { group: '國民黨', series: '國民黨', label: '2024', value: 33 },
    { group: '親民黨', series: '親民黨', label: '2016', value: 13 },
    { group: '親民黨', series: '親民黨', label: '2020', value: 4 },
    { group: '民眾黨', series: '民眾黨', label: '2024', value: 26 },
  ]),
  config: {
    title: '各黨總統選舉得票率變化',
    seriesColumn: 'series',
    valueColumn: 'value',
    groupColumn: 'group',
    labelColumn: 'label',
    orientation: 'vertical',
    showLegend: true,
    axisLabel: '得票率',
    valueSuffix: '%',
    seriesColors: [
      { series: '民進黨', color: '#6ca198' },
      { series: '國民黨', color: '#87a9d4' },
      { series: '親民黨', color: '#d4a96e' },
      { series: '民眾黨', color: '#a27db4' },
    ],
    annotations: [{ value: 50, label: '得票率過半' }],
    footnotes: [
      '註：註解註解註解',
      '資料來源：註解註解註解',
      '資料整理：一二三 ｜ 設計：一二三',
    ],
    wide: false,
    backdrop: true,
  },
} satisfies Example

export const horizontalExample = {
  src: Papa.unparse([
    { group: '民主進步黨', series: '民進黨', value: 36.2 },
    { group: '中國國民黨', series: '國民黨', value: 34.6 },
    { group: '台灣民眾黨', series: '民眾黨', value: 22.1 },
    { group: '時代力量', series: '時代力量', value: 2.6 },
  ]),
  config: {
    title: '2024 年政黨票得票率',
    seriesColumn: 'series',
    valueColumn: 'value',
    groupColumn: 'group',
    axisLabel: '政黨票得票率',
    valueSuffix: '%',
    orientation: 'horizontal',
    showLegend: false,
    seriesColors: [
      { series: '民進黨', color: '#6ca198' },
      { series: '國民黨', color: '#87a9d4' },
      { series: '民眾黨', color: '#a27db4' },
      { series: '時代力量', color: '#b2b563' },
    ],
    annotations: [
      { value: 2, label: '2% 未來三次可直接提名不分區' },
      { value: 3, label: '3% 可獲政黨補助款' },
      { value: 5, label: '5% 可分配不分區席次' },
    ],
    footnotes: [
      '註：註解註解註解',
      '資料來源：註解註解註解',
      '資料整理：一二三 ｜ 設計：一二三',
    ],
    wide: false,
    backdrop: true,
  },
} satisfies Example

export const stackedHorizontal = {
  src: Papa.unparse([
    { group: '甲組', series: 'A', value: 12 },
    { group: '甲組', series: 'B', value: 8 },
    { group: '甲組', series: 'C', value: 0 },
    { group: '乙組', series: 'A', value: 5 },
    { group: '乙組', series: 'B', value: -4 },
    { group: '乙組', series: 'C', value: -6 },
    { group: '丙組', series: 'A', value: 0 },
    { group: '丙組', series: 'B', value: 0 },
    { group: '丙組', series: 'C', value: 0 },
  ]),
  config: {
    title: '堆疊長條圖：正值、負值與零值',
    mode: 'stacked',
    orientation: 'horizontal',
    groupColumn: 'group',
    seriesColors: [
      { series: 'A', color: '#87a9d4' },
      { series: 'B', color: '#6ca198' },
      { series: 'C', color: '#a27db4' },
    ],
  },
} satisfies Example

export const stackedVertical = {
  ...stackedHorizontal,
  config: { ...stackedHorizontal.config, orientation: 'vertical' },
} satisfies Example

export const groupedStacked = {
  src: Papa.unparse([
    {
      group: '偵審自白減刑',
      label: '台籍',
      series: '獲減刑',
      value: 28,
      total: '45人',
    },
    {
      group: '偵審自白減刑',
      label: '台籍',
      series: '未適用',
      value: 17,
      total: '45人',
    },
    {
      group: '偵審自白減刑',
      label: '外籍',
      series: '獲減刑',
      value: 40,
      total: '104人',
    },
    {
      group: '偵審自白減刑',
      label: '外籍',
      series: '未適用',
      value: 64,
      total: '104人',
    },
    {
      group: '供出上游且查獲',
      label: '台籍',
      series: '獲減刑',
      value: 6,
      total: '45人',
    },
    {
      group: '供出上游且查獲',
      label: '台籍',
      series: '未適用',
      value: 39,
      total: '45人',
    },
    {
      group: '供出上游且查獲',
      label: '外籍',
      series: '獲減刑',
      value: 0,
      total: '104人',
    },
    {
      group: '供出上游且查獲',
      label: '外籍',
      series: '未適用',
      value: 104,
      total: '104人',
    },
  ]),
  config: {
    title: '減刑人數與比例',
    mode: 'stacked-percent',
    orientation: 'horizontal',
    groupColumn: 'group',
    labelColumn: 'label',
    groupGap: 32,
    totalLabelColumn: 'total',
    showTotals: true,
    seriesColors: [
      { series: '獲減刑', color: '#e43438' },
      { series: '未適用', color: '#dedede' },
    ],
  },
} satisfies Example
