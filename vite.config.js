import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    // O pacote da tela Modelo 3D (web-ifc + three.js) tem ~4 MB e só baixa quando a tela
    // abre. O resto do app fica abaixo de 300 KB. Se outro pacote passar de 500 KB, é aviso de verdade.
    chunkSizeWarningLimit: 4500,
  },
})
