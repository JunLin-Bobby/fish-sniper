import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // 預先處理延遲載入的圖片依賴，避免開發模式第一次選 HEIC 時重載整頁、丟失表單。
  optimizeDeps: { include: ['exifreader', 'heic-to/next'] },
})
