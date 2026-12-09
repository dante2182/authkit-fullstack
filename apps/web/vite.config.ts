import { fileURLToPath, URL } from 'node:url'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

/**
 * `VITE_API_URL` se inyecta en el bundle, así que sin ella la app arranca con
 * `undefined` como base de la API y todas las peticiones fallan en producción.
 * Mejor romper el build con un mensaje claro que publicar un SPA roto.
 */
function assertApiUrl(value: string | undefined): void {
  const raw = value?.trim()
  if (!raw) {
    throw new Error(
      'Falta VITE_API_URL. Copia apps/web/.env.example a apps/web/.env o defínela en el entorno del build.',
    )
  }

  // Ruta relativa al mismo origen (p. ej. `/api`): válida para la topología
  // recomendada, donde el proxy sirve web y API bajo el mismo dominio.
  if (raw.startsWith('/') && !raw.startsWith('//')) return

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error(`VITE_API_URL no es una URL válida: ${raw}`)
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`VITE_API_URL debe usar http o https: ${raw}`)
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootDir, 'VITE_')
  assertApiUrl(env.VITE_API_URL)

  return {
    plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
