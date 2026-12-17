import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The browser refuses to contact any other site, so a plan can't leave the device.
const policy = "default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'"

const contentPolicy: Plugin = {
  name: 'content-policy',
  apply: 'build', // the dev server needs inline scripts
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
  ],
}

export default defineConfig({
  base: '/PlanFlow/',
  build: { license: { fileName: 'licences/libraries.md' } }, // the libraries ask to be credited in every copy
  plugins: [
    react(),
    contentPolicy,
    VitePWA({
      registerType: 'prompt', // an automatic reload could throw away unfinished work
      manifest: {
        name: 'PlanFlow',
        short_name: 'PlanFlow',
        description: 'Turn a floor plan into a 3D house you can walk through, on your own device.',
        lang: 'en',
        display: 'standalone',
        background_color: '#EDF0EF',
        theme_color: '#FFFFFF',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2,glb}'] },
    }),
  ],
})
