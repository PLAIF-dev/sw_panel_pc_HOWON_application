import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const outDir = resolve(mode === 'windows-dev' ? 'out-dev' : 'out')

  return {
    main: {
      plugins: [externalizeDepsPlugin()],
      build: {
        outDir: resolve(outDir, 'main'),
        rollupOptions: { input: { index: resolve('src/main/index.ts') } },
      },
    },
    preload: {
      plugins: [externalizeDepsPlugin()],
      build: {
        outDir: resolve(outDir, 'preload'),
        rollupOptions: {
          input: { index: resolve('src/preload/index.ts') },
          output: { format: 'cjs', entryFileNames: '[name].cjs' },
        },
      },
    },
    renderer: {
      root: 'src/renderer',
      plugins: [react()],
      build: {
        outDir: resolve(outDir, 'renderer'),
        rollupOptions: { input: resolve('src/renderer/index.html') },
      },
      // server: {
      //   host: '192.168.7.236',
      // }
    },
  }
})
