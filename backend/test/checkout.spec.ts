import { CheckoutFacade, systemClock } from '../src/application/checkout'
import { Charge, Clock, PaymentGateway } from '../src/application/ports'
import { Customer, Delivery, Product, Transaction } from '../src/domain/models'
import { provider } from '../src/domain/errors'
import { err, ok } from '../src/domain/result'

const PRODUCT_ID = '11111111-1111-4111-8111-111111111111'
const CUSTOMER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const DELIVERY_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const TX_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const NOW = new Date('2026-12-15T12:00:00.000Z')

function product(stock = 8): Product {
  return {
    id: PRODUCT_ID,
    sku: 'nube',
    name: 'Lampara',
    description: 'Mesa',
    priceCents: 8_900_000,
    currency: 'COP',
    stock,
  }
}

function customer(): Customer {
  return {
    id: CUSTOMER_ID,
    fullName: 'Ada Lopez',
    email: 'ada@example.com',
    phone: '3001234567',
    createdAt: NOW.toISOString(),
  }
}

function delivery(status: Delivery['status'] = 'PENDING'): Delivery {
  return {
    id: DELIVERY_ID,
    customerId: CUSTOMER_ID,
    addressLine: 'Calle 10 20 30',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110111',
    status,
    productId: null,
    quantity: null,
    createdAt: NOW.toISOString(),
  }
}

function transaction(patch: Partial<Transaction> = {}): Transaction {
  return {
    id: TX_ID,
    reference: 'TX-TEST-ABCD1234',
    customerId: CUSTOMER_ID,
    deliveryId: DELIVERY_ID,
    productId: PRODUCT_ID,
    quantity: 1,
    productAmountCents: 8_900_000,
    baseFeeCents: 200_000,
    deliveryFeeCents: 1_200_000,
    totalCents: 10_300_000,
    currency: 'COP',
    status: 'PENDING',
    externalId: null,
    cardBrand: null,
    cardLastFour: null,
    statusMessage: null,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...patch,
  }
}

class Gateway implements PaymentGateway {
  policies = ok({
    termsToken: 'terms-token',
    termsPermalink: 'https://example.test/terms',
    personalDataToken: 'data-token',
    personalDataPermalink: 'https://example.test/data',
  })
  token: ReturnType<PaymentGateway['tokenizeCard']> extends Promise<infer R> ? R : never = ok({
    id: 'tok_1',
    brand: 'VISA',
    lastFour: '4242',
  })
  charge = ok<Charge>({ id: 'ch_1', status: 'APPROVED', statusMessage: null })
  polls: Charge[] = []
  tokenizeCalls = 0
  createCalls = 0

  async getPolicies() {
    return this.policies
  }

  async tokenizeCard() {
    this.tokenizeCalls += 1
    return this.token
  }

  async createCharge() {
    this.createCalls += 1
    return this.charge
  }

  async getCharge(id: string) {
    const next = this.polls.shift()
    return ok(next ?? { id, status: 'PENDING', statusMessage: null })
  }
}

