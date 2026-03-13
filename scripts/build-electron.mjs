import { build } from 'esbuild'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const sharedConfig = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: true,
  external: ['electron', 'canvas', 'pdfjs-dist', 'pdfjs-dist/*'],
  alias: {
    '@shared': path.resolve(root, 'electron/shared'),
  },
}

await Promise.all([
  build({
    ...sharedConfig,
    entryPoints: [path.resolve(root, 'electron/main/index.ts')],
    outdir: path.resolve(root, 'dist/main'),
  }),
  build({
    ...sharedConfig,
    entryPoints: [path.resolve(root, 'electron/preload/index.ts')],
    outdir: path.resolve(root, 'dist/preload'),
  }),
])

console.log('Electron main & preload built successfully.')
