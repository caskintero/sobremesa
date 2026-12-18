import { CardInput } from '../domain/card'
import { Delivery, Customer, Product, Transaction, DeliveryStatus } from '../domain/models'
import { Result } from '../domain/result'

export interface NewCustomer {
  id: string
  fullName: string
  email: string
  phone: string
  createdAt: string
}

export interface NewDelivery {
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

export interface DeliveryPatch {
  addressLine?: string
  city?: string
  region?: string
  postalCode?: string
  status?: DeliveryStatus
  productId?: string | null
  quantity?: number | null
}

export interface NewTransaction {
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
  status: 'PENDING'
  createdAt: string
}

export interface ChargePatch {
  externalId: string
  cardBrand: string
  cardLastFour: string
}

export interface SettlePatch {
  status: Transaction['status']
  externalId?: string | null
  cardBrand?: string | null
  cardLastFour?: string | null
  statusMessage?: string | null
}

export interface ProductRepository {
  list(): Promise<Product[]>
  findById(id: string): Promise<Product | null>
  decrementStock(id: string, quantity: number): Promise<boolean>
}

export interface CustomerRepository {
  create(input: NewCustomer): Promise<Result<Customer>>
  findById(id: string): Promise<Customer | null>
}

export interface DeliveryRepository {
  create(input: NewDelivery): Promise<Result<Delivery>>
  findById(id: string): Promise<Delivery | null>
  list(customerId?: string): Promise<Delivery[]>
  update(id: string, patch: DeliveryPatch): Promise<Result<Delivery>>
}

export interface TransactionRepository {
  create(input: NewTransaction): Promise<Result<Transaction>>
  findById(id: string): Promise<Transaction | null>
  findByDeliveryId(deliveryId: string): Promise<Transaction | null>
  list(customerId?: string): Promise<Transaction[]>
  attachCharge(id: string, patch: ChargePatch): Promise<Result<Transaction>>
  settle(id: string, patch: SettlePatch): Promise<Transaction | null>
  note(id: string, statusMessage: string): Promise<Transaction | null>
}

export interface Policies {
  termsToken: string
  termsPermalink: string
  personalDataToken: string
  personalDataPermalink: string
}

export interface CardToken {
  id: string
  brand: string
  lastFour: string
}

export interface Charge {
  id: string
  status: string
  statusMessage: string | null
}

export interface ChargeRequest {
  acceptanceToken: string
  acceptPersonalAuth: string
  amountInCents: number
  currency: string
  customerEmail: string
  reference: string
  signature: string
  cardToken: string
  installments: number
}

export interface PaymentGateway {
  getPolicies(): Promise<Result<Policies>>
  tokenizeCard(card: CardInput): Promise<Result<CardToken>>
  createCharge(input: ChargeRequest): Promise<Result<Charge>>
  getCharge(id: string): Promise<Result<Charge>>
}

export interface Clock {
  now(): Date
  id(): string
  sleep(ms: number): Promise<void>
}
