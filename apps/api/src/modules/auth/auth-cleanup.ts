import { env } from '../../config/env.js'
import { logger } from '../../config/logger.js'
import { prisma } from '../../config/prisma.js'

const MINUTE_MS = 60_000

// better-auth no purga filas caducadas: sin esto, `session` y `verification`
// crecen sin límite.
export async function deleteExpiredSessions(): Promise<number> {
  const { count } = await prisma.session.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  })
  return count
}

// Tokens de reset de contraseña y borrado de cuenta: caducan por tiempo y no
// siempre se consumen, así que sus filas quedarían para siempre.
export async function deleteExpiredVerifications(): Promise<number> {
  const { count } = await prisma.verification.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  })
  return count
}

async function runCleanup(): Promise<void> {
  try {
    const [sessions, verifications] = await Promise.all([
      deleteExpiredSessions(),
      deleteExpiredVerifications(),
    ])
    logger.info(
      { sessions, verifications },
      'Limpieza de sesiones y verificaciones expiradas completada',
    )
  } catch (error) {
    // Un fallo de limpieza no debe tumbar el proceso.
    logger.error({ err: error }, 'Error al eliminar filas expiradas')
  }
}

// Limpia al arrancar y luego cada SESSION_CLEANUP_INTERVAL_MINUTES con setInterval:
// una única tarea diaria no necesita cron ni concurrencia.
export function startAuthCleanup(): NodeJS.Timeout | null {
  if (env.NODE_ENV === 'test') return null

  void runCleanup()

  const intervalMs = env.SESSION_CLEANUP_INTERVAL_MINUTES * MINUTE_MS
  const timer = setInterval(() => void runCleanup(), intervalMs)
  // No mantiene vivo el proceso por sí solo; el servidor HTTP ya lo hace.
  timer.unref()
  return timer
}
