import path from 'node:path'
import cors from 'cors'
import express from 'express'
import type { Express } from 'express'
import helmet from 'helmet'
import { toNodeHandler } from 'better-auth/node'
import { auth } from './config/auth.js'
import { corsOptions } from './config/cors.js'
import { env } from './config/env.js'
import {
  adminRateLimit,
  authRateLimit,
  sensitiveEmailRateLimit,
  sensitiveIpRateLimit,
  sensitiveNewEmailRateLimit,
  usersRateLimit,
} from './config/rate-limit.js'
import { parseTrustProxy } from './config/trust-proxy.js'
import { healthRouter } from './modules/health/health.routes.js'
import { router } from './routes/index.js'
import { errorHandler } from './shared/errors/error-handler.js'
import { noStore } from './shared/middlewares/no-store.js'
import { notFoundHandler } from './shared/middlewares/not-found.js'
import { requestLogger } from './shared/middlewares/request-logger.js'
import { defaultWebDistDir, mountWebApp } from './shared/middlewares/serve-web.js'

export const trustProxy = parseTrustProxy(env.TRUST_PROXY)

export const app: Express = express()

// Necesario para que req.ip y el rate limit usen la IP real tras el proxy.
app.set('trust proxy', trustProxy)
app.disable('x-powered-by')

// `upgrade-insecure-requests` viaja por defecto; en desarrollo local (http) Safari
// subiría la petición a https y rompería la SPA servida por la API. En producción
// se mantiene para forzar HTTPS.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'upgrade-insecure-requests': env.NODE_ENV === 'production' ? [] : null,
      },
    },
  }),
)
app.use(requestLogger)
app.use(cors(corsOptions))

// Ninguna respuesta de /api debe cachearse: puede contener datos de sesión.
app.use('/api', noStore)

// Fija el callback de los enlaces: sin esto un callbackURL manipulado redirige fuera del sitio.
function forceCallbackURL(callbackURL: string) {
  return (req: express.Request, _res: express.Response, next: express.NextFunction): void => {
    if (req.method !== 'GET') {
      next()
      return
    }

    const [pathname, search = ''] = req.url.split('?')
    const params = new URLSearchParams(search)
    params.set('callbackURL', callbackURL)
    req.url = `${pathname}?${params.toString()}`
    next()
  }
}

app.use('/api/auth/verify-email', forceCallbackURL(`${env.CORS_ORIGIN[0]}/verify-email`))
app.use('/api/auth/reset-password', forceCallbackURL(`${env.CORS_ORIGIN[0]}/reset-password`))

// Better-Auth nativo: debe montarse ANTES de express.json() o el parser consume el body crudo.
app.use('/api/auth', authRateLimit)
// El límite por email necesita el body; better-call reutiliza req.body, así que el handler nativo sigue viendo el mismo JSON.
const parseSensitiveBody = express.json()
app.use(
  '/api/auth/request-password-reset',
  parseSensitiveBody,
  sensitiveIpRateLimit,
  sensitiveEmailRateLimit,
)
app.use(
  '/api/auth/reset-password',
  parseSensitiveBody,
  sensitiveIpRateLimit,
  sensitiveEmailRateLimit,
)
app.use(
  '/api/auth/send-verification-email',
  parseSensitiveBody,
  sensitiveIpRateLimit,
  sensitiveEmailRateLimit,
)
// change-email limita por newEmail: un email de señuelo en el body no mueve el cubo.
app.use(
  '/api/auth/change-email',
  parseSensitiveBody,
  sensitiveIpRateLimit,
  sensitiveNewEmailRateLimit,
)
app.all('/api/auth/*splat', toNodeHandler(auth))

app.use(express.json())

// Sonda de infraestructura fuera de /api: el balanceador no debe depender del prefijo público.
app.use('/health', healthRouter)

// Límite general antes del router para contar también las peticiones sin sesión.
app.use('/api/users', usersRateLimit)
app.use('/api/admin', adminRateLimit)

app.use('/api', router)

// Modo opcional de una sola unidad desplegable: la API sirve también la SPA.
// Apagado por defecto; la web se publica como estático en cualquier hosting.
if (env.SERVE_WEB) {
  mountWebApp(app, env.WEB_DIST_DIR ? path.resolve(env.WEB_DIST_DIR) : defaultWebDistDir())
}

app.use(notFoundHandler)
app.use(errorHandler)
