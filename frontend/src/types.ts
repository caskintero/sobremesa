export interface Product {
  id: string
  sku: string
  name: string
  description: string
  priceCents: number
  currency: string
  stock: number
}

export interface Fees {
  baseFeeCents: number
  deliveryFeeCents: number
  currency: string
}

export interface Catalog {
  products: Product[]
  fees: Fees
}

export interface CustomerForm {
  fullName: string
  email: string
  phone: string
}

export interface DeliveryForm {
  addressLine: string
  city: string
  region: string
  postalCode: string
}

export interface CardForm {
  number: string
  cvc: string
  expMonth: string
  expYear: string
  cardHolder: string
}

export interface PaymentResult {
  id: string
  reference: string
  status: string
  deliveryStatus: string
  totalCents: number
  productAmountCents: number
  baseFeeCents: number
  deliveryFeeCents: number
  currency: string
  cardBrand: string | null
  cardLastFour: string | null
  statusMessage: string | null
}

export type Step = 'product' | 'details' | 'summary' | 'result'
