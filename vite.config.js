import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      // Whether to polyfill specific globals.
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
      // Whether to polyfill Node.js built-in modules.
      protocolImports: true,
    }),
  ],
  
  // Enable source maps for debugging
  build: {
    sourcemap: true,
  },
  
  // Configure dev server
  server: {
    sourcemapIgnoreList: false, // Don't hide any source maps
  },
  
  // Force dependencies to be pre-bundled with source maps
  optimizeDeps: {
    esbuildOptions: {
      sourcemap: true,
    },
  },
})