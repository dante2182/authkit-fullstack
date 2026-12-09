import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import type { Express } from 'express'

const API_PREFIX = '/api'
const HEALTH_PREFIX = '/health'

// Funciona igual con tsx (src/shared/middlewares) y compilado (dist/shared/middlewares):
// en ambos casos este archivo cuelga de apps/api/{src,dist}/shared/middlewares, así que
// cuatro niveles arriba está apps/ y el build de la web en apps/web/dist.
export function defaultWebDistDir(): string {
  return fileURLToPath(new URL('../../../../web/dist', import.meta.url))
}

function isApiPath(pathname: string): boolean {
  return pathname === API_PREFIX || pathname.startsWith(`${API_PREFIX}/`)
}

function isHealthPath(pathname: string): boolean {
  return pathname === HEALTH_PREFIX || pathname.startsWith(`${HEALTH_PREFIX}/`)
}

// Sirve el build de apps/web desde la propia API. Es un modo opcional: por
// defecto la web se publica como estático y este archivo no se monta.
export function mountWebApp(app: Express, distDir: string): void {
  const indexFile = path.join(distDir, 'index.html')

  if (!existsSync(indexFile)) {
    throw new Error(
      `SERVE_WEB=true pero no existe ${indexFile}: genera el build con \`pnpm --filter web build\``,
    )
  }

  // Assets con hash en el nombre: si cambia el contenido, cambia el nombre, así
  // que se pueden cachear para siempre.
  app.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), {
      index: false,
      immutable: true,
      maxAge: '1y',
    }),
  )

  // Resto de estáticos (favicon.svg, etc.). Sin cache: no llevan hash en el nombre.
  app.use(
    express.static(distDir, {
      index: false,
      maxAge: 0,
      setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache')
      },
    }),
  )

  // Fallback del SPA: cualquier GET/HEAD que acepte HTML vuelve a index.html.
  // Nunca se aplica a /api ni /health: esas rutas conservan sus 404 JSON.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    if (isApiPath(req.path) || isHealthPath(req.path)) return next()
    if (!req.accepts('html')) return next()

    // El HTML no se cachea: es lo que enlaza cada build con sus assets con hash.
    res.setHeader('Cache-Control', 'no-cache')
    res.sendFile(indexFile)
  })
}
