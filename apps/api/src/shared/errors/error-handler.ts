import { APIError } from 'better-auth/api'
import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import { logger } from '../../config/logger.js'
import { AppError } from './app-error.js'

const CLIENT_ERROR_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
}

const CLIENT_ERROR_MESSAGES: Record<number, string> = {
  400: 'Solicitud inválida',
  413: 'Cuerpo de la petición demasiado grande',
  415: 'Tipo de contenido no soportado',
}

function isClientHttpError(err: unknown): err is { status: number } {
  if (typeof err !== 'object' || err === null || !('status' in err)) return false
  const status = (err as { status: unknown }).status
  return typeof status === 'number' && status >= 400 && status < 500
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    })
    return
  }

  if (err instanceof ZodError) {
    res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Datos inválidos',
        details: err.issues,
      },
    })
    return
  }

  if (err instanceof APIError) {
    res.status(err.statusCode).json({
      error: {
        code: err.body?.code ?? 'AUTH_ERROR',
        message: err.body?.message ?? 'Error de autenticación',
      },
    })
    return
  }

  // Errores de cliente de Express (JSON malformado, payload grande, etc.).
  if (isClientHttpError(err)) {
    res.status(err.status).json({
      error: {
        code: CLIENT_ERROR_CODES[err.status] ?? 'CLIENT_ERROR',
        message: CLIENT_ERROR_MESSAGES[err.status] ?? 'Solicitud inválida',
      },
    })
    return
  }

  // Log estructurado con el `requestId` de la petición: es la única línea que
  // permite cruzar el error con el resto de logs de esa request. El fallback evita
  // que el error handler reviente si se monta sin el middleware de logging.
  const log = req.log ?? logger
  log.error({ err }, 'unhandled-error')
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' },
  })
}
