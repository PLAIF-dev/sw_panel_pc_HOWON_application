import manifest from '../package.json' with { type: 'json' }

const { build } = manifest
const productName = 'PLAIF Dev'

export default {
  ...build,
  appId: `${build.appId}.dev`,
  productName,
  directories: { ...build.directories, output: 'release/windows-dev' },
  files: ['out-dev/**/*'],
  extraMetadata: { ...build.extraMetadata, main: './out-dev/main/index.js', productName },
}
