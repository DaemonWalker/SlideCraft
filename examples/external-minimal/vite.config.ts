import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { attachmentLimits } from '@slidecraft/core/vite'
import { moduleGraphGuard } from '@slidecraft/qa/module-graph'

export default defineConfig({
  base: './',
  plugins: [attachmentLimits(), vue(), viteSingleFile(), moduleGraphGuard()],
  resolve: {
    // Required for source-distributed @slidecraft/core (and local file: links):
    // guarantees all packages share this project's single Vue runtime.
    dedupe: ['vue'],
  },
  build: {
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
})
