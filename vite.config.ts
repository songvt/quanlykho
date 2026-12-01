import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    mode === 'development' && !process.env.NO_SSL && basicSsl(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['warehouse-logo.png'],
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
          'exceljs': ['exceljs'],
          'common-utils': ['file-saver', 'html5-qrcode']
        }
      }
    }
  }
}))
