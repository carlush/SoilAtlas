import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'node:fs';
import path from 'node:path';

const pkgJson = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'),
) as { version: string };

export default defineConfig(({ mode }) => {
  const base =
    process.env.VITE_BASE_PATH ||
    (mode === 'pages' || process.env.GITHUB_PAGES === 'true'
      ? '/SoilAtlas/app/'
      : './');

  return {
    base,
    define: {
      __APP_VERSION__: JSON.stringify(pkgJson.version),
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.svg',
          'icon-192.svg',
          'icon-512.svg',
          'apple-touch-icon.svg',
          'assets/qr-code.png',
        ],
        manifest: {
          name: 'Почвовед — Полевой почвенный атлас',
          short_name: 'Почвовед',
          description:
            'Информационная система полевого мониторинга плодородия почв, оценки эрозии USLE и расчёта агрохимических доз',
          theme_color: '#F8F8F6',
          background_color: '#F8F8F6',
          display: 'standalone',
          orientation: 'portrait-primary',
          lang: 'ru',
          icons: [
            {
              src: 'icon-192.svg',
              sizes: '192x192',
              type: 'image/svg+xml',
              purpose: 'any maskable',
            },
            {
              src: 'icon-512.svg',
              sizes: '512x512',
              type: 'image/svg+xml',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'soilatlas-fonts-v1',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/(?:server\.arcgisonline\.com|tile\.opentopomap\.org|tile\.openstreetmap\.org|.*\.tile\.opentopomap\.org)\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'soilatlas-map-tiles-v1',
                expiration: {
                  maxEntries: 250,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: mode === 'development',
        },
      }),
    ],
    optimizeDeps: {
      entries: ['index.html'],
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    build: {
      target: 'es2020',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom', 'framer-motion', 'dexie', 'dexie-react-hooks'],
            geo: ['leaflet'],
            charts: ['recharts'],
            export: ['xlsx'],
            tfjs: ['@tensorflow/tfjs', '@tensorflow-models/mobilenet'],
          },
        },
      },
    },
  };
});
