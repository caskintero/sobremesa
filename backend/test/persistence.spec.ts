import { DatabaseBootstrap, pause, prepareDatabase, waitForDatabase } from '../src/infrastructure/persistence/bootstrap'
import { mapCustomer, mapDelivery, mapProduct, mapTransaction, Queryable, runQuery } from '../src/infrastructure/persistence/mappers'
import {
  PgCustomerRepository,
  PgDeliveryRepository,
  PgProductRepository,
  PgTransactionRepository,
} from '../src/infrastructure/persistence/repositories'
import { SCHEMA_SQL } from '../src/infrastructure/persistence/schema'
import { seedIfEmpty, SEEDED_PRODUCTS } from '../src/infrastructure/persistence/seed'

const when = '2026-12-15T12:00:00.000Z'

function productRow(patch: Record<string, unknown> = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    sku: 'nube',
    name: 'Nube',
    description: 'Mesa',
    price_cents: 8900000,
    currency: 'COP ',
    stock: 8,
    ...patch,
  }
}

function customerRow() {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    full_name: 'Ada Lopez',
    email: 'ada@example.com',
    phone: '3001234567',
    created_at: new Date(when),
  }
}

function deliveryRow(patch: Record<string, unknown> = {}) {
  return {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    customer_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    address_line: 'Calle 10 20 30',
    city: 'Bogota',
    region: 'Cundinamarca',
    postal_code: '110111',
    status: 'PENDING',
    product_id: null,
    quantity: null,
    created_at: when,
    ...patch,
  }
}

function transactionRow(patch: Record<string, unknown> = {}) {
  return {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    reference: 'TX-1-ABCD',
    customer_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    delivery_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    product_id: '11111111-1111-4111-8111-111111111111',
    quantity: 1,
    product_amount_cents: 100,
    base_fee_cents: 10,
    delivery_fee_cents: 5,
    total_cents: 115,
    currency: 'COP',
    status: 'PENDING',
    external_id: null,
    card_brand: null,
    card_last_four: null,
    status_message: null,
    created_at: when,
    updated_at: when,
    ...patch,
  }
}

function scripted(handler: (sql: string, params: unknown[]) => { rows: Record<string, unknown>[]; throwCode?: string }) {
  const calls: { sql: string; params: unknown[] }[] = []
  const db: Queryable = {
    async query(sql, params = []) {
      calls.push({ sql, params })
      const result = handler(sql, params)
      if (result.throwCode) {
        const error = new Error('db') as Error & { code?: string }
        if (result.throwCode !== 'unknown') error.code = result.throwCode
        throw error
      }
      return { rows: result.rows, rowCount: result.rows.length }
    },
  }
  return { db, calls }
}

