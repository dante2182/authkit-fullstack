import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import express from 'express'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { envSchema } from '../../config/env.js'
import { defaultWebDistDir, mountWebApp } from './serve-web.js'

let distDir: string

beforeEach(() => {
  distDir = mkdtempSync(path.join(tmpdir(), 'authkit-web-'))
  writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><div id="root"></div>')
  writeFileSync(path.join(distDir, 'favicon.svg'), '<svg />')
  mkdirSync(path.join(distDir, 'assets'))
  writeFileSync(path.join(distDir, 'assets', 'app-abc123.js'), 'console.log("app")')
})

afterEach(() => {
  rmSync(distDir, { recursive: true, force: true })
})

// La app de prueba reproduce el orden real: ruta de API, estáticos y 404 JSON.
function buildApp() {
  const instance = express()
  instance.get('/api/ping', (_req, res) => {
    res.json({ ok: true })
  })
  mountWebApp(instance, distDir)
  instance.use((_req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada' })
  })
  return instance
}

describe('mountWebApp', () => {
  it('sirve index.html en la raíz sin cachearlo', async () => {
    const res = await request(buildApp()).get('/')

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('text/html')
    expect(res.text).toContain('id="root"')
    expect(res.headers['cache-control']).toBe('no-cache')
  })

  it('devuelve index.html en rutas del SPA', async () => {
    const res = await request(buildApp()).get('/dashboard')

    expect(res.status).toBe(200)
    expect(res.text).toContain('id="root"')
  })

  it('cachea los assets con hash para siempre', async () => {
    const res = await request(buildApp()).get('/assets/app-abc123.js')

    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).toContain('immutable')
    expect(res.headers['cache-control']).toContain('max-age=31536000')
  })

  it('no cachea los estáticos sin hash', async () => {
    const res = await request(buildApp()).get('/favicon.svg')

    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).not.toContain('immutable')
  })

  it('mantiene el 404 JSON en /api aunque el cliente acepte HTML', async () => {
    const res = await request(buildApp()).get('/api/missing').set('Accept', 'text/html')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Ruta no encontrada' })
  })

  it('mantiene el 404 JSON en /health', async () => {
    const res = await request(buildApp()).get('/health/missing').set('Accept', 'text/html')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Ruta no encontrada' })
  })

  it('no intercepta las rutas de la API montadas antes', async () => {
    const res = await request(buildApp()).get('/api/ping')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
  })

  it('falla al arrancar si falta el build de la web', () => {
    const emptyDir = path.join(distDir, 'sin-build')

    expect(() => mountWebApp(express(), emptyDir)).toThrow(/SERVE_WEB=true/)
  })
})

describe('defaultWebDistDir', () => {
  it('apunta a apps/web/dist', () => {
    const dir = defaultWebDistDir()

    expect(path.basename(dir)).toBe('dist')
    expect(path.basename(path.dirname(dir))).toBe('web')
    expect(path.basename(path.dirname(path.dirname(dir)))).toBe('apps')
  })
})

describe('variables de entorno', () => {
  const baseEnv = {
    DATABASE_URL: 'postgresql://postgres:password@localhost:5432/authkit',
    BETTER_AUTH_SECRET: 'test-secret-for-vitest-only-32-chars-min',
    BETTER_AUTH_URL: 'http://localhost:4000',
  }

  it('SERVE_WEB está apagado por defecto', () => {
    const parsed = envSchema.parse(baseEnv)

    expect(parsed.SERVE_WEB).toBe(false)
    expect(parsed.WEB_DIST_DIR).toBeUndefined()
  })

  it('acepta SERVE_WEB=true con un directorio propio', () => {
    const parsed = envSchema.parse({
      ...baseEnv,
      SERVE_WEB: 'true',
      WEB_DIST_DIR: '/var/www/authkit',
    })

    expect(parsed.SERVE_WEB).toBe(true)
    expect(parsed.WEB_DIST_DIR).toBe('/var/www/authkit')
  })
})
