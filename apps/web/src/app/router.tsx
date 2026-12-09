import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AdminRoute } from '@/features/admin'
import { AuthLayout, FullPageLoader, GuestRoute, ProtectedRoute } from '@/features/auth'
import { NotFoundPage } from './NotFoundPage'

// `lazy` devuelve el componente con nombre como `Component`. Se importa el módulo
// exacto de cada página (no el barrel de la feature) para que sea un chunk propio:
// el shell —providers, guards y layout— entra en el bundle inicial y cada pantalla
// se descarga al navegar. `HydrateFallback` cubre la carga inicial de una ruta lazy;
// sin él, React Router deja la pantalla en blanco mientras resuelve el import.
const loginPage = async () => ({
  Component: (await import('@/features/auth/pages/LoginPage')).LoginPage,
})
const registerPage = async () => ({
  Component: (await import('@/features/auth/pages/RegisterPage')).RegisterPage,
})
const forgotPasswordPage = async () => ({
  Component: (await import('@/features/auth/pages/ForgotPasswordPage')).ForgotPasswordPage,
})
const resetPasswordPage = async () => ({
  Component: (await import('@/features/auth/pages/ResetPasswordPage')).ResetPasswordPage,
})
const verifyEmailPage = async () => ({
  Component: (await import('@/features/auth/pages/VerifyEmailPage')).VerifyEmailPage,
})
const dashboardPage = async () => ({
  Component: (await import('@/features/dashboard/pages/DashboardPage')).DashboardPage,
})
const accountPage = async () => ({
  Component: (await import('@/features/account/pages/AccountPage')).AccountPage,
})
const adminUsersPage = async () => ({
  Component: (await import('@/features/admin/pages/AdminUsersPage')).AdminUsersPage,
})

export const router = createBrowserRouter([
  {
    // Solo visitantes: con sesión se redirige al panel.
    element: <GuestRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', lazy: loginPage, HydrateFallback: FullPageLoader },
          { path: '/register', lazy: registerPage, HydrateFallback: FullPageLoader },
          {
            path: '/forgot-password',
            lazy: forgotPasswordPage,
            HydrateFallback: FullPageLoader,
          },
        ],
      },
    ],
  },
  {
    // Públicas incluso con sesión: son destinos de los enlaces de correo.
    element: <AuthLayout />,
    children: [
      {
        path: '/reset-password',
        lazy: resetPasswordPage,
        HydrateFallback: FullPageLoader,
      },
      {
        path: '/verify-email',
        lazy: verifyEmailPage,
        HydrateFallback: FullPageLoader,
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: '/dashboard',
        lazy: dashboardPage,
        HydrateFallback: FullPageLoader,
      },
      {
        path: '/account',
        lazy: accountPage,
        HydrateFallback: FullPageLoader,
      },
      {
        // Solo ADMIN con email verificado: la API aplica el mismo criterio.
        element: <AdminRoute />,
        children: [
          {
            path: '/admin/users',
            lazy: adminUsersPage,
            HydrateFallback: FullPageLoader,
          },
        ],
      },
    ],
  },
  { path: '/', element: <Navigate to="/dashboard" replace /> },
  { path: '*', element: <NotFoundPage /> },
])
