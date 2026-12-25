// nuxt-module-build builds src/module.ts and src/runtime. This adds a source
// map to each runtime file, as the bundled entries have one.
import { withRuntimeSourceMaps } from './scripts/runtime-sourcemaps.mjs'

export default withRuntimeSourceMaps()
