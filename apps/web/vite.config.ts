import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/react-router')
            ) {
              return 'react-vendor';
            }
            if (id.includes('/@supabase/')) {
              return 'supabase-vendor';
            }
            if (id.includes('/@tanstack/')) {
              return 'query-vendor';
            }
            if (id.includes('/lucide-react/')) {
              return 'icons-vendor';
            }
          }
          return undefined;
        },
      },
    },
  },
});
