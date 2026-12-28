const chart = {
  'chart-earth-1': '#f1e7df',
  'chart-patina-1': '#dee7de',
  'chart-mint-1': '#d5e7de',
  'chart-purple-1': '#ebddf0',
  'chart-olive-1': '#e7e9d0',
  'chart-indigo-1': '#dfdff1',
  'chart-red-1': '#f5e0e1',
  'chart-blue-1': '#dae6ed',
  'chart-gray-1': '#e8e3e3',
  'chart-earth-2': '#f0d5be',
  'chart-patina-2': '#c7d1c7',
  'chart-mint-2': '#acd0c6',
  'chart-purple-2': '#d0b6d9',
  'chart-olive-2': '#d7d99a',
  'chart-indigo-2': '#c9c9ed',
  'chart-red-2': '#f5bfc4',
  'chart-blue-2': '#bed4ea',
  'chart-gray-2': '#d1cdcd',
  'chart-earth-3': '#d4a96e',
  'chart-patina-3': '#8ea197',
  'chart-mint-3': '#6ca198',
  'chart-purple-3': '#a27db4',
  'chart-olive-3': '#b2b563',
  'chart-indigo-3': '#8c8dd4',
  'chart-red-3': '#e27e85',
  'chart-blue-3': '#87a9d4',
  'chart-gray-3': '#aaa5a5',
  'chart-earth-4': '#9c7546',
  'chart-patina-4': '#5d6f6e',
  'chart-mint-4': '#506e69',
  'chart-purple-4': '#77518a',
  'chart-olive-4': '#797d45',
  'chart-indigo-4': '#6664aa',
  'chart-red-4': '#a15354',
  'chart-blue-4': '#517399',
  'chart-gray-4': '#6b6868',
  'chart-earth-5': '#7b532d',
  'chart-patina-5': '#424f4f',
  'chart-mint-5': '#304a47',
  'chart-purple-5': '#614766',
  'chart-olive-5': '#5e5e36',
  'chart-indigo-5': '#463e72',
  'chart-red-5': '#69393c',
  'chart-blue-5': '#384a62',
  'chart-gray-5': '#464242',
} as const

const brand = {
  'brand-faded': '#f4c6c6',
  'brand-pastel': '#f76977',
  'brand-main': '#f80b28',
  'brand-heavy': '#c40d23',
  'brand-dark': '#9b051e',
  'supportive-faded': '#f0d5be',
  'supportive-pastel': '#e3be98',
  'supportive-main': '#c09662',
  'supportive-heavy': '#9f7544',
  'supportive-dark': '#7a522c',
  'podcast-faded': '#c4f2dc',
  'podcast-pastel': '#99ecc9',
  'podcast-main': '#6ee5b5',
  'podcast-heavy': '#3c927a',
  'podcast-dark': '#0e3532',
  'photography-faded': '#abdef4',
  'photography-pastel': '#6d9be0',
  'photography-main': '#2f58cc',
  'photography-heavy': '#143071',
  'photography-dark': '#052142',
  'kids-red': '#ff5d74',
  'kids-yellow': '#ffbd00',
  'kids-blue': '#27b3f5',
} as const

const neutral = {
  'neutral-white': '#ffffff',
  'neutral-gray-50': '#fafafa',
  'neutral-gray-100': '#f1f1f1',
  'neutral-gray-200': '#e2e2e2',
  'neutral-gray-300': '#cdcdcd',
  'neutral-gray-400': '#bbbbbb',
  'neutral-gray-500': '#9c9c9c',
  'neutral-gray-600': '#808080',
  'neutral-gray-700': '#666666',
  'neutral-gray-800': '#404040',
  'neutral-gray-900': '#262626',
  'neutral-black': '#000000',
} as const

export const colorPresets = [
  { title: '圖表', columns: 9, colors: Object.entries(chart) },
  { title: '品牌', columns: 5, colors: Object.entries(brand) },
  { title: '灰階', columns: 6, colors: Object.entries(neutral) },
]

export const theme = {
  background: neutral['neutral-white'],
  backgroundHover: neutral['neutral-gray-100'],
  textPrimary: neutral['neutral-gray-900'],
  textSecondary: neutral['neutral-gray-700'],
  textMuted: neutral['neutral-gray-400'],
  textSubtle: neutral['neutral-gray-300'],
  textError: brand['brand-dark'],
  footnoteColor: neutral['neutral-gray-600'],
} as const

export type ThemeOverrides = Partial<Record<keyof typeof theme, string>>

export function themeToStyle(tokens?: ThemeOverrides) {
  if (!tokens) return undefined
  const declarations: string[] = []
  for (const [name, value] of Object.entries(tokens)) {
    if (value === undefined) continue
    declarations.push(
      `--ddd-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}: ${value}`,
    )
  }
  return declarations.length ? declarations.join('; ') : undefined
}