function harness(options?: { settleNull?: boolean; decrement?: boolean }) {
  const products = new Map<string, Product>([[PRODUCT_ID, product()]])
  const customers = new Map<string, Customer>([[CUSTOMER_ID, customer()]])
  const deliveries = new Map<string, Delivery>([[DELIVERY_ID, delivery()]])
  const transactions = new Map<string, Transaction>()
  const gateway = new Gateway()
  let decrementCalls = 0
  const ids = ['dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', TX_ID]
  let cursor = 0
  const clock: Clock = {
    now: () => NOW,
    id: () => ids[cursor++] ?? TX_ID,
    sleep: async () => undefined,
  }
  const facade = new CheckoutFacade(
    {
      list: async () => [...products.values()],
      findById: async (id) => products.get(id) ?? null,
      decrementStock: async (id, quantity) => {
        decrementCalls += 1
        if (options?.decrement === false) return false
        const current = products.get(id)
        if (!current || current.stock < quantity) return false
        current.stock -= quantity
        return true
      },
    },
    {
      create: async (input) => {
        const created = { ...input }
        customers.set(created.id, created)
        return ok(created)
      },
      findById: async (id) => customers.get(id) ?? null,
    },
    {
      create: async (input) => {
        deliveries.set(input.id, input)
        return ok(input)
      },
      findById: async (id) => deliveries.get(id) ?? null,
      list: async (customerId) =>
        [...deliveries.values()].filter((item) => !customerId || item.customerId === customerId),
      update: async (id, patch) => {
        const current = deliveries.get(id)
        if (!current) return err({ code: 'not_found', message: 'Delivery not found' })
        const next = { ...current, ...patch }
        deliveries.set(id, next)
        return ok(next)
      },
    },
    {
      create: async (input) => {
        const created = transaction({
          ...input,
          externalId: null,
          cardBrand: null,
          cardLastFour: null,
          statusMessage: null,
          updatedAt: input.createdAt,
        })
        transactions.set(created.id, created)
        return ok(created)
      },
      findById: async (id) => transactions.get(id) ?? null,
      findByDeliveryId: async (deliveryId) =>
        [...transactions.values()].find((item) => item.deliveryId === deliveryId) ?? null,
      list: async (customerId) =>
        [...transactions.values()].filter((item) => !customerId || item.customerId === customerId),
      attachCharge: async (id, patch) => {
        const current = transactions.get(id)
        if (!current || current.status !== 'PENDING') return err({ code: 'not_found', message: 'Transaction is not pending' })
        const next = { ...current, ...patch }
        transactions.set(id, next)
        return ok(next)
      },
      settle: async (id, patch) => {
        if (options?.settleNull) return null
        const current = transactions.get(id)
        if (!current || current.status !== 'PENDING') return null
        const next = {
          ...current,
          status: patch.status,
          externalId: patch.externalId ?? current.externalId,
          cardBrand: patch.cardBrand ?? current.cardBrand,
          cardLastFour: patch.cardLastFour ?? current.cardLastFour,
          statusMessage: patch.statusMessage ?? null,
        }
        transactions.set(id, next)
        return next
      },
      note: async (id, statusMessage) => {
        const current = transactions.get(id)
        if (!current) return null
        const next = { ...current, statusMessage }
        transactions.set(id, next)
        return next
      },
    },
    gateway,
    'integrity-secret',
    clock,
  )
  return { facade, products, customers, deliveries, transactions, gateway, get decrementCalls() { return decrementCalls } }
}

const card = {
  number: '4242424242424242',
  cvc: '123',
  expMonth: '12',
  expYear: '30',
  cardHolder: 'Ada Lopez',
}

const payInput = { card, installments: 1, acceptedTerms: true, acceptedPersonalData: true }

