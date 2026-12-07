import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      manifestFilename: 'manifest.webmanifest',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'メシトク｜買い物お得電卓から在庫・栄養・レシピまで一本化',
        short_name: 'メシトク',
        description:
          '買い物・在庫・栄養・レシピを一本化。100gお得計算機＆マイ底値帳、家の在庫台帳＆買い物リスト、3秒献立ガチャ、7角栄養グラフ＆塩分メーターがオフラインでも使えるWebアプリ',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#fafaf8',
        theme_color: '#165b3d',
        orientation: 'portrait-primary',
        lang: 'ja',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        // アプリ本体の静的アセット一式を重複なくプリキャッシュ（アイコン・manifestはmanifest設定から自動登録）
        globPatterns: ['**/*.{js,css,html}'],
        globIgnores: ['**/ogp.jpg', '**/ogp.png'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: '/index.html',
        // 外部レシピサイト等はクロスオリジンのためキャッシュ対象外（runtimeCaching未設定により常に通常遷移）
      },
    }),
  ],
});
