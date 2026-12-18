export type CardBrand = 'VISA' | 'MASTERCARD'

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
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
  if ((prefix2 >= 51 && prefix2 <= 55) || (prefix4 >= 2221 && prefix4 <= 2720)) return 'MASTERCARD'
  return null
}

export function formatCardNumber(digits: string): string {
  return digitsOnly(digits).slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ')
}
