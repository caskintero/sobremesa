import { deliveryLabel, forBuyer } from '../src/copy'
import { detectBrand, formatCardNumber, luhnOk } from '../src/domain/card'
import { validateCheckout } from '../src/domain/form'
import { formatCop, preview } from '../src/domain/money'
import { loadSession, sanitizeSession, saveSession, SESSION_KEY, initialCheckout } from '../src/session'

describe('buyer copy', () => {
  it('turns API messages into Spanish and keeps unknown text', () => {
    expect(forBuyer('Invalid email')).toBe('Correo inválido')
    expect(forBuyer('Payment provider responded 502')).toBe('El proveedor de pagos respondió 502')
    expect(forBuyer('Missing environment variables: DATABASE_URL')).toBe('Faltan variables de entorno: DATABASE_URL')
    expect(forBuyer('Fondos insuficientes')).toBe('Fondos insuficientes')
    expect(deliveryLabel('CANCELLED')).toBe('cancelada')
    expect(deliveryLabel('CUSTOM')).toBe('custom')
  })
})

describe('card and money', () => {
  it('detects brands and groups the number', () => {
    expect(luhnOk('4242424242424242')).toBe(true)
    expect(luhnOk('4242424242424241')).toBe(false)
    expect(detectBrand('4242424242424242')).toBe('VISA')
    expect(detectBrand('5555555555554444')).toBe('MASTERCARD')
    expect(detectBrand('2221000000000000')).toBe('MASTERCARD')
    expect(detectBrand('6011000000000000')).toBeNull()
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242')
  })

  it('adds the base fee and the delivery fee', () => {
    const amounts = preview(8_900_000, 2, { baseFeeCents: 200_000, deliveryFeeCents: 1_200_000, currency: 'COP' })
    expect(amounts.totalCents).toBe(19_200_000)
    expect(formatCop(8_900_000).replace(/\s/g, '')).toContain('89.000')
  })

  it('asks for every missing checkout field', () => {
    const errors = validateCheckout(
      {
        customer: { fullName: '', email: '', phone: '' },
        delivery: { addressLine: '', city: '', region: '', postalCode: '' },
        card: { number: '', cvc: '', expMonth: '', expYear: '', cardHolder: '' },
        acceptedTerms: false,
        acceptedPersonalData: false,
      },
      new Date('2026-12-15T00:00:00.000Z'),
    )
    expect(errors.fullName).toBeTruthy()
    expect(errors.number).toBeTruthy()
    expect(errors.acceptedTerms).toBeTruthy()
    const ok = validateCheckout(
      {
        customer: { fullName: 'Ada Lopez', email: 'ada@example.com', phone: '3001234567' },
        delivery: { addressLine: 'Calle 10 20 30', city: 'Bogota', region: 'Cundinamarca', postalCode: '110111' },
        card: { number: '4242424242424242', cvc: '123', expMonth: '12', expYear: '30', cardHolder: 'Ada Lopez' },
        acceptedTerms: true,
        acceptedPersonalData: true,
      },
      new Date('2026-12-15T00:00:00.000Z'),
    )
    expect(ok).toEqual({})
  })
})

describe('session recovery', () => {
  beforeEach(() => localStorage.clear())

  it('drops the card and keeps the delivery', () => {
    const state = initialCheckout()
    state.step = 'summary'
    state.customer.fullName = 'Ada Lopez'
    state.delivery.city = 'Bogota'
    state.card = { number: '4242424242424242', cvc: '123', expMonth: '12', expYear: '30', cardHolder: 'Ada Lopez' }
    saveSession(state)
    const raw = localStorage.getItem(SESSION_KEY) ?? ''
    expect(raw).not.toContain('4242424242424242')
    expect(raw).toContain('Bogota')
    const loaded = loadSession()
    expect(loaded.card).toBeNull()
    expect(loaded.step).toBe('details')
    expect(loaded.delivery.city).toBe('Bogota')
  })

  it('ignores a broken snapshot', () => {
    localStorage.setItem(SESSION_KEY, '{')
    expect(loadSession().step).toBe('product')
    expect(sanitizeSession(null).quantity).toBe(1)
    expect(sanitizeSession({ step: 'result' }).step).toBe('product')
    expect(sanitizeSession({ step: 'nope', quantity: 99, installments: 0 }).quantity).toBe(10)
  })
})
