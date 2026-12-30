import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { readFileSync } from 'node:fs'

const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).version

// Browsers already treat `localhost` as a secure context over plain HTTP, so
// the desktop server (port 5173) needs no certificate — no browser warning,
// ever, no admin rights required. A phone on the LAN needs HTTPS for camera
// access (barcode scanning), so start.sh also runs a second instance with
// self-signed HTTPS on port 5174 just for that. That one still shows a
// one-time "proceed anyway" warning per device, which we can't avoid without
// requiring admin rights to install a trusted CA (rejected: it can crash
// start.sh entirely on machines without them — see git history).
const https = process.env.LABOOK_HTTPS === '1'

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), ...(https ? [basicSsl()] : [])],
  server: {
    port: https ? 5174 : 5173,
    host: process.env.LABOOK_LAN ? true : 'localhost', // LABOOK_LAN=1: reachable from a phone on the same WiFi. The proxy makes every request look local to the backend, so off by default.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080', // the backend
        changeOrigin: true,
        // The phone instance (LABOOK_LAN) is reached under the LAN address; the backend's cross-site check would
        // refuse every write whose Origin differs from the rewritten Host, so present the page as the backend itself.
        ...(process.env.LABOOK_LAN ? { headers: { origin: 'http://127.0.0.1:8080' } } : {}),
        secure: false,
      }
    }
  }
})