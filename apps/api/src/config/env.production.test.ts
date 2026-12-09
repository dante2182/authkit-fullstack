import { describe, expect, it } from 'vitest'
import { envSchema } from './env.js'

const prod = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://u:p@db:5432/app',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BETTER_AUTH_URL: 'https://api.example.com',
  CORS_ORIGIN: 'https://app.example.com',
  RESEND_API_KEY: 're_test',
  EMAIL_FROM: 'AuthKit <no-reply@example.com>',
  TRUST_PROXY: '1',
}

describe('envSchema en producción', () => {
  it('acepta https en ambos lados', () => {
    expect(envSchema.safeParse(prod).success).toBe(true)
  })

  it('rechaza BETTER_AUTH_URL sin https', () => {
    const r = envSchema.safeParse({ ...prod, BETTER_AUTH_URL: 'http://api.example.com' })
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error?.issues)).toMatch(/https/i)
  })

  it('rechaza un origen CORS sin https', () => {
    const r = envSchema.safeParse({ ...prod, CORS_ORIGIN: 'http://app.example.com' })
    expect(r.success).toBe(false)
  })

  it('rechaza localhost en producción', () => {
    const r = envSchema.safeParse({ ...prod, CORS_ORIGIN: 'https://localhost:5173' })
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error?.issues)).toMatch(/localhost/i)
  })

  it('rechaza el TRUST_PROXY por defecto: el rate limit vería la IP del proxy', () => {
    const r = envSchema.safeParse({ ...prod, TRUST_PROXY: 'false' })
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error?.issues)).toMatch(/TRUST_PROXY/)
  })

  it('rechaza TRUST_PROXY=true: permite falsificar la IP', () => {
    const r = envSchema.safeParse({ ...prod, TRUST_PROXY: 'true' })
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error?.issues)).toMatch(/TRUST_PROXY=true/)
  })

  it('acepta TRUST_PROXY=0 como opt-out explícito sin proxy', () => {
    expect(envSchema.safeParse({ ...prod, TRUST_PROXY: '0' }).success).toBe(true)
  })

  it('rechaza el secreto de ejemplo de .env.example', () => {
    const r = envSchema.safeParse({
      ...prod,
      BETTER_AUTH_SECRET: 'replace-me-with-a-32-byte-random-string',
    })
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error?.issues)).toMatch(/BETTER_AUTH_SECRET/)
  })

  it('rechaza el remitente de ejemplo de authkit.local', () => {
    const r = envSchema.safeParse({ ...prod, EMAIL_FROM: 'AuthKit <no-reply@authkit.local>' })
    expect(r.success).toBe(false)
    expect(JSON.stringify(r.error?.issues)).toMatch(/EMAIL_FROM/)
  })

  it('exige verificar el email por defecto', () => {
    expect(envSchema.parse(prod).AUTH_REQUIRE_EMAIL_VERIFICATION).toBe(true)
  })

  it('respeta AUTH_REQUIRE_EMAIL_VERIFICATION=false explícito', () => {
    const parsed = envSchema.parse({ ...prod, AUTH_REQUIRE_EMAIL_VERIFICATION: 'false' })
    expect(parsed.AUTH_REQUIRE_EMAIL_VERIFICATION).toBe(false)
  })
})
