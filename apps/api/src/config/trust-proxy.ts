// Valor de `trust proxy` de Express a partir de TRUST_PROXY:
//   false / vacío → sin proxy
//   0            → sin proxy (opt-out explícito en producción)
//   1            → un salto (Vercel, Render, Railway, Fly.io, Nginx)
//   1,2          → varios saltos encadenados
//   IPs/CIDR     → lista de proxies de confianza
// `true` se rechaza: confiar en cualquier proxy permite falsificar la IP y saltarse
// el rate limit.
export type TrustProxy = boolean | number | string[]

export function parseTrustProxy(value: string): TrustProxy {
  const trimmed = value.trim()

  if (trimmed === '' || trimmed === 'false') return false
  if (trimmed === 'true') {
    throw new Error(
      'TRUST_PROXY=true no está permitido: indica el número de proxies (p. ej. 1) o una lista de IPs/CIDR',
    )
  }
  if (/^\d+$/.test(trimmed)) return Number(trimmed)

  return trimmed
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
}
