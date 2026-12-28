import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'API_PROXY_TARGET')
  return {
    plugins: [react()],
    // Cache the stable 3D engine separately from the board and React bindings.
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'three-core', test: /three[\\/]build[\\/]three\.core\.js$/ },
              { name: 'three-renderer', test: /three[\\/]build[\\/]three\.module\.js$/ },
            ],
          },
        },
      },
    },
    server: {
      proxy: {
        '/api': {
          target: env.API_PROXY_TARGET || 'http://127.0.0.1:8080',
          changeOrigin: false,
        },
      },
    },
  }
})
