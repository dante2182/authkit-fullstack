import pino from 'pino'
import { env } from './env.js'

// Nunca deben llegar a un log: la cookie de sesión y el bearer token viajan en
// cabeceras, y cualquier objeto de dominio puede arrastrar credenciales en claro.
// Se cubre la raíz y un nivel de anidación: más profundidad no la produce este API.
export const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  'password',
  'currentPassword',
  'newPassword',
  'token',
  '*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.token',
]

// pino-pretty corre en un worker thread y es solo para la terminal: en producción
// el JSON crudo es lo que consumen los agregadores y la dependencia ni se instala
// con `--prod`. En test el nivel es `silent`, así que tampoco se usa.
const transport =
  env.NODE_ENV === 'development'
    ? {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'HH:MM:ss.l', ignore: 'pid,hostname' },
      }
    : undefined

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: { paths: REDACT_PATHS, censor: '[redacted]' },
  ...(transport ? { transport } : {}),
})
