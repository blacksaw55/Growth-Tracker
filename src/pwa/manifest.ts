import type { ManifestOptions } from 'vite-plugin-pwa'

/** The web app manifest (written to /manifest.webmanifest by vite.config.ts). */
export const manifest = {
  id: '/',
  name: 'My Growth Tracker',
  short_name: 'Growth Tracker',
  description: 'A 120-day career and fitness improvement tracker that works offline.',
  lang: 'en',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#09090b',
  theme_color: '#09090b',
  categories: ['productivity', 'health', 'education'],
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
} satisfies Partial<ManifestOptions>
