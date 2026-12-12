import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages 網址是 https://<帳號>.github.io/expense-tracker/，所以 base 要設成 repo 名稱
export default defineConfig({
  base: '/expense-tracker/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon-v2.png', 'icon-v2.svg'],
      manifest: {
        name: '我的記帳本',
        short_name: '記帳',
        description: '個人記帳 App，支援 iOS 捷徑自動記帳',
        lang: 'zh-Hant-TW',
        theme_color: '#EFE1DC',
        background_color: '#EFE1DC',
        display: 'standalone',
        start_url: '.',
        icons: [
          { src: 'icon-v2-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-v2-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-v2-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
