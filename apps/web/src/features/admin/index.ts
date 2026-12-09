// API pública de la feature admin. Exporta aquí solo lo que otras capas pueden usar.

export { AdminAccessDenied } from './components/AdminAccessDenied'
export { AdminRoute } from './components/AdminRoute'
// Las páginas no se re-exportan aquí: el router las importa por módulo para que
// cada una sea un chunk propio (ver `app/router.tsx`).
export type { AdminPagination, AdminUser, AdminUsersResponse, UserRole } from './types'
