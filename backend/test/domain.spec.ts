import { createHash } from 'crypto'
import { andThen, err, ok } from '../src/domain/result'
import { detectBrand, validateCard } from '../src/domain/card'
import { quote, BASE_FEE_CENTS, DELIVERY_FEE_CENTS } from '../src/domain/fees'
import { isFinalStatus, normalizeStatus, toView } from '../src/domain/models'
import { isUuid, validateCustomer, validateDelivery } from '../src/domain/people'
import { poolConfig, readConfig } from '../src/infrastructure/config'
import { providerMessage, redactText } from '../src/infrastructure/payments/redact'
import { integritySignature } from '../src/application/signature'
import { validation } from '../src/domain/errors'

const NOW = new Date('2026-12-15T12:00:00.000Z')

describe('card validation', () => {
  const valid = {
    number: '4242424242424242',
    cvc: '123',
    expMonth: '12',
    expYear: '26',
    cardHolder: 'Ada Lopez',
  }

  it('accepts a visa and a mastercard', () => {
    const visa = validateCard(valid, NOW)
    expect(visa.ok && visa.value.brand).toBe('VISA')
    expect(visa.ok && visa.value.lastFour).toBe('4242')
    const master = validateCard({ ...valid, number: '5555 5555 5555 4444' }, NOW)
    expect(master.ok && master.value.brand).toBe('MASTERCARD')
  })

  it('rejects structure, brand, expiry, cvc and holder', () => {
    expect(validateCard({ ...valid, number: '4242424242424241' }, NOW).ok).toBe(false)
    expect(validateCard({ ...valid, number: '378282246310005' }, NOW).ok).toBe(false)
    expect(validateCard({ ...valid, expMonth: '11', expYear: '26' }, NOW).ok).toBe(false)
    expect(validateCard({ ...valid, expMonth: '13', expYear: '30' }, NOW).ok).toBe(false)
    expect(validateCard({ ...valid, expMonth: 'ab', expYear: '30' }, NOW).ok).toBe(false)
    expect(validateCard({ ...valid, cvc: '12' }, NOW).ok).toBe(false)
    expect(validateCard({ ...valid, cardHolder: 'A' }, NOW).ok).toBe(false)
    expect(validateCard({ ...valid, expMonth: '8', expYear: '30' }, NOW).ok).toBe(true)
    expect(detectBrand('2221000000000000')).toBe('MASTERCARD')
    expect(detectBrand('6011000000000000')).toBeNull()
    expect(detectBrand('424242424242')).toBeNull()
    expect(validateCard({} as typeof valid, NOW).ok).toBe(false)
  })
})

describe('fees and people', () => {
  it('adds the base fee and the delivery fee', () => {
    const priced = quote(8_900_000, 2)
    expect(priced.ok && priced.value.totalCents).toBe(8_900_000 * 2 + BASE_FEE_CENTS + DELIVERY_FEE_CENTS)
  })

  it('rejects bad quantity and price', () => {
    expect(quote(100, 0).ok).toBe(false)
    expect(quote(100, 11).ok).toBe(false)
    expect(quote(0, 1).ok).toBe(false)
  })

  it('normalizes a buyer and an address', () => {
    const buyer = validateCustomer({ fullName: '  Ada   Lopez ', email: 'Ada@Example.com', phone: '300-123-4567' })
    expect(buyer.ok && buyer.value.email).toBe('ada@example.com')
    expect(buyer.ok && buyer.value.phone).toBe('3001234567')
    expect(validateCustomer({ fullName: 'A', email: 'ada@example.com', phone: '3001234567' }).ok).toBe(false)
    expect(validateCustomer({ fullName: 'Ada Lopez', email: 'nope', phone: '3001234567' }).ok).toBe(false)
    expect(validateCustomer({ fullName: 'Ada Lopez', email: 'ada@example.com', phone: '12' }).ok).toBe(false)
    expect(validateCustomer({ fullName: 'Ada Lopez', email: `${'a'.repeat(110)}@example.com`, phone: '3001234567' }).ok).toBe(false)
    expect(validateCustomer({} as { fullName: string; email: string; phone: string }).ok).toBe(false)
    expect(validateCustomer({ fullName: 'Ada Lopez' } as { fullName: string; email: string; phone: string }).ok).toBe(false)
    expect(validateCustomer({ fullName: 'Ada Lopez', email: 'ada@example.com' } as { fullName: string; email: string; phone: string }).ok).toBe(false)
    const address = validateDelivery({
      addressLine: 'Calle 10 20 30',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    })
    expect(address.ok).toBe(true)
    expect(validateDelivery({ addressLine: 'Cll', city: 'Bogota', region: 'Cundinamarca', postalCode: '110111' }).ok).toBe(false)
    expect(validateDelivery({ addressLine: 'Calle 10', city: '1', region: 'Cundinamarca', postalCode: '110111' }).ok).toBe(false)
    expect(validateDelivery({ addressLine: 'Calle 10', city: 'Bogota', region: '1', postalCode: '110111' }).ok).toBe(false)
    expect(validateDelivery({ addressLine: 'Calle 10', city: 'Bogota', region: 'Cundinamarca', postalCode: '11' }).ok).toBe(false)
    expect(validateDelivery({ addressLine: 'A'.repeat(121), city: 'Bogota', region: 'Cundinamarca', postalCode: '110111' }).ok).toBe(false)
    expect(validateDelivery({} as { addressLine: string; city: string; region: string; postalCode: string }).ok).toBe(false)
    expect(validateDelivery({ addressLine: 'Calle 10 20 30' } as { addressLine: string; city: string; region: string; postalCode: string }).ok).toBe(false)
    expect(validateDelivery({ addressLine: 'Calle 10 20 30', city: 'Bogota' } as { addressLine: string; city: string; region: string; postalCode: string }).ok).toBe(false)
    expect(validateDelivery({ addressLine: 'Calle 10 20 30', city: 'Bogota', region: 'Cundinamarca' } as { addressLine: string; city: string; region: string; postalCode: string }).ok).toBe(false)
    expect(isUuid('11111111-1111-4111-8111-111111111111')).toBe(true)
    expect(isUuid('nope')).toBe(false)
  })
})

