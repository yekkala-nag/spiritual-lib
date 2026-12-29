import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"
import { VitePWA } from "vite-plugin-pwa"

function inspectPlugin(isDev: boolean): Plugin[] {
  if (!isDev) return []
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { inspectAttr } = require('kimi-plugin-inspect-react')
    return inspectAttr ? [inspectAttr()] : []
  } catch {
    return []
  }
}

export default defineConfig(({ command }) => {
  const isDev = command === 'serve'

  return {
    base: './',
    plugins: [
      react(),
      VitePWA({
        registerType: "prompt",
        injectRegister: false, // registered explicitly in main.tsx (update prompt)
        includeAssets: ["icons/favicon-32.png", "icons/apple-touch-icon.png"],
        manifest: {
          name: "Spiritual Library",
          short_name: "Spiritual Library",
          description:
            "A curated digital library of spiritual and theosophical texts. Read, track progress, and explore ageless wisdom teachings.",
          theme_color: "#0B0B0C",
          background_color: "#0B0B0C",
          display: "standalone",
          orientation: "portrait-primary",
          scope: "./",
          start_url: "./",
          icons: [
            { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
            { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        },
        workbox: {
          // App shell only: built JS/CSS + index.html + icons/manifest.
          // Book HTMLs/PDFs (some >10 MB) in public/ are runtime-cached below
          // on first open — never precached.
          globPatterns: ["index.html", "assets/**/*.{js,css}", "icons/**/*.png", "manifest.webmanifest"],
          // SPA fallback must NOT swallow book readers (static HTML in public/) or preview JSON.
          navigateFallback: "index.html",
          navigateFallbackDenylist: [/\.html(?:[?#]|$)/, /\.pdf(?:[?#]|$)/, /\/assets\//, /\/previews\//, /notes-index\.json(?:[?#]|$)/],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              // Book readers + notes index + previews: network-first so updates land fast,
              // cached copy serves fully offline.
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin &&
                (url.pathname.endsWith(".html") ||
                  url.pathname.endsWith(".pdf") ||
                  url.pathname.endsWith(".css") ||
                  url.pathname.includes("/assets/") ||
                  url.pathname.includes("/previews/") ||
                  url.pathname.endsWith("notes-index.json")),
              handler: "NetworkFirst",
              options: {
                cacheName: "spiritual-library-books",
                networkTimeoutSeconds: 8,
                expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Images (book plates, covers): cache-first.
              urlPattern: ({ request, sameOrigin }) =>
                sameOrigin && request.destination === "image",
              handler: "CacheFirst",
              options: {
                cacheName: "spiritual-library-images",
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 90 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Web fonts: stylesheet revalidates, font files are immutable.
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: "StaleWhileRevalidate",
              options: { cacheName: "spiritual-library-font-styles" },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "spiritual-library-fonts",
                expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            // Supabase REST/auth deliberately NOT cached — live data must stay live.
          ],
        },
        devOptions: { enabled: false },
      }),
      ...inspectPlugin(isDev),
    ],
    server: {
      port: 3000,
      host: true,
    },
    preview: {
      port: 3000,
      host: true,
    },
    build: {
      target: 'es2020',
      sourcemap: false,
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react/') || id.includes('react-dom/') || id.includes('react-router/')) {
                return 'vendor-react'
              }
              if (id.includes('@radix-ui') || id.includes('cmdk') || id.includes('vaul')) {
                return 'vendor-ui'
              }
              if (id.includes('lucide-react')) {
                return 'vendor-icons'
              }
              if (id.includes('@supabase')) {
                return 'vendor-supabase'
              }
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  }
})
