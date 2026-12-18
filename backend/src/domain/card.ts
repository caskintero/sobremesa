import { validation } from './errors'
import { err, ok, Result } from './result'

export type CardBrand = 'VISA' | 'MASTERCARD'

export interface CardInput {
  number: string
  cvc: string
  expMonth: string
  expYear: string
  cardHolder: string
}

export interface ValidCard {
  number: string
  cvc: string
  expMonth: string
  expYear: string
  cardHolder: string
  brand: CardBrand
  lastFour: string
}

export function digitsOnly(value: string): string {
  return value.replace(/[\s-]/g, '')
}

export function luhnOk(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false
  let sum = 0
  let alternate = false
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let current = digits.charCodeAt(index) - 48
    if (alternate) {
      current *= 2
      if (current > 9) current -= 9
    }
    sum += current
    alternate = !alternate
  }
  return sum % 10 === 0
}

export function detectBrand(digits: string): CardBrand | null {
  if (/^4\d{15}$/.test(digits)) return 'VISA'
  if (!/^\d{16}$/.test(digits)) return null
  const prefix2 = Number(digits.slice(0, 2))
  const prefix4 = Number(digits.slice(0, 4))
  if ((prefix2 >= 51 && prefix2 <= 55) || (prefix4 >= 2221 && prefix4 <= 2720)) {
    return 'MASTERCARD'
  }
  return null
}

export function validateCard(input: CardInput, now: Date): Result<ValidCard> {
  const number = digitsOnly(input.number ?? '')
  if (!luhnOk(number)) return err(validation('Invalid card number'))
  const brand = detectBrand(number)
  if (!brand) return err(validation('Only Visa and Mastercard are accepted'))

  const expMonth = (input.expMonth ?? '').padStart(2, '0')
  const expYear = input.expYear ?? ''
  if (!/^\d{2}$/.test(expMonth) || !/^\d{2}$/.test(expYear)) {
    return err(validation('Invalid expiry date'))
  }
  const month = Number(expMonth)
  if (month < 1 || month > 12) return err(validation('Invalid expiry date'))

  const year = 2000 + Number(expYear)
  const expiry = new Date(Date.UTC(year, month, 1))
  const current = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  if (expiry <= current) return err(validation('The card is expired'))

  if (!/^\d{3}$/.test(input.cvc ?? '')) return err(validation('Invalid CVC'))

  const cardHolder = (input.cardHolder ?? '').trim().replace(/\s+/g, ' ')
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'-]{1,58}$/.test(cardHolder)) {
    return err(validation('Invalid cardholder name'))
  }

  return ok({
    number,
    cvc: input.cvc,
    expMonth,
    expYear,
    cardHolder,
    brand,
    lastFour: number.slice(-4),
  })
}