describe('results and status', () => {
  it('stops the railway when the previous step failed', async () => {
    const next = jest.fn()
    const failed = await andThen(err(validation('no')), next)
    expect(failed.ok).toBe(false)
    expect(next).not.toHaveBeenCalled()
    const passed = await andThen(ok(2), async (value) => ok(value + 1))
    expect(passed.ok && passed.value).toBe(3)
  })

  it('maps a transaction with its delivery', () => {
    expect(isFinalStatus('APPROVED')).toBe(true)
    expect(isFinalStatus('PENDING')).toBe(false)
    expect(normalizeStatus('NOPE')).toBe('ERROR')
    expect(normalizeStatus('VOIDED')).toBe('VOIDED')
    const view = toView(
      {
        id: 't',
        reference: 'TX-1-AAAA',
        customerId: 'c',
        deliveryId: 'd',
        productId: 'p',
        quantity: 1,
        productAmountCents: 100,
        baseFeeCents: 10,
        deliveryFeeCents: 5,
        totalCents: 115,
        currency: 'COP',
        status: 'PENDING',
        externalId: null,
        cardBrand: null,
        cardLastFour: null,
        statusMessage: null,
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      },
      {
        id: 'd',
        customerId: 'c',
        addressLine: 'Calle 10 20',
        city: 'Bogota',
        region: 'Cundinamarca',
        postalCode: '110111',
        status: 'PENDING',
        productId: null,
        quantity: null,
        createdAt: NOW.toISOString(),
      },
    )
    expect(view.deliveryStatus).toBe('PENDING')
    expect(view.totalCents).toBe(115)
  })
})

describe('config, signature and redaction', () => {
  const env = {
    PAYMENT_API_BASE_URL: 'https://pay.example.test/v1',
    PAYMENT_PUBLIC_KEY: 'pub',
    PAYMENT_PRIVATE_KEY: 'prv',
    PAYMENT_INTEGRITY_SECRET: 'integrity-secret',
    DATABASE_URL: 'postgres://casa:casa@localhost:5432/sobremesa',
  }

  it('reads a complete environment', () => {
    const config = readConfig(env)
    expect(config.ok && config.value.port).toBe(3000)
    expect(config.ok && config.value.databaseSsl).toBe(false)
    const withSsl = readConfig({ ...env, DATABASE_SSL: 'true' })
    expect(withSsl.ok && withSsl.value.databaseSsl).toBe(true)
    expect(poolConfig('postgres://localhost/casa', false)).toEqual({ connectionString: 'postgres://localhost/casa' })
    expect(poolConfig('postgres://localhost/casa', true).ssl).toEqual({ rejectUnauthorized: false })
    expect(readConfig({ ...env, PORT: '80' }).ok && readConfig({ ...env, PORT: '80' }).ok).toBe(true)
    expect(readConfig({ ...env, PAYMENT_PUBLIC_KEY: '  ' }).ok).toBe(false)
    expect(readConfig({ ...env, PORT: '0' }).ok).toBe(false)
  })

  it('hashes reference, amount, currency and secret', () => {
    const signature = integritySignature({
      reference: 'ABC',
      amountInCents: 1500,
      currency: 'COP',
      secret: 'integrity-secret',
    })
    expect(signature).toBe(createHash('sha256').update('ABC1500COPintegrity-secret').digest('hex'))
  })

  it('hides card numbers and configured hosts', () => {
    const text = redactText('card 4242424242424242 at pay.example.test', ['pay.example.test'])
    expect(text).not.toContain('4242424242424242')
    expect(text).not.toContain('pay.example.test')
    expect(providerMessage(null, 422)).toContain('422')
    expect(providerMessage({ error: 'nope 4242424242424242' }, 422)).not.toContain('4242')
    expect(providerMessage({ error: { reason: 'fondos' } }, 400)).toBe('fondos')
    expect(providerMessage({ error: { messages: { number: ['invalid'] } } }, 422)).toContain('number')
    expect(providerMessage({ error: { messages: { number: 'invalid' } } }, 422)).toContain('invalid')
    expect(providerMessage({}, 500)).toContain('500')
    expect(redactText('short', ['tiny'])).toBe('short')
  })
})
