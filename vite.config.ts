import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

/** Writes dist/sw.js with a list of every built file, so the app works fully offline. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const hash = createHash('sha256')
      const files = ['/']
      for (const [name, output] of Object.entries(bundle)) {
        hash.update(name).update(output.type === 'chunk' ? output.code : output.source)
        if (name !== 'index.html') files.push(`/${name}`)
      }
      for (const name of readdirSync('public')) {
        hash.update(name).update(readFileSync(`public/${name}`))
        files.push(`/${name}`)
      }
      const template = readFileSync('src/sw.template.js', 'utf8')
      hash.update(template)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files)),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  test: { include: ['tests/**/*.test.ts'] },
})
