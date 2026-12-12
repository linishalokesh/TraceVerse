import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // XYFlow uses the compiler cache supplied by React 19.
  resolve: { alias: { 'react-compiler-runtime': 'react/compiler-runtime' } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'flow', test: /node_modules[\\/]@xyflow[\\/]/ },
            { name: 'analysis', test: /node_modules[\\/](@lezer|jszip)[\\/]/ },
            { name: 'three-core', test: /three\.core/ },
            { name: 'three-renderer', test: /three\.module/ },
          ],
        },
      },
    },
  },
})
