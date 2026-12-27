import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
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
    plugins: [vue(), tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
