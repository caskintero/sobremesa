import { HttpException } from '@nestjs/common'
import { ErrorCode } from '../../domain/errors'
import { Result } from '../../domain/result'

export function httpStatus(code: ErrorCode): number {
  switch (code) {
    case 'validation':
      return 400
    case 'not_found':
      return 404
    case 'conflict':
      return 409
    case 'provider':
      return 502
    case 'timeout':
      return 504
    default:
      return 500
  }
}

export function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.value
  throw new HttpException({ code: result.error.code, message: result.error.message }, httpStatus(result.error.code))
}
