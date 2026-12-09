import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  root: fileURLToPath(new URL('./no', import.meta.url)),
  base: './',
  publicDir: false,
  build: { assetsInlineLimit: 65536, modulePreload: { polyfill: false } },
})
