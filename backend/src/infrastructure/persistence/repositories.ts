import { Inject, Injectable } from '@nestjs/common'
import { err, ok } from '../../domain/result'
import { notFound } from '../../domain/errors'
import {
  ChargePatch,
  CustomerRepository,
  DeliveryPatch,
  DeliveryRepository,
  NewCustomer,
  NewDelivery,
  NewTransaction,
  ProductRepository,
  SettlePatch,
  TransactionRepository,
} from '../../application/ports'
import { POOL } from '../config'
import { mapCustomer, mapDelivery, mapProduct, mapTransaction, Queryable, runQuery } from './mappers'
import { CUSTOMER_COLUMNS, DELIVERY_COLUMNS, PRODUCT_COLUMNS, TRANSACTION_COLUMNS } from './schema'

@Injectable()
export class PgProductRepository implements ProductRepository {
  constructor(@Inject(POOL) private readonly db: Queryable) {}

  async list() {
    const result = await this.db.query(`SELECT ${PRODUCT_COLUMNS} FROM products ORDER BY name ASC`)
    return result.rows.map((row) => mapProduct(row))
  }

  async findById(id: string) {
    const result = await this.db.query(`SELECT ${PRODUCT_COLUMNS} FROM products WHERE id = $1`, [id])
    return result.rows[0] ? mapProduct(result.rows[0]) : null
  }

  async decrementStock(id: string, quantity: number) {
    const result = await this.db.query(
      `UPDATE products SET stock = stock - $1 WHERE id = $2 AND stock >= $1 RETURNING id`,
      [quantity, id],
    )
    return result.rows.length > 0
  }
}

@Injectable()
export class PgCustomerRepository implements CustomerRepository {
  constructor(@Inject(POOL) private readonly db: Queryable) {}

  async create(input: NewCustomer) {
    const result = await runQuery(
      this.db,
      `INSERT INTO customers (${CUSTOMER_COLUMNS}) VALUES ($1, $2, $3, $4, $5) RETURNING ${CUSTOMER_COLUMNS}`,
      [input.id, input.fullName, input.email, input.phone, input.createdAt],
    )
    if (!result.ok) return result
    const row = result.value.rows[0]
    if (!row) return err(notFound('Customer was not created'))
    return ok(mapCustomer(row))
  }

  async findById(id: string) {
    const result = await this.db.query(`SELECT ${CUSTOMER_COLUMNS} FROM customers WHERE id = $1`, [id])
    return result.rows[0] ? mapCustomer(result.rows[0]) : null
  }
}

@Injectable()
export class PgDeliveryRepository implements DeliveryRepository {
  constructor(@Inject(POOL) private readonly db: Queryable) {}

  async create(input: NewDelivery) {
    const result = await runQuery(
      this.db,
      `INSERT INTO deliveries (${DELIVERY_COLUMNS})
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ${DELIVERY_COLUMNS}`,
      [
        input.id,
        input.customerId,
        input.addressLine,
        input.city,
        input.region,
        input.postalCode,
        input.status,
        input.productId,
        input.quantity,
        input.createdAt,
      ],
    )
    if (!result.ok) return result
    const row = result.value.rows[0]
    if (!row) return err(notFound('Delivery was not created'))
    return ok(mapDelivery(row))
  }

  async findById(id: string) {
    const result = await this.db.query(`SELECT ${DELIVERY_COLUMNS} FROM deliveries WHERE id = $1`, [id])
    return result.rows[0] ? mapDelivery(result.rows[0]) : null
  }

  async list(customerId?: string) {
    const result = customerId
      ? await this.db.query(
          `SELECT ${DELIVERY_COLUMNS} FROM deliveries WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 100`,
          [customerId],
        )
      : await this.db.query(`SELECT ${DELIVERY_COLUMNS} FROM deliveries ORDER BY created_at DESC LIMIT 100`)
    return result.rows.map((row) => mapDelivery(row))
  }