describe('database schema and seed', () => {
  it('stores no card secret', () => {
    expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS products')
    expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS customers')
    expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS deliveries')
    expect(SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS transactions')
    expect(SCHEMA_SQL.toLowerCase()).not.toContain('cvc')
    expect(SCHEMA_SQL.toLowerCase()).not.toContain('card_number')
    expect(SEEDED_PRODUCTS).toHaveLength(3)
  })

  it('seeds only an empty catalog', async () => {
    const empty = scripted((sql) => (sql.includes('COUNT') ? { rows: [{ count: 0 }] } : { rows: [] }))
    expect(await seedIfEmpty(empty.db)).toBe(3)
    expect(empty.calls.filter((call) => call.sql.includes('INSERT'))).toHaveLength(3)

    const filled = scripted(() => ({ rows: [{ count: '2' }] }))
    expect(await seedIfEmpty(filled.db)).toBe(0)
  })

  it('waits for the database and prepares it', async () => {
    let tries = 0
    const db = scripted((sql) => {
      if (sql.includes('SELECT 1')) {
        tries += 1
        if (tries < 2) return { rows: [], throwCode: 'unknown' }
      }
      if (sql.includes('COUNT')) return { rows: [{ count: 1 }] }
      return { rows: [] }
    })
    await expect(waitForDatabase(db.db, 2, async () => undefined)).resolves.toBeUndefined()
    await expect(
      waitForDatabase(
        scripted(() => ({ rows: [], throwCode: 'unknown' })).db,
        1,
        async () => undefined,
      ),
    ).rejects.toThrow('db')
    await expect(
      waitForDatabase(
        {
          async query() {
            throw 'down'
          },
        },
        1,
        async () => undefined,
      ),
    ).rejects.toThrow('Database unavailable')

    const ready = scripted((sql) => (sql.includes('COUNT') ? { rows: [{ count: 1 }] } : { rows: [{ ok: 1 }] }))
    await prepareDatabase(ready.db, async () => undefined)
    await new DatabaseBootstrap(ready.db).onModuleInit()
    await pause(0)
    await waitForDatabase(scripted(() => ({ rows: [{ ok: 1 }] })).db)
  })
})

describe('repositories', () => {
  it('maps products and stock updates', async () => {
    const db = scripted((sql) => {
      if (sql.includes('UPDATE products')) return { rows: [{ id: productRow().id }] }
      return { rows: [productRow()] }
    })
    const repo = new PgProductRepository(db.db)
    const listed = await repo.list()
    expect(listed[0].currency).toBe('COP')
    expect(await repo.findById(productRow().id)).not.toBeNull()
    expect(await repo.decrementStock(productRow().id, 1)).toBe(true)
    const empty = new PgProductRepository(scripted(() => ({ rows: [] })).db)
    expect(await empty.findById('x')).toBeNull()
    expect(await empty.decrementStock('x', 1)).toBe(false)
    expect(mapProduct(productRow({ currency: 'COP' })).name).toBe('Nube')
  })

  it('maps customers and unique conflicts', async () => {
    const repo = new PgCustomerRepository(
      scripted((sql) => (sql.includes('INSERT') ? { rows: [customerRow()] } : { rows: [customerRow()] })).db,
    )
    const created = await repo.create({
      id: customerRow().id,
      fullName: 'Ada Lopez',
      email: 'ada@example.com',
      phone: '3001234567',
      createdAt: when,
    })
    expect(created.ok && created.value.email).toBe('ada@example.com')
    expect(await repo.findById(customerRow().id)).not.toBeNull()

    const missing = new PgCustomerRepository(scripted(() => ({ rows: [] })).db)
    expect(await missing.findById('x')).toBeNull()
    const notInserted = await missing.create({
      id: customerRow().id,
      fullName: 'Ada Lopez',
      email: 'ada@example.com',
      phone: '3001234567',
      createdAt: when,
    })
    expect(notInserted.ok).toBe(false)

    const duplicate = new PgCustomerRepository(scripted(() => ({ rows: [], throwCode: '23505' })).db)
    const conflicted = await duplicate.create({
      id: customerRow().id,
      fullName: 'Ada Lopez',
      email: 'ada@example.com',
      phone: '3001234567',
      createdAt: when,
    })
    expect(conflicted.ok).toBe(false)

    const broken = new PgCustomerRepository(scripted(() => ({ rows: [], throwCode: 'unknown' })).db)
    await expect(
      broken.create({
        id: customerRow().id,
        fullName: 'Ada Lopez',
        email: 'ada@example.com',
        phone: '3001234567',
        createdAt: when,
      }),
    ).rejects.toThrow('Database error')
    expect(mapCustomer({ ...customerRow(), created_at: when }).phone).toBe('3001234567')
  })

  it('maps deliveries', async () => {
    const db = scripted((sql) => {
      if (sql.includes('WHERE customer_id')) return { rows: [deliveryRow({ status: 'WEIRD', quantity: 2 })] }
      if (sql.includes('UPDATE')) return { rows: [deliveryRow({ status: 'ASSIGNED', product_id: productRow().id, quantity: 1 })] }
      return { rows: [deliveryRow()] }
    })
    const repo = new PgDeliveryRepository(db.db)
    const created = await repo.create({
      id: deliveryRow().id,
      customerId: deliveryRow().customer_id,
      addressLine: 'Calle 10 20 30',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
      status: 'PENDING',
      productId: null,
      quantity: null,
      createdAt: when,
    })
    expect(created.ok).toBe(true)
    expect((await repo.list('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'))[0].status).toBe('PENDING')
    expect((await repo.list()).length).toBeGreaterThan(0)
    const updated = await repo.update(deliveryRow().id, { status: 'ASSIGNED', productId: productRow().id, quantity: 1 })
    expect(updated.ok && updated.value.status).toBe('ASSIGNED')
    expect(await repo.findById(deliveryRow().id)).not.toBeNull()

    const empty = new PgDeliveryRepository(scripted(() => ({ rows: [] })).db)
    expect(await empty.findById('x')).toBeNull()
    expect((await empty.create({
      id: deliveryRow().id,
      customerId: deliveryRow().customer_id,
      addressLine: 'Calle 10 20 30',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110111',
      status: 'PENDING',
      productId: null,
      quantity: null,
      createdAt: when,
    })).ok).toBe(false)
    expect((await empty.update('x', { city: 'Cali' })).ok).toBe(false)
    expect(mapDelivery(deliveryRow({ status: 'NOPE' })).status).toBe('PENDING')
  })

  it('maps transactions, attach, settle and note', async () => {
    const rows = [transactionRow()]
    const db = scripted((sql) => {
      if (sql.includes('WHERE customer_id')) return { rows: [transactionRow({ status: 'NOPE' })] }
      if (sql.includes('SET external_id')) return { rows: [transactionRow({ external_id: 'ch_1', card_brand: 'VISA', card_last_four: '4242' })] }
      if (sql.includes("status = 'PENDING'")) return { rows }
      if (sql.includes('status_message')) return { rows: [transactionRow({ status_message: 'note' })] }
      return { rows: [transactionRow()] }
    })
    const repo = new PgTransactionRepository(db.db)
    const created = await repo.create({
      id: transactionRow().id,
      reference: 'TX-1-ABCD',
      customerId: transactionRow().customer_id,
      deliveryId: transactionRow().delivery_id,
      productId: transactionRow().product_id,
      quantity: 1,
      productAmountCents: 100,
      baseFeeCents: 10,
      deliveryFeeCents: 5,
      totalCents: 115,
      currency: 'COP',
      status: 'PENDING',
      createdAt: when,
    })
    expect(created.ok && created.value.reference).toBe('TX-1-ABCD')
    expect((await repo.list())[0].status).toBe('PENDING')
    expect((await repo.list(transactionRow().customer_id))[0].status).toBe('ERROR')
    expect(await repo.findById(transactionRow().id)).not.toBeNull()
    expect(await repo.findByDeliveryId(transactionRow().delivery_id)).not.toBeNull()
    const attached = await repo.attachCharge(transactionRow().id, { externalId: 'ch_1', cardBrand: 'VISA', cardLastFour: '4242' })
    expect(attached.ok && attached.value.externalId).toBe('ch_1')
    expect((await repo.settle(transactionRow().id, { status: 'APPROVED', statusMessage: 'ok' }))?.status).toBe('PENDING')
    expect((await repo.note(transactionRow().id, 'note'))?.statusMessage).toBe('note')

    const empty = new PgTransactionRepository(scripted(() => ({ rows: [] })).db)
    expect(await empty.findById('x')).toBeNull()
    expect(await empty.findByDeliveryId('x')).toBeNull()
    expect((await empty.create({
      id: transactionRow().id,
      reference: 'TX-1-ABCD',
      customerId: transactionRow().customer_id,
      deliveryId: transactionRow().delivery_id,
      productId: transactionRow().product_id,
      quantity: 1,
      productAmountCents: 100,
      baseFeeCents: 10,
      deliveryFeeCents: 5,
      totalCents: 115,
      currency: 'COP',
      status: 'PENDING',
      createdAt: when,
    })).ok).toBe(false)
    expect((await empty.attachCharge('x', { externalId: 'ch', cardBrand: 'VISA', cardLastFour: '4242' })).ok).toBe(false)
    expect(await empty.settle('x', { status: 'DECLINED' })).toBeNull()
    expect(await empty.note('x', 'x')).toBeNull()
    expect(mapTransaction(transactionRow({ status: 'APPROVED', external_id: null })).status).toBe('APPROVED')
  })

  it('returns a conflict from a unique index', async () => {
    const result = await runQuery(scripted(() => ({ rows: [], throwCode: '23505' })).db, 'INSERT INTO customers VALUES ($1)', ['x'])
    expect(result.ok).toBe(false)
  })
})
