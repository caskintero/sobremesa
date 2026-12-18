import { createHash } from 'crypto'

export function integritySignature(input: {
  reference: string
  amountInCents: number
  currency: string
  secret: string
}): string {
  const raw = `${input.reference}${input.amountInCents}${input.currency}${input.secret}`
  return createHash('sha256').update(raw).digest('hex')
}
