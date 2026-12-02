import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Menyajikan /api dari folder server/ saat `npm run dev` dan `npm run preview`,
 * sama seperti Vercel Function di production (tanpa perlu Vercel CLI).
 */
function apiPlugin() {
  const mount = (server, load) => {
    server.middlewares.use('/api', async (req, res) => {
      const { default: handler } = await load()
      await handler(req, res)
    })
  }
  return {
    name: 'senaflow-api',
    configureServer(server) {
      // ssrLoadModule memuat ulang kode server setiap kali file berubah.
      mount(server, () => server.ssrLoadModule('/server/handler.js'))
    },
    configurePreviewServer(server) {
      mount(server, () => import('./server/handler.js'))
    },
  }
}

export default defineConfig(({ mode }) => {
  // Variabel server (DATABASE_URL, SESSION_SECRET, ...) untuk middleware /api.
  Object.assign(process.env, { ...loadEnv(mode, process.cwd(), ''), ...process.env })
  return {
    plugins: [
      react({
        babel: {
          configFile: false,
          babelrc: false,
        },
      }),
      apiPlugin(),
    ],
  }
})
