import { AppError } from './errors'

export type Result<T> = { ok: true; value: T } | { ok: false; error: AppError }

export function ok<T>(value: T): Result<T> {
  return { ok: true, value }
}

export function err<T = never>(error: AppError): Result<T> {
  return { ok: false, error }
}

export async function andThen<T, U>(
  result: Result<T>,
  next: (value: T) => Promise<Result<U>> | Result<U>,
): Promise<Result<U>> {
  if (!result.ok) return result
  return next(result.value)
}
