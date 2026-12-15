import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// base 必须为 './'，否则打包后 Electron 通过 file:// 加载会找不到资源
export default defineConfig({
  plugins: [vue()],
  base: './',
  build: {
    // 与 Electron 22 内置的 Chromium 108 对齐，避免多余的兼容转换
    target: 'chrome108',
    outDir: 'dist'
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true
  }
})
