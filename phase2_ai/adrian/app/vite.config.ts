import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [svelte(), tailwindcss()],
  // Relative asset paths, so the built page opens from any folder or host path.
  base: './',
  // The data lives in ../data, next to the pipeline that writes it.
  server: { fs: { allow: ['..'] } },
})
