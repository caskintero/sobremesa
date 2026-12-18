export type ErrorCode = 'validation' | 'not_found' | 'conflict' | 'provider' | 'timeout'

export interface AppError {
  code: ErrorCode
  message: string
}

export function validation(message: string): AppError {
  return { code: 'validation', message }
}

export function notFound(message: string): AppError {
  return { code: 'not_found', message }
}

export function conflict(message: string): AppError {
  return { code: 'conflict', message }
}

export function provider(message: string): AppError {
  return { code: 'provider', message }
}

export function timeout(message: string): AppError {
  return { code: 'timeout', message }
}
