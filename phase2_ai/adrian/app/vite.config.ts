import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { createReadStream, existsSync } from 'node:fs'
import { join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const privateDir = fileURLToPath(new URL('../data/private', import.meta.url))

// Serves the local Phase I token files at /private/ in dev only, so a build never contains them.
const privateTokens: Plugin = {
  name: 'private-tokens',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/private', (req, res, next) => {
      const file = normalize(join(privateDir, decodeURIComponent((req.url ?? '').split('?')[0] ?? '')))
      if (!file.startsWith(privateDir) || !existsSync(file)) return next()
      res.setHeader('Content-Type', 'application/json')
      createReadStream(file).pipe(res)
    })
  },
}

export default defineConfig({
  plugins: [svelte(), tailwindcss(), privateTokens],
  // Relative asset paths, so the built page opens from any folder or host path.
  base: './',
  // The data lives in ../data, next to the pipeline that writes it.
  server: { fs: { allow: ['..'] } },
})
