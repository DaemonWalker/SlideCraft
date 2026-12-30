import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { attachmentLimits } from '@slidecraft/core/vite'
import { moduleGraphGuard } from './scripts/module-graph-guard'

export default defineConfig({
  base: './',
  plugins: [attachmentLimits(), vue(), viteSingleFile(), moduleGraphGuard()],
  resolve: {
    dedupe: ['vue', '@lucide/vue'],
  },
  server: {
    host: '0.0.0.0',
    port: 7100,
    strictPort: false,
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
