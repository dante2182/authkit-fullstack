import type { RequestHandler } from 'express'

/**
 * Toda respuesta de `/api` puede depender de la sesión (perfil, admin,
 * sesiones) o cambiar entre despliegues (capacidades). Ninguna debe quedar en
 * la caché del navegador, de un proxy intermedio ni de una CDN.
 */
export const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  next()
}
