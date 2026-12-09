import { app } from './app.js'
import { env } from './config/env.js'
import { logger } from './config/logger.js'
import { prisma } from './config/prisma.js'
import { startAuthCleanup } from './modules/auth/auth-cleanup.js'

// Tiempo máximo para cerrar HTTP y Prisma antes de forzar la salida.
const SHUTDOWN_TIMEOUT_MS = 10_000

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'API escuchando')
})

// Limpieza periódica de sesiones y verificaciones expiradas (null en tests).
const cleanupTimer = startAuthCleanup()

let shuttingDown = false

// Apagado limpio: deja de aceptar peticiones, cierra HTTP y luego Postgres.
function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return
  shuttingDown = true

  logger.info({ signal }, 'Señal recibida: cerrando servidor')
  if (cleanupTimer) clearInterval(cleanupTimer)

  const forceExit = setTimeout(() => {
    logger.error('Cierre forzado: se agotó el tiempo de apagado')
    process.exit(1)
  }, SHUTDOWN_TIMEOUT_MS)
  forceExit.unref()

  server.close((error) => {
    void (async () => {
      if (error) logger.error({ err: error }, 'Error al cerrar HTTP')

      await prisma.$disconnect().catch((disconnectError: unknown) => {
        logger.error({ err: disconnectError }, 'Error al desconectar Prisma')
      })

      clearTimeout(forceExit)
      process.exit(error ? 1 : 0)
    })()
  })

  // Las conexiones keep-alive inactivas no deben retrasar el cierre.
  server.closeIdleConnections()
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => shutdown(signal))
}
