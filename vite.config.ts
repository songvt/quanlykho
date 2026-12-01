import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    mode === 'development' && basicSsl(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['warehouse-logo.png'],
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        // Chỉ precache bộ khung cốt lõi (app shell) để tránh tải ngầm ~6.8MB thư viện nặng lúc mới mở app
        globPatterns: [
          'index.html',
          'manifest.webmanifest',
          'warehouse-logo.png',
          'assets/index-*.{js,css}',
          'assets/vendor-*.js',
          'assets/ui-*.js',
          'assets/supabase-*.js',
        ],
        // Các trang và thư viện nặng (exceljs, xlsx, pdf-tools, charts, scanner...) tự động cache ngay khi dùng
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/assets/') && /\.(js|css)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'app-static-chunks',
              expiration: {
                maxEntries: 150,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
            },
          },
          {
            urlPattern: ({ request }) => request.destination === 'image',
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'app-images',
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
            },
          },
        ],
      },
      manifest: {
        name: 'Quản Lý Kho GGS',
        short_name: 'QL Kho',
        description: 'Hệ thống Quản lý Kho GGS',
        theme_color: '#1d4ed8',
        background_color: '#f6f8fb',
        display: 'standalone',
        icons: [
          {
            src: '/warehouse-logo.png',
            sizes: '715x715',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ].filter(Boolean),
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        secure: false,
      }
    }
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor': ['react', 'react-dom', 'react-router-dom', '@reduxjs/toolkit', 'react-redux'],
          'ui': ['@mui/material', '@mui/icons-material', '@emotion/react', '@emotion/styled'],
          'supabase': ['@supabase/supabase-js'],
          'charts': ['recharts'],
          'exceljs': ['exceljs'],
          'xlsx': ['xlsx'],
          'pdf-tools': ['pdf-lib', 'jspdf'],
          'scanner': ['html5-qrcode', 'jsbarcode'],
        }
      }
    }
  }
}))
