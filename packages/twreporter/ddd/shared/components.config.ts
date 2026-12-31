import type { ComponentConfig } from './config/vite.ts'
import { barChartConfigSchema } from './src/components/bar-chart/types.ts'
import { downloadAllGraphicsConfig } from './src/web-components/download-all-graphics/types.ts'
import { fullScreenWrapperConfigSchema } from './src/components/full-screen-wrapper/types.ts'
import { jitterChartConfigSchema } from './src/components/jitter-chart/types.ts'
import { karaokeConfig } from './src/components/karaoke/types.ts'
import { layeredPhotosConfig } from './src/components/layered-photos/types.ts'
import { lineChartConfigSchema } from './src/components/line-chart/types.ts'
import { scatterChartConfigSchema } from './src/components/scatter-chart/types.ts'
import { tableConfigSchema } from './src/components/table/types.ts'

export const components = {
  'jitter-chart': {
    entry: 'src/web-components/jitter-chart/index.ts',
    outputDirectory: 'components/jitter-chart',
    version: 1,
    configSchema: jitterChartConfigSchema,
  },
  'scatter-chart': {
    entry: 'src/web-components/scatter-chart/index.ts',
    outputDirectory: 'components/scatter-chart',
    version: 1,
    configSchema: scatterChartConfigSchema,
  },
  'line-chart': {
    entry: 'src/web-components/line-chart/index.ts',
    outputDirectory: 'components/line-chart',
    version: 1,
    configSchema: lineChartConfigSchema,
  },
  'bar-chart': {
    entry: 'src/web-components/bar-chart/index.ts',
    outputDirectory: 'components/bar-chart',
    version: 1,
    configSchema: barChartConfigSchema,
  },
  table: {
    entry: 'src/web-components/table/index.ts',
    outputDirectory: 'components/table',
    version: 1,
    configSchema: tableConfigSchema,
  },
  'full-screen-wrapper': {
    entry: 'src/web-components/full-screen-wrapper/index.ts',
    outputDirectory: 'components/full-screen-wrapper',
    configSchema: fullScreenWrapperConfigSchema,
  },
  'download-all-graphics': {
    entry: 'src/web-components/download-all-graphics/index.ts',
    outputDirectory: 'components/download-all-graphics',
    ...downloadAllGraphicsConfig,
  },
  karaoke: {
    entry: 'src/web-components/karaoke/index.ts',
    outputDirectory: 'components/karaoke',
    ...karaokeConfig,
  },
  'layered-photos': {
    entry: 'src/web-components/layered-photos/index.ts',
    outputDirectory: 'components/layered-photos',
    ...layeredPhotosConfig,
  },
} satisfies Record<string, ComponentConfig>
