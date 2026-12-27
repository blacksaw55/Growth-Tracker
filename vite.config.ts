import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { manifest } from './src/pwa/manifest.ts'
import pkg from './package.json' with { type: 'json' }
import { isPrivilegedKey } from './src/services/cloud/apiKey.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Everything named VITE_ is shipped to the browser: stop before a secret key is.
  for (const [name, value] of Object.entries(loadEnv(mode, process.cwd(), 'VITE_'))) {
    if (isPrivilegedKey(value)) throw new Error(`${name} holds a secret / service_role key. Use the publishable (or anon) key instead.`)
  }
  return {
    devtools: {
      // Remove this `apply` property to enable devtools for build as well
      apply: 'serve',
    },
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    plugins: [
      vue(),
      tailwindcss(),
      // Only in production builds: the dev server never installs a service worker.
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        injectRegister: null, // src/stores/pwa.ts registers it
        injectManifest: {
          // One classic script. (The default 'es' build uses an option Vite 8 has deprecated.)
          rollupFormat: 'iife',
          // Every route, guide, drill and Chart.js chunk, so pages never opened before work offline too.
          globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        },
        manifest,
      }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        ...Object.fromEntries(['html2canvas', 'dompurify', 'canvg'].map((name) => [name, fileURLToPath(new URL('./src/services/pdf/unused.ts', import.meta.url))])),
      },
    },
  }
})
