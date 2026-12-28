import './FullScreenWrapper.wc.svelte'
import schemaUrl from '../../../dist/components/full-screen-wrapper/full-screen-wrapper.schema.json?url&no-inline'

export { schemaUrl }
export { createWrapperController } from '../../components/full-screen-wrapper/controller.svelte.ts'
export type { WrapperController } from '../../components/full-screen-wrapper/controller.svelte.ts'
export {
  createConnection,
  fullScreenWrapperRpcChannel,
} from '../../components/full-screen-wrapper/rpc.ts'
export type { WrapperApi } from '../../components/full-screen-wrapper/rpc.ts'
