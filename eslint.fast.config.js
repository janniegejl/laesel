// Used by the hook that runs after every edit. The same rules, except those that need types.
import { createConfig } from './eslint/config.js'

export default createConfig({ typed: false })