describe('checkout use cases', () => {
  it('exposes a system clock', async () => {
    expect(systemClock.now()).toBeInstanceOf(Date)
    expect(systemClock.id()).toHaveLength(36)
    await systemClock.sleep(0)
  })

  it('creates a pending transaction with fees and a reference', async () => {
    const { facade, transactions } = harness()
    const created = await facade.createPending({
      customerId: CUSTOMER_ID,
      deliveryId: DELIVERY_ID,
      productId: PRODUCT_ID,
      quantity: 2,
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return
    expect(created.value.reference.startsWith('TX-')).toBe(true)
    expect(created.value.totalCents).toBe(8_900_000 * 2 + 200_000 + 1_200_000)
    expect(created.value.status).toBe('PENDING')
    expect(transactions.size).toBe(1)
  })

  it('rejects an incomplete checkout before saving a transaction', async () => {
    const { facade, transactions } = harness()
    expect((await facade.createPending({ customerId: 'x', deliveryId: DELIVERY_ID, productId: PRODUCT_ID, quantity: 1 })).ok).toBe(false)
    expect((await facade.createPending({ customerId: CUSTOMER_ID, deliveryId: DELIVERY_ID, productId: 'missing-id-that-is-not-a-uuid', quantity: 1 })).ok).toBe(false)
    const missingCustomer = await facade.createPending({
      customerId: '99999999-9999-4999-8999-999999999999',
      deliveryId: DELIVERY_ID,
      productId: PRODUCT_ID,
      quantity: 1,
    })
    expect(missingCustomer.ok).toBe(false)
    const missingDelivery = await facade.createPending({
      customerId: CUSTOMER_ID,
      deliveryId: '99999999-9999-4999-8999-999999999999',
      productId: PRODUCT_ID,
      quantity: 1,
    })
    expect(missingDelivery.ok).toBe(false)
    const box = harness()
    box.deliveries.set(DELIVERY_ID, delivery())
    box.deliveries.get(DELIVERY_ID)!.customerId = '99999999-9999-4999-8999-999999999999'
    expect((await box.facade.createPending({ customerId: CUSTOMER_ID, deliveryId: DELIVERY_ID, productId: PRODUCT_ID, quantity: 1 })).ok).toBe(false)
    const closed = harness()
    closed.deliveries.set(DELIVERY_ID, delivery('ASSIGNED'))
    expect((await closed.facade.createPending({ customerId: CUSTOMER_ID, deliveryId: DELIVERY_ID, productId: PRODUCT_ID, quantity: 1 })).ok).toBe(false)
    const linked = harness()
    linked.transactions.set(TX_ID, transaction())
    expect((await linked.facade.createPending({ customerId: CUSTOMER_ID, deliveryId: DELIVERY_ID, productId: PRODUCT_ID, quantity: 1 })).ok).toBe(false)
    const noProduct = harness()
    noProduct.products.delete(PRODUCT_ID)
    expect((await noProduct.facade.createPending({ customerId: CUSTOMER_ID, deliveryId: DELIVERY_ID, productId: PRODUCT_ID, quantity: 1 })).ok).toBe(false)
    expect((await facade.createPending({ customerId: CUSTOMER_ID, deliveryId: DELIVERY_ID, productId: PRODUCT_ID, quantity: 0 })).ok).toBe(false)
    expect((await facade.createPending({ customerId: CUSTOMER_ID, deliveryId: DELIVERY_ID, productId: PRODUCT_ID, quantity: 9 })).ok).toBe(false)
    expect(transactions.size).toBe(0)
  })

  it('approves a card payment, assigns the delivery and lowers stock', async () => {
    const box = harness()
    box.transactions.set(TX_ID, transaction())
    const paid = await box.facade.pay(TX_ID, payInput)
    expect(paid.ok && paid.value.status).toBe('APPROVED')
    expect(paid.ok && paid.value.deliveryStatus).toBe('ASSIGNED')
    expect(paid.ok && paid.value.cardLastFour).toBe('4242')
    expect(box.products.get(PRODUCT_ID)?.stock).toBe(7)
    expect(box.gateway.createCalls).toBe(1)
  })

  it('keeps stock when the provider declines', async () => {
    const box = harness()
    box.transactions.set(TX_ID, transaction())
    box.gateway.charge = ok({ id: 'ch_1', status: 'DECLINED', statusMessage: 'Insufficient funds' })
    const paid = await box.facade.pay(TX_ID, payInput)
    expect(paid.ok && paid.value.status).toBe('DECLINED')
    expect(paid.ok && paid.value.deliveryStatus).toBe('CANCELLED')
    expect(box.products.get(PRODUCT_ID)?.stock).toBe(8)
    expect(box.decrementCalls).toBe(0)
  })

  it('does not call the provider for a bad card or a finished transaction', async () => {
    const box = harness()
    box.transactions.set(TX_ID, transaction())
    const bad = await box.facade.pay(TX_ID, { ...payInput, card: { ...card, number: '4242424242424241' } })
    expect(bad.ok).toBe(false)
    expect(box.gateway.tokenizeCalls).toBe(0)
    expect((await box.facade.pay(TX_ID, { ...payInput, acceptedTerms: false })).ok).toBe(false)
    expect((await box.facade.pay(TX_ID, { ...payInput, installments: 0 })).ok).toBe(false)
    expect((await box.facade.pay('nope', payInput)).ok).toBe(false)
    expect((await box.facade.pay('99999999-9999-4999-8999-999999999999', payInput)).ok).toBe(false)
    box.transactions.set(TX_ID, transaction({ status: 'APPROVED' }))
    expect((await box.facade.pay(TX_ID, payInput)).ok).toBe(false)
  })

  it('leaves the transaction pending when tokenization fails and marks an error when the charge fails', async () => {
    const box = harness()
    box.transactions.set(TX_ID, transaction())
    box.gateway.token = err(provider('Card rejected by the provider'))
    expect((await box.facade.pay(TX_ID, payInput)).ok).toBe(false)
    expect(box.transactions.get(TX_ID)?.status).toBe('PENDING')

    box.gateway.token = ok({ id: 'tok_1', brand: 'VISA', lastFour: '4242' })
    box.gateway.charge = err(provider('Payment provider is unavailable'))
    expect((await box.facade.pay(TX_ID, payInput)).ok).toBe(false)
    expect(box.transactions.get(TX_ID)?.status).toBe('ERROR')
  })

  it('polls a pending charge and can resume with the provider id', async () => {
    const box = harness()
    box.transactions.set(TX_ID, transaction())
    box.gateway.charge = ok({ id: 'ch_9', status: 'PENDING', statusMessage: null })
    box.gateway.polls = [{ id: 'ch_9', status: 'APPROVED', statusMessage: null }]
    const paid = await box.facade.pay(TX_ID, payInput)
    expect(paid.ok && paid.value.status).toBe('APPROVED')

    const again = harness()
    again.transactions.set(TX_ID, transaction({ externalId: 'ch_9', cardBrand: 'VISA', cardLastFour: '4242' }))
    again.gateway.polls = [{ id: 'ch_9', status: 'VOIDED', statusMessage: null }]
    const synced = await again.facade.pay(TX_ID, payInput)
    expect(synced.ok && synced.value.status).toBe('VOIDED')
    expect(again.gateway.createCalls).toBe(0)
    expect(again.products.get(PRODUCT_ID)?.stock).toBe(8)
  })

  it('returns a timeout and keeps the provider id for a later read', async () => {
    const box = harness()
    box.transactions.set(TX_ID, transaction())
    box.gateway.charge = ok({ id: 'ch_wait', status: 'PENDING', statusMessage: null })
    const paid = await box.facade.pay(TX_ID, payInput)
    expect(paid.ok).toBe(false)
    if (paid.ok) return
    expect(paid.error.code).toBe('timeout')
    expect(box.transactions.get(TX_ID)?.externalId).toBe('ch_wait')
    expect(box.transactions.get(TX_ID)?.status).toBe('PENDING')

    box.gateway.polls = [{ id: 'ch_wait', status: 'APPROVED', statusMessage: null }]
    const viewed = await box.facade.getTransaction(TX_ID)
    expect(viewed.ok && viewed.value.status).toBe('APPROVED')
    expect(box.products.get(PRODUCT_ID)?.stock).toBe(7)
  })

  it('does not decrement twice when the transaction was already settled', async () => {
    const box = harness({ settleNull: true })
    box.transactions.set(TX_ID, transaction())
    const paid = await box.facade.pay(TX_ID, payInput)
    expect(paid.ok && paid.value.status).toBe('PENDING')
    expect(box.decrementCalls).toBe(0)
  })

  it('records an approved payment that can no longer take stock', async () => {
    const box = harness({ decrement: false })
    box.transactions.set(TX_ID, transaction())
    const paid = await box.facade.pay(TX_ID, payInput)
    expect(paid.ok && paid.value.status).toBe('APPROVED')
    expect(paid.ok && paid.value.deliveryStatus).toBe('CANCELLED')
    expect(paid.ok && paid.value.statusMessage).toContain('out of stock')
    expect(box.products.get(PRODUCT_ID)?.stock).toBe(8)
  })

  it('stops when policies, stock or the buyer are missing', async () => {
    const box = harness()
    box.transactions.set(TX_ID, transaction())
    box.products.get(PRODUCT_ID)!.stock = 0
    expect((await box.facade.pay(TX_ID, payInput)).ok).toBe(false)
    box.products.get(PRODUCT_ID)!.stock = 8
    box.products.delete(PRODUCT_ID)
    expect((await box.facade.pay(TX_ID, payInput)).ok).toBe(false)
    box.products.set(PRODUCT_ID, product())
    box.customers.delete(CUSTOMER_ID)
    expect((await box.facade.pay(TX_ID, payInput)).ok).toBe(false)
    box.customers.set(CUSTOMER_ID, customer())
    box.gateway.policies = err(provider('missing documents'))
    expect((await box.facade.pay(TX_ID, payInput)).ok).toBe(false)
  })

  it('reads catalog, policies, customers and deliveries', async () => {
    const box = harness()
    expect((await box.facade.listProducts()).ok).toBe(true)
    expect((await box.facade.getCatalog()).ok).toBe(true)
    expect((await box.facade.getProduct('nope')).ok).toBe(false)
    expect((await box.facade.getProduct(PRODUCT_ID)).ok).toBe(true)
    expect((await box.facade.getProduct('99999999-9999-4999-8999-999999999999')).ok).toBe(false)
    const policies = await box.facade.getPolicies()
    expect(policies.ok && JSON.stringify(policies.value)).not.toContain('terms-token')
    const created = await box.facade.createCustomer({ fullName: 'Lua Gomez', email: 'lua@example.com', phone: '3011234567' })
    expect(created.ok).toBe(true)
    expect((await box.facade.createCustomer({ fullName: 'L', email: 'lua@example.com', phone: '3011234567' })).ok).toBe(false)
    expect((await box.facade.getCustomer(CUSTOMER_ID)).ok).toBe(true)
    expect((await box.facade.getCustomer('nope')).ok).toBe(false)
    expect((await box.facade.getCustomer('99999999-9999-4999-8999-999999999999')).ok).toBe(false)
    const address = await box.facade.createDelivery({
      customerId: CUSTOMER_ID,
      addressLine: 'Carrera 7 12 34',
      city: 'Medellin',
      region: 'Antioquia',
      postalCode: '050001',
    })
    expect(address.ok).toBe(true)
    expect((await box.facade.createDelivery({ customerId: 'nope', addressLine: 'Carrera 7 12 34', city: 'Medellin', region: 'Antioquia', postalCode: '050001' })).ok).toBe(false)
    expect((await box.facade.createDelivery({ customerId: '99999999-9999-4999-8999-999999999999', addressLine: 'Carrera 7 12 34', city: 'Medellin', region: 'Antioquia', postalCode: '050001' })).ok).toBe(false)
    expect((await box.facade.getDelivery(DELIVERY_ID)).ok).toBe(true)
    expect((await box.facade.getDelivery('nope')).ok).toBe(false)
    expect((await box.facade.listDeliveries()).ok).toBe(true)
    expect((await box.facade.listDeliveries('nope')).ok).toBe(false)
    const updated = await box.facade.updateDelivery(DELIVERY_ID, {
      addressLine: 'Calle 11 22 33',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
    })
    expect(updated.ok).toBe(true)
    expect((await box.facade.updateDelivery(DELIVERY_ID, { addressLine: '', city: '', region: '', postalCode: '' })).ok).toBe(false)
    box.deliveries.set(DELIVERY_ID, delivery('ASSIGNED'))
    expect((await box.facade.updateDelivery(DELIVERY_ID, { addressLine: 'Calle 11 22 33', city: 'Bogota', region: 'Cundinamarca', postalCode: '110111' })).ok).toBe(false)
    expect((await box.facade.listTransactions()).ok).toBe(true)
    expect((await box.facade.listTransactions('nope')).ok).toBe(false)
    expect((await box.facade.getTransaction('nope')).ok).toBe(false)
    expect((await box.facade.getTransaction('99999999-9999-4999-8999-999999999999')).ok).toBe(false)
    box.transactions.set(TX_ID, transaction())
    box.deliveries.delete(DELIVERY_ID)
    expect((await box.facade.getTransaction(TX_ID)).ok).toBe(false)
  })

  it('resumes a provider id that is still pending and then finishes', async () => {
    const box = harness()
    box.transactions.set(TX_ID, transaction({ externalId: 'ch_pending' }))
    box.gateway.polls = [
      { id: 'ch_pending', status: 'PENDING', statusMessage: null },
      { id: 'ch_pending', status: 'DECLINED', statusMessage: 'No' },
    ]
    const paid = await box.facade.pay(TX_ID, payInput)
    expect(paid.ok && paid.value.status).toBe('DECLINED')
  })

  it('returns the provider error when a resumed charge cannot be read', async () => {
    const box = harness()
    box.transactions.set(TX_ID, transaction({ externalId: 'ch_missing' }))
    box.gateway.getCharge = async () => err(provider('sin estado'))
    expect((await box.facade.pay(TX_ID, payInput)).ok).toBe(false)
    box.transactions.set(TX_ID, transaction())
    box.gateway.charge = ok({ id: 'ch_2', status: 'PENDING', statusMessage: null })
    box.gateway.getCharge = async () => err(provider('corte'))
    expect((await box.facade.pay(TX_ID, payInput)).ok).toBe(false)
  })
})
