import { validation } from '../domain/errors'
import { err, ok, Result } from '../domain/result'

export interface AppConfig {
  paymentBaseUrl: string
  paymentPublicKey: string
  paymentPrivateKey: string
  paymentIntegritySecret: string
  databaseUrl: string
  databaseSsl: boolean
  port: number
  corsOrigin: string
}

export const CONFIG = Symbol('CONFIG')
export const POOL = Symbol('POOL')

const REQUIRED = [
  'PAYMENT_API_BASE_URL',
  'PAYMENT_PUBLIC_KEY',
  'PAYMENT_PRIVATE_KEY',
  'PAYMENT_INTEGRITY_SECRET',
  'DATABASE_URL',
] as const

export function readConfig(env: NodeJS.ProcessEnv): Result<AppConfig> {
  const missing = REQUIRED.filter((key) => !env[key] || !String(env[key]).trim())
  if (missing.length > 0) {
    return err(validation(`Missing environment variables: ${missing.join(', ')}`))
  }
  const port = Number(env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return err(validation('Invalid PORT'))
  }
  return ok({
    paymentBaseUrl: String(env.PAYMENT_API_BASE_URL).trim(),
    paymentPublicKey: String(env.PAYMENT_PUBLIC_KEY).trim(),
    paymentPrivateKey: String(env.PAYMENT_PRIVATE_KEY).trim(),
    paymentIntegritySecret: String(env.PAYMENT_INTEGRITY_SECRET).trim(),
    databaseUrl: String(env.DATABASE_URL).trim(),
    databaseSsl: env.DATABASE_SSL === 'true',
    port,
    corsOrigin: String(env.CORS_ORIGIN ?? 'http://localhost:5173').trim(),
  })
}

export function poolConfig(
  databaseUrl: string,
  databaseSsl: boolean,
): { connectionString: string; ssl?: { rejectUnauthorized: boolean } } {
  if (!databaseSsl) return { connectionString: databaseUrl }
  return { connectionString: databaseUrl, ssl: { rejectUnauthorized: false } }
}
