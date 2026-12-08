import { Writable } from 'node:stream'
import express from 'express'
import pino from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { app } from '../../app.js'
import { REDACT_PATHS } from '../../config/logger.js'
import { createRequestLogger } from './request-logger.js'

function createDestination() {
  const lines: string[] = []
  const destination = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(String(chunk))
      callback()
    },
  })
  return { destination, output: () => lines.join('') }
}

function captureLogger() {
  const { destination, output } = createDestination()
  return { logger: pino({ level: 'info' }, destination), output }
}

// pino escribe en el destino de forma síncrona, pero el log se emite en `finish`:
// se cede el turno para no depender del orden entre el socket y el evento.
const settle = () => new Promise<void>((resolve) => setImmediate(resolve))

function buildApp(options: Parameters<typeof createRequestLogger>[0], log?: pino.Logger) {
  const instance = express()
  instance.use(createRequestLogger({ ...options, ...(log ? { logger: log } : {}) }))
  instance.get('/ping', (_req, res) => {
    res.json({ ok: true })
  })
  instance.get('/health', (_req, res) => {
    res.json({ ok: true })
  })
  return instance
}

describe('request id', () => {
  it('genera un id cuando la petición no lo trae', async () => {
    const res = await request(app).get('/health')
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('respeta el id del proxy y descarta caracteres inseguros', async () => {
    const res = await request(app).get('/health').set('x-request-id', 'abc-123!! <<')
    expect(res.headers['x-request-id']).toBe('abc-123')
  })

  it('genera un id propio si el del proxy queda vacío al sanearlo', async () => {
    const res = await request(app).get('/health').set('x-request-id', '<<<>>>')
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
  })
})

describe('log de acceso', () => {
  it('no registra nada cuando está apagado', async () => {
    const { logger, output } = captureLogger()
    await request(buildApp({ accessLog: false }, logger)).get('/ping')
    await settle()
    expect(output()).toBe('')
  })

  it('registra método, path sin query, estado y duración', async () => {
    const { logger, output } = captureLogger()
    const res = await request(buildApp({ accessLog: true }, logger)).get('/ping?token=secreto')
    await settle()

    expect(res.headers['x-request-id']).toBeDefined()

    const line = JSON.parse(output().trim()) as Record<string, unknown>
    expect(line).toMatchObject({
      req: { method: 'GET', url: '/ping' },
      res: { statusCode: 200 },
    })
    // La query puede llevar tokens: no debe aparecer en el log.
    expect(output()).not.toContain('secreto')
  })

  it('no registra la sonda /health', async () => {
    const { logger, output } = captureLogger()
    await request(buildApp({ accessLog: true }, logger)).get('/health')
    await settle()
    expect(output()).toBe('')
  })

  it('no vuelca las cabeceras de la petición', async () => {
    const { logger, output } = captureLogger()
    await request(buildApp({ accessLog: true }, logger))
      .get('/ping')
      .set('Cookie', 'authkit.session_token=super-secreto')
      .set('Authorization', 'Bearer super-secreto')
    await settle()

    expect(output()).not.toContain('super-secreto')
    expect(output()).not.toContain('cookie')
  })

  it('no vuelca las cabeceras de la respuesta', async () => {
    const { logger, output } = captureLogger()
    const instance = express()
    instance.use(createRequestLogger({ accessLog: true, logger }))
    instance.get('/session', (_req, res) => {
      res.setHeader('set-cookie', 'sesion=super-secreto')
      res.json({ ok: true })
    })

    await request(instance).get('/session')
    await settle()

    expect(output()).not.toContain('super-secreto')
    expect(output()).not.toContain('set-cookie')
  })

  it('registra un 4xx como warn y un 5xx como error', async () => {
    const { logger, output } = captureLogger()
    const instance = express()
    instance.use(createRequestLogger({ accessLog: true, logger }))
    instance.get('/missing', (_req, res) => {
      res.status(404).json({ error: 'nope' })
    })
    instance.get('/boom', () => {
      throw new Error('boom')
    })
    const onError: express.ErrorRequestHandler = (_err, _req, res, _next) => {
      res.status(500).json({ error: 'boom' })
    }
    instance.use(onError)

    await request(instance).get('/missing')
    await request(instance).get('/boom')
    await settle()

    const entries = output()
      .trim()
      .split('\n')
      .map((raw) => JSON.parse(raw) as { level: number; res: { statusCode: number } })

    expect(entries.map((entry) => entry.level)).toEqual([40, 50])
    expect(entries.map((entry) => entry.res.statusCode)).toEqual([404, 500])
  })
})

describe('redacción', () => {
  it('oculta cookies, credenciales y tokens', () => {
    const { destination, output } = createDestination()
    const logger = pino(
      { level: 'info', redact: { paths: REDACT_PATHS, censor: '[redacted]' } },
      destination,
    )

    logger.info(
      {
        req: {
          headers: { cookie: 'sesion=super-secreto', authorization: 'Bearer super-secreto' },
        },
        res: { headers: { 'set-cookie': ['sesion=super-secreto'] } },
        password: 'super-secreto',
        nested: { token: 'super-secreto' },
      },
      'prueba',
    )

    expect(output()).not.toContain('super-secreto')
    expect(output()).toContain('[redacted]')
  })
})
