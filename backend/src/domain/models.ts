export interface Product {
  id: string
  sku: string
  name: string
  description: string
  priceCents: number
  currency: string
  stock: number
}

export interface Customer {
  id: string
  fullName: string
  email: string
  phone: string
  createdAt: string
}

export type DeliveryStatus = 'PENDING' | 'ASSIGNED' | 'CANCELLED'

export interface Delivery {
  id: string
  customerId: string
  addressLine: string
  city: string
  region: string
  postalCode: string
  status: DeliveryStatus
  productId: string | null
  quantity: number | null
  createdAt: string
}

export type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'ERROR' | 'VOIDED'

export interface Transaction {
  id: string
  reference: string
  customerId: string
  deliveryId: string
  productId: string
  quantity: number
  productAmountCents: number
  baseFeeCents: number
  deliveryFeeCents: number
  totalCents: number
  currency: string
  status: TransactionStatus
  externalId: string | null
  cardBrand: string | null
  cardLastFour: string | null
  statusMessage: string | null
  createdAt: string
  updatedAt: string
}

export interface TransactionView {
  id: string
  reference: string
  status: TransactionStatus
  customerId: string
  deliveryId: string
  deliveryStatus: DeliveryStatus
  productId: string
  quantity: number
  productAmountCents: number
  baseFeeCents: number
  deliveryFeeCents: number
  totalCents: number
  currency: string
  cardBrand: string | null
  cardLastFour: string | null
  statusMessage: string | null
}

export function toView(transaction: Transaction, delivery: Delivery): TransactionView {
  return {
    id: transaction.id,
    reference: transaction.reference,
    status: transaction.status,
    customerId: transaction.customerId,
    deliveryId: transaction.deliveryId,
    deliveryStatus: delivery.status,
    productId: transaction.productId,
    quantity: transaction.quantity,
    productAmountCents: transaction.productAmountCents,
    baseFeeCents: transaction.baseFeeCents,
    deliveryFeeCents: transaction.deliveryFeeCents,
    totalCents: transaction.totalCents,
    currency: transaction.currency,
    cardBrand: transaction.cardBrand,
    cardLastFour: transaction.cardLastFour,
    statusMessage: transaction.statusMessage,
  }
}

export function isFinalStatus(status: string): boolean {
  return status === 'APPROVED' || status === 'DECLINED' || status === 'ERROR' || status === 'VOIDED'
}

export function normalizeStatus(status: string): TransactionStatus {
  if (status === 'APPROVED' || status === 'DECLINED' || status === 'ERROR' || status === 'VOIDED' || status === 'PENDING') {
    return status
  }
  return 'ERROR'
}
