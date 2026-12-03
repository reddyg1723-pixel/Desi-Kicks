import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    basicSsl(),
  ],
  server: {
    host: true,
    port: 5176,
    proxy: {
      '/api/nimbuspost': {
        target: 'https://api-v2.nimbuspost.com/v2',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/nimbuspost/, ''),
        secure: false,
      },
      '/api/cashfree-sandbox': {
        target: 'https://sandbox.cashfree.com/pg',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/cashfree-sandbox/, ''),
        secure: false,
      },
      '/api/cashfree': {
        target: 'https://api.cashfree.com/pg',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/cashfree/, ''),
        secure: false,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'vendor-firebase';
          }
          if (
            id.includes('node_modules/react-router-dom') ||
            id.includes('node_modules/react-router') ||
            id.includes('node_modules/@remix-run')
          ) {
            return 'vendor-router';
          }
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
        },
      },
    },
    chunkSizeWarningLimit: 600,
  },
})
