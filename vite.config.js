import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, mode }) => {
  const api = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_BASE_URL?.trim()
  if (!api && mode !== 'test') {
    throw new Error('VITE_API_BASE_URL is not set. Copy .env.example to .env, or set it where you deploy.')
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      // The live API only answers browsers on the web addresses it knows, and localhost isn't one of
      // them. During development the browser asks Vite, and Vite asks the API.
      proxy:
        command === 'serve' && api
          ? { '/api': { target: api.replace(/\/+$/, '').replace(/\/api(\/v1)?$/, ''), changeOrigin: true } }
          : undefined,
    },
  }
})
