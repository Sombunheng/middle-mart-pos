
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // Listen on the shop network too, so staff phones can open the app
  // (needed for attendance check-in by QR code)
  server: { host: true },
  plugins: [
    react(),
    tailwindcss(),
  ],
})
