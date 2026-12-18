import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Relative base keeps the build working on GitHub Pages project sites.
export default defineConfig({
  base: './',
  plugins: [vue()],
})
