import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Three.js goes in its own file: it's large and rarely changes, so browsers can keep
        // their copy when only the app's own code changes.
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three/ }],
        },
      },
    },
    // Three.js alone is about 600 kB minified (about 215 kB compressed), which is normal for a
    // 3D app and can't be split smaller, so the default 500 kB warning doesn't apply here.
    chunkSizeWarningLimit: 900,
  },
})
