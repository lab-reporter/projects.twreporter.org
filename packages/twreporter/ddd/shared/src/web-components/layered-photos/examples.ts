import type { LayeredPhotosConfig } from '../../components/layered-photos/types.ts'

const roundabouts =
  'https://projects.twreporter.org/twreporter/ddd/2025-12-roundabouts'
const gongguan = `${roundabouts}/roundabouts/公館圓環/公館圓環`

function accidents(period: '前' | '後', names: string[]) {
  return {
    bases: [
      { src: `${gongguan}_底圖_${period}.png` },
      { src: `${gongguan}_點位_全_${period}.png`, opacity: 0.3 },
    ],
    layers: names.map((name) => ({
      name,
      src: `${gongguan}_點位_${name}_${period}.png`,
      legend: `${roundabouts}/legends/${name}.png`,
    })),
  }
}

const before = accidents('前', [
  '向左側撞',
  '同向直行擦撞',
  '同向左轉擦撞',
  '向右側撞',
])
const after = accidents('後', ['同向擦撞', '追撞', '側撞', '自撞'])

export const outer = {
  variant: 'outer',
  title: '台北公館圓環修改路型前後事故型態',
  showAllLabel: '顯示所有事故',
  groups: [
    { name: '圓環拆除前（2020–2025/09）', ...before },
    {
      name: '圓環拆除後（2025/09/29–11/15）',
      ...after,
      legends: [
        { name: 'A2類：傷亡事故', src: `${roundabouts}/legends/側撞.png` },
        { name: 'A3類：財損', src: `${roundabouts}/legends/A3/側撞.png` },
      ],
    },
  ],
  footnotes: [
    '註1：事故類型經《報導者》將原始資料根據行徑方向與撞擊部位重新對照，請見文中方法論說明。',
    '註2：根據現場事故記錄的方式與標準不同，地圖中的少數事故GPS點位可能有所飄移，並非所有點位皆是碰撞發生當下地點。',
    '註3：拆除後資料區間為2025/09/29至11/15，由於期間較短，因此一併呈現A3類（財損）事故。',
    '資料來源：警政署A1、A2類交通事故資料、台北市政府交通局',
    '資料整理：黃靖緯、林雨佑｜攝影：謝佩穎｜設計：江世民',
  ],
} satisfies LayeredPhotosConfig

const map =
  'https://projects.twreporter.org/twreporter/ddd/2026-12-fishercrew/assets/layered-maps'

export const inner = {
  variant: 'inner',
  title: '東南亞三大跨國毒品走私廊帶',
  groups: [
    {
      bases: [{ src: `${map}/Base.png` }],
      stacked: `${map}/stacked.png`,
      layers: [
        { name: '寮柬西南陸海', src: `${map}/1.png`, color: '#485b73' },
        {
          name: '泰國東北至泰國灣',
          src: `${map}/2.png`,
          color: '#797d45',
        },
        { name: '越南南部海運', src: `${map}/3.png`, color: '#6664aa' },
      ],
    },
  ],
  footnotes: [
    '資料來源：聯合國毒品和犯罪問題辦公室UNODC',
    '資料整理：簡毅慧　｜　設計：江世民',
  ],
  border: false,
  theme: {
    background: '#B8C3CE',
    backgroundHover: '#B8C3CE',
    textPrimary: '#404040',
    footnoteColor: '#404040',
  },
} satisfies LayeredPhotosConfig

const [sameDirection, ...others] = after.layers
export const stacked = {
  title: '公館圓環拆除後事故型態',
  subtitle: '選取「同向擦撞」可單獨查看同向直行擦撞的事故。',
  groups: [
    {
      bases: [after.bases[0]],
      stacked: after.bases[1].src,
      layers: [
        { ...sameDirection, onFocus: `${gongguan}_點位_同向直行擦撞_後.png` },
        ...others,
      ],
    },
  ],
  footnotes: outer.footnotes.slice(2),
} satisfies LayeredPhotosConfig
