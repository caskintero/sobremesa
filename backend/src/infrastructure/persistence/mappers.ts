import { conflict } from '../../domain/errors'
import { Customer, Delivery, DeliveryStatus, Product, Transaction, TransactionStatus } from '../../domain/models'
import { err, ok, Result } from '../../domain/result'

export interface Queryable {
  query(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>
}

type Row = Record<string, unknown>

export function asIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString()
  return new Date(String(value)).toISOString()
}

export function asInt(value: unknown): number {
  return Number(value)
}

export function asNullableInt(value: unknown): number | null {
  if (value === null || value === undefined) return null
  return Number(value)
}

export function asText(value: unknown): string | null {
  if (value === null || value === undefined) return null
  return String(value)
}

const DELIVERY_STATUS = new Set<DeliveryStatus>(['PENDING', 'ASSIGNED', 'CANCELLED'])
const TX_STATUS = new Set<TransactionStatus>(['PENDING', 'APPROVED', 'DECLINED', 'ERROR', 'VOIDED'])

export function mapProduct(row: Row): Product {
  return {
    id: String(row.id),
    sku: String(row.sku),
    name: String(row.name),
    description: String(row.description),
    priceCents: asInt(row.price_cents),
    currency: String(row.currency).trim(),
    stock: asInt(row.stock),
  }
}

export function mapCustomer(row: Row): Customer {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    email: String(row.email),
    phone: String(row.phone),
    createdAt: asIso(row.created_at),
  }
}

export function mapDelivery(row: Row): Delivery {
  const status = String(row.status)
  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    addressLine: String(row.address_line),
    city: String(row.city),
    region: String(row.region),
    postalCode: String(row.postal_code),
    status: DELIVERY_STATUS.has(status as DeliveryStatus) ? (status as DeliveryStatus) : 'PENDING',
    productId: asText(row.product_id),
    quantity: asNullableInt(row.quantity),
    createdAt: asIso(row.created_at),
  }
}

export function mapTransaction(row: Row): Transaction {
  const status = String(row.status)
  return {
    id: String(row.id),
    reference: String(row.reference),
    customerId: String(row.customer_id),
    deliveryId: String(row.delivery_id),
    productId: String(row.product_id),
    quantity: asInt(row.quantity),
    productAmountCents: asInt(row.product_amount_cents),
    baseFeeCents: asInt(row.base_fee_cents),
    deliveryFeeCents: asInt(row.delivery_fee_cents),
    totalCents: asInt(row.total_cents),
    currency: String(row.currency).trim(),
    status: TX_STATUS.has(status as TransactionStatus) ? (status as TransactionStatus) : 'ERROR',
    externalId: asText(row.external_id),
    cardBrand: asText(row.card_brand),
    cardLastFour: asText(row.card_last_four),
    statusMessage: asText(row.status_message),
    createdAt: asIso(row.created_at),
    updatedAt: asIso(row.updated_at),
  }
}

export async function runQuery(
  db: Queryable,
  sql: string,
  params: unknown[] = [],
): Promise<Result<{ rows: Record<string, unknown>[] }>> {
  try {
    const result = await db.query(sql, params)
    return ok(result)
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: string }).code) : ''
    if (code === '23505') return err(conflict('The record already exists'))
    throw new Error('Database error')
  }
}
