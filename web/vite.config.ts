import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { previewPlugin } from './preview'

export default defineConfig(({ mode, command }) => {
  const demo =
    command === 'serve' &&
    (process.env.VITE_DEMO_MODE ??
      loadEnv(mode, process.cwd()).VITE_DEMO_MODE ??
      (mode === 'preview' ? 'preview' : '')) === 'preview'
  const host = '127.0.0.1'
  return {
    plugins: [react(), demo && previewPlugin()],
    define: { 'import.meta.env.VITE_DEMO_MODE': JSON.stringify(demo ? 'preview' : '') },
    server: {
      host,
      port: 5173,
      strictPort: true,
      cors: false,
      proxy: demo ? undefined : { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: false } },
    },
    preview: { host, port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:8000' } },
  }
})
