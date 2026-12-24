import {canvasBridge} from './local/bridge.js'
import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import {fileURLToPath} from 'node:url'
export default defineConfig({base:'./',
  server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.private/**','**/.wrangler/**']}},
  build:{outDir:'docs'},plugins:[canvasBridge(),react(),tailwindcss()],resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}}})
