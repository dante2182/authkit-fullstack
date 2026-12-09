import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { app } from '../../app.js'

describe('Cache-Control de /api', () => {
  it('marca no-store las respuestas de negocio', async () => {
    const response = await request(app).get('/api/config/auth')

    expect(response.status).toBe(200)
    expect(response.headers['cache-control']).toBe('no-store')
  })

  it('marca no-store también los errores bajo /api', async () => {
    const unauthorized = await request(app).get('/api/users/me')
    expect(unauthorized.status).toBe(401)
    expect(unauthorized.headers['cache-control']).toBe('no-store')

    const missing = await request(app).get('/api/no-existe')
    expect(missing.status).toBe(404)
    expect(missing.headers['cache-control']).toBe('no-store')
  })

  it('marca no-store las respuestas de better-auth', async () => {
    const response = await request(app).get('/api/auth/get-session')

    expect(response.status).toBe(200)
    expect(response.headers['cache-control']).toBe('no-store')
  })

  it('no añade la cabecera fuera de /api', async () => {
    const response = await request(app).get('/health')

    expect(response.status).toBe(200)
    expect(response.headers['cache-control']).toBeUndefined()
  })
})