  async update(id: string, patch: DeliveryPatch) {
    const current = await this.findById(id)
    if (!current) return err(notFound('Delivery not found'))
    const next = {
      addressLine: patch.addressLine ?? current.addressLine,
      city: patch.city ?? current.city,
      region: patch.region ?? current.region,
      postalCode: patch.postalCode ?? current.postalCode,
      status: patch.status ?? current.status,
      productId: patch.productId === undefined ? current.productId : patch.productId,
      quantity: patch.quantity === undefined ? current.quantity : patch.quantity,
    }
    const result = await runQuery(
      this.db,
      `UPDATE deliveries
       SET address_line = $2, city = $3, region = $4, postal_code = $5, status = $6, product_id = $7, quantity = $8
       WHERE id = $1
       RETURNING ${DELIVERY_COLUMNS}`,
      [id, next.addressLine, next.city, next.region, next.postalCode, next.status, next.productId, next.quantity],
    )
    if (!result.ok) return result
    const row = result.value.rows[0]
    if (!row) return err(notFound('Delivery was not updated'))
    return ok(mapDelivery(row))
  }
}

@Injectable()
export class PgTransactionRepository implements TransactionRepository {
  constructor(@Inject(POOL) private readonly db: Queryable) {}

  async create(input: NewTransaction) {
    const result = await runQuery(
      this.db,
      `INSERT INTO transactions (
         id, reference, customer_id, delivery_id, product_id, quantity,
         product_amount_cents, base_fee_cents, delivery_fee_cents, total_cents, currency,
         status, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)
       RETURNING ${TRANSACTION_COLUMNS}`,
      [
        input.id,
        input.reference,
        input.customerId,
        input.deliveryId,
        input.productId,
        input.quantity,
        input.productAmountCents,
        input.baseFeeCents,
        input.deliveryFeeCents,
        input.totalCents,
        input.currency,
        input.status,
        input.createdAt,
      ],
    )
    if (!result.ok) return result
    const row = result.value.rows[0]
    if (!row) return err(notFound('Transaction was not created'))
    return ok(mapTransaction(row))
  }

  async findById(id: string) {
    const result = await this.db.query(`SELECT ${TRANSACTION_COLUMNS} FROM transactions WHERE id = $1`, [id])
    return result.rows[0] ? mapTransaction(result.rows[0]) : null
  }

  async findByDeliveryId(deliveryId: string) {
    const result = await this.db.query(`SELECT ${TRANSACTION_COLUMNS} FROM transactions WHERE delivery_id = $1`, [
      deliveryId,
    ])
    return result.rows[0] ? mapTransaction(result.rows[0]) : null
  }

  async list(customerId?: string) {
    const result = customerId
      ? await this.db.query(
          `SELECT ${TRANSACTION_COLUMNS} FROM transactions WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 100`,
          [customerId],
        )
      : await this.db.query(`SELECT ${TRANSACTION_COLUMNS} FROM transactions ORDER BY created_at DESC LIMIT 100`)
    return result.rows.map((row) => mapTransaction(row))
  }

  async attachCharge(id: string, patch: ChargePatch) {
    const result = await runQuery(
      this.db,
      `UPDATE transactions
       SET external_id = $2, card_brand = $3, card_last_four = $4, updated_at = now()
       WHERE id = $1 AND status = 'PENDING'
       RETURNING ${TRANSACTION_COLUMNS}`,
      [id, patch.externalId, patch.cardBrand, patch.cardLastFour],
    )
    if (!result.ok) return result
    const row = result.value.rows[0]
    if (!row) return err(notFound('Transaction is not pending'))
    return ok(mapTransaction(row))
  }

  async settle(id: string, patch: SettlePatch) {
    const result = await this.db.query(
      `UPDATE transactions
       SET status = $2,
           external_id = COALESCE($3, external_id),
           card_brand = COALESCE($4, card_brand),
           card_last_four = COALESCE($5, card_last_four),
           status_message = $6,
           updated_at = now()
       WHERE id = $1 AND status = 'PENDING'
       RETURNING ${TRANSACTION_COLUMNS}`,
      [id, patch.status, patch.externalId ?? null, patch.cardBrand ?? null, patch.cardLastFour ?? null, patch.statusMessage ?? null],
    )
    return result.rows[0] ? mapTransaction(result.rows[0]) : null
  }

  async note(id: string, statusMessage: string) {
    const result = await this.db.query(
      `UPDATE transactions SET status_message = $2, updated_at = now() WHERE id = $1 RETURNING ${TRANSACTION_COLUMNS}`,
      [id, statusMessage],
    )
    return result.rows[0] ? mapTransaction(result.rows[0]) : null
  }
}
