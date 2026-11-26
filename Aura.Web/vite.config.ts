import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Dev only: forward API calls to a running Aura.Api (override with VITE_DEV_API).
  server: {
    proxy: { '/api': process.env.VITE_DEV_API ?? 'http://localhost:5100' },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
