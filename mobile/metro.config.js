// Share the web app's src/ instead of copying it. One copy of planNight,
// actives, expiry and the data hooks — which is the whole point, given this
// codebase has had the same logic drift between two copies seven times.
const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')
const { withNativeWind } = require('nativewind/metro')

const projectRoot = __dirname
const repoRoot = path.resolve(projectRoot, '..')

const config = getDefaultConfig(projectRoot)

// Metro only watches the project folder by default; add the shared source.
config.watchFolders = [path.resolve(repoRoot, 'src')]
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(repoRoot, 'node_modules'),
]

// src/lib/supabase.js is Vite-only: import.meta.env and window.location.
// Every shared import of it resolves to the React Native client instead,
// so no web file has to change.
const webSupabase = path.resolve(repoRoot, 'src', 'lib', 'supabase.js')
const nativeSupabase = path.resolve(projectRoot, 'src', 'supabase.js')

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolved = context.resolveRequest(context, moduleName, platform)
  if (resolved && resolved.filePath === webSupabase) {
    return { type: 'sourceFile', filePath: nativeSupabase }
  }
  return resolved
}

module.exports = withNativeWind(config, { input: './global.css' })
