import { randomUUID } from 'node:crypto'
import type { RequestHandler } from 'express'
import type { Logger } from 'pino'
import { pinoHttp } from 'pino-http'
import { env } from '../../config/env.js'
import { logger as rootLogger } from '../../config/logger.js'

// Un id por petición, reutilizado si un proxy ya lo mandó, para poder cruzar logs.
const UNSAFE_CHARS = /[^A-Za-z0-9_-]/g
const MAX_LENGTH = 128

// La sonda de infraestructura se consulta cada pocos segundos: registrarla es ruido.
const HEALTH_PATH = '/health'

function sanitizeIncomingId(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value
  const clean = raw?.slice(0, MAX_LENGTH).replace(UNSAFE_CHARS, '')
  return clean ? clean : undefined
}

export type RequestLoggerOptions = {
  accessLog?: boolean
  logger?: Logger
}

export function createRequestLogger(options: RequestLoggerOptions = {}): RequestHandler {
  const { accessLog = env.ACCESS_LOG_ENABLED, logger = rootLogger } = options

  return pinoHttp({
    logger,

    genReqId(req, res) {
      const id = sanitizeIncomingId(req.headers['x-request-id']) ?? randomUUID()
      res.setHeader('x-request-id', id)
      return id
    },

    // `req.headers` completo arrastraría cookies y user-agent a cada línea. Además,
    // `url` con query filtraría tokens (`verify-email?token=`): se corta en `?`.
    // De la respuesta solo interesa el estado: volcar sus cabeceras multiplica por
    // veinte el tamaño de cada línea sin aportar nada.
    serializers: {
      req(raw) {
        return {
          id: raw.id,
          method: raw.method,
          url: raw.url?.split('?')[0],
          remoteAddress: raw.remoteAddress,
        }
      },
      res(raw) {
        return { statusCode: raw.statusCode }
      },
    },

    // Mismo interruptor de antes: `x-request-id` se emite siempre, la línea es opcional.
    autoLogging: accessLog ? { ignore: (req) => req.url?.split('?')[0] === HEALTH_PATH } : false,

    customLogLevel(_req, res, error) {
      if (error || res.statusCode >= 500) return 'error'
      if (res.statusCode >= 400) return 'warn'
      return 'info'
    },
  })
}

export const requestLogger: RequestHandler = createRequestLogger()
