import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Same headers as in vercel.json, for the dev and preview servers: they let the voice worker use several processor cores.
const isolateVoice = (server) => void server.middlewares.use((req, res, next) => {
  if (/^\/voice-frame\.html|tts-worker/.test(req.url)) res.setHeader("Document-Isolation-Policy", "isolate-and-require-corp");
  next();
});

export default defineConfig({
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
  worker: { format: "es" }, // the voice worker (src/tts-worker.js) is a module
  plugins: [
    { name: "isolate-voice", configureServer: isolateVoice, configurePreviewServer: isolateVoice },
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg"],
      manifest: {
        name: "Wortschatz 4034",
        short_name: "Wortschatz",
        description: "10 German words a day from the frequency dictionary.",
        lang: "de",
        theme_color: "#18181b",
        background_color: "#f7f7f5",
        display: "standalone",
        orientation: "any", // rotate freely on tablets and phones (some launchers lock PWAs without this)
        start_url: "/",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2}"],
        importScripts: ["push-sw.js"], // daily reminder: push + notificationclick handlers
        navigateFallbackDenylist: [/^\/api\//, /^\/__\//],
        runtimeCaching: [
          { urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//, handler: "StaleWhileRevalidate", options: { cacheName: "fonts" } },
          { urlPattern: /^https:\/\/upload\.wikimedia\.org\//, handler: "CacheFirst", options: { cacheName: "wiki-img", expiration: { maxEntries: 400 } } },
        ],
      },
    }),
  ],
});
