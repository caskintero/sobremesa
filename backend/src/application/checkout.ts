import { randomUUID } from 'crypto'
import { CardInput, validateCard } from '../domain/card'
import { conflict, notFound, timeout, validation } from '../domain/errors'
import { feeSchedule, quote } from '../domain/fees'
import {
  Delivery,
  isFinalStatus,
  normalizeStatus,
  Product,
  toView,
  Transaction,
  TransactionView,
} from '../domain/models'
import { isUuid, validateCustomer, validateDelivery, CustomerInput, DeliveryInput } from '../domain/people'
import { andThen, err, ok, Result } from '../domain/result'
import {
  Charge,
  Clock,
  CustomerRepository,
  DeliveryRepository,
  PaymentGateway,
  ProductRepository,
  TransactionRepository,
} from './ports'
import { integritySignature } from './signature'

export const systemClock: Clock = {
  now: () => new Date(),
  id: () => randomUUID(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}

export interface Catalog {
  products: Product[]
  fees: ReturnType<typeof feeSchedule>
}

export interface PayInput {
  card: CardInput
  installments: number
  acceptedTerms: boolean
  acceptedPersonalData: boolean
}

export interface CreatePendingInput {
  customerId: string
  deliveryId: string
  productId: string
  quantity: number
}

export class CheckoutFacade {
  constructor(
    private readonly products: ProductRepository,
    private readonly customers: CustomerRepository,
    private readonly deliveries: DeliveryRepository,
    private readonly transactions: TransactionRepository,
    private readonly gateway: PaymentGateway,
    private readonly integritySecret: string,
    private readonly clock: Clock = systemClock,
  ) {}

  async listProducts(): Promise<Result<Product[]>> {
    return ok(await this.products.list())
  }

  async getProduct(id: string): Promise<Result<Product>> {
    if (!isUuid(id)) return err(validation('Invalid product'))
    const product = await this.products.findById(id)
    if (!product) return err(notFound('Product not found'))
    return ok(product)
  }

  async getCatalog(): Promise<Result<Catalog>> {
    return ok({ products: await this.products.list(), fees: feeSchedule() })
  }

  async getPolicies(): Promise<Result<{ termsPermalink: string; personalDataPermalink: string }>> {
    const policies = await this.gateway.getPolicies()
    if (!policies.ok) return policies
    return ok({
      termsPermalink: policies.value.termsPermalink,
      personalDataPermalink: policies.value.personalDataPermalink,
    })
  }

  async createCustomer(input: CustomerInput) {
    const valid = validateCustomer(input)
    if (!valid.ok) return valid
    return this.customers.create({
      id: this.clock.id(),
      ...valid.value,
      createdAt: this.clock.now().toISOString(),
    })
  }

  async getCustomer(id: string) {
    if (!isUuid(id)) return err(validation('Invalid customer'))
    const customer = await this.customers.findById(id)
    if (!customer) return err(notFound('Customer not found'))
    return ok(customer)
  }

  async createDelivery(input: DeliveryInput & { customerId: string }) {
    if (!isUuid(input.customerId)) return err(validation('Invalid customer'))
    const customer = await this.customers.findById(input.customerId)
    if (!customer) return err(notFound('Customer not found'))
    const valid = validateDelivery(input)
    if (!valid.ok) return valid
    return this.deliveries.create({
      id: this.clock.id(),
      customerId: customer.id,
      ...valid.value,
      status: 'PENDING',
      productId: null,
      quantity: null,
      createdAt: this.clock.now().toISOString(),
    })
  }

  async getDelivery(id: string) {
    if (!isUuid(id)) return err(validation('Invalid delivery'))
    const delivery = await this.deliveries.findById(id)
    if (!delivery) return err(notFound('Delivery not found'))
    return ok(delivery)
  }

  async listDeliveries(customerId?: string) {
    if (customerId && !isUuid(customerId)) return err(validation('Invalid customer'))
    return ok(await this.deliveries.list(customerId))
  }

  async updateDelivery(id: string, patch: Partial<DeliveryInput>) {
    if (!isUuid(id)) return err(validation('Invalid delivery'))
    const current = await this.deliveries.findById(id)
    if (!current) return err(notFound('Delivery not found'))
    if (current.status !== 'PENDING') return err(conflict('The delivery can no longer be edited'))
    const hasChange = patch.addressLine || patch.city || patch.region || patch.postalCode
    if (!hasChange) return err(validation('Nothing to update'))
    const valid = validateDelivery({
      addressLine: patch.addressLine ?? current.addressLine,
      city: patch.city ?? current.city,
      region: patch.region ?? current.region,
      postalCode: patch.postalCode ?? current.postalCode,
    })
    if (!valid.ok) return valid
    return this.deliveries.update(id, valid.value)
  }

  async createPending(input: CreatePendingInput): Promise<Result<TransactionView>> {
    if (!isUuid(input.customerId) || !isUuid(input.deliveryId) || !isUuid(input.productId)) {
      return err(validation('Invalid identifiers'))
    }
    const customer = await this.customers.findById(input.customerId)
    if (!customer) return err(notFound('Customer not found'))
    const delivery = await this.deliveries.findById(input.deliveryId)
    if (!delivery) return err(notFound('Delivery not found'))
    if (delivery.customerId !== customer.id) return err(validation('The delivery does not belong to the customer'))
    if (delivery.status !== 'PENDING') return err(conflict('The delivery is not pending'))
    const linked = await this.transactions.findByDeliveryId(delivery.id)
    if (linked) return err(conflict('The delivery already has a transaction'))
    const product = await this.products.findById(input.productId)
    if (!product) return err(notFound('Product not found'))
    if (product.stock < input.quantity) return err(conflict('Not enough units in stock'))

    const created = await andThen(quote(product.priceCents, input.quantity), (amounts) => {
      const stamp = this.clock.now().getTime().toString(36).toUpperCase()
      const suffix = this.clock.id().replace(/-/g, '').slice(0, 8).toUpperCase()
      return this.transactions.create({
        id: this.clock.id(),
        reference: `TX-${stamp}-${suffix}`,
        customerId: customer.id,
        deliveryId: delivery.id,
        productId: product.id,
        quantity: input.quantity,
        ...amounts,
        status: 'PENDING',
        createdAt: this.clock.now().toISOString(),
      })
    })
    if (!created.ok) return created
    return ok(toView(created.value, delivery))
  }

  async listTransactions(customerId?: string) {
    if (customerId && !isUuid(customerId)) return err(validation('Invalid customer'))
    return ok(await this.transactions.list(customerId))
  }

  async getTransaction(id: string): Promise<Result<TransactionView>> {
    if (!isUuid(id)) return err(validation('Invalid transaction'))
    const transaction = await this.transactions.findById(id)
    if (!transaction) return err(notFound('Transaction not found'))
    if (transaction.status === 'PENDING' && transaction.externalId) {
      const charge = await this.gateway.getCharge(transaction.externalId)
      if (charge.ok && isFinalStatus(charge.value.status)) {
        return this.applyFinal(transaction, charge.value, transaction.cardBrand, transaction.cardLastFour)
      }
    }
    return this.viewOf(transaction)
  }

  async pay(transactionId: string, input: PayInput): Promise<Result<TransactionView>> {
    if (input.acceptedTerms !== true || input.acceptedPersonalData !== true) {
      return err(validation('Accept the terms and the personal data policy'))
    }
    if (!Number.isInteger(input.installments) || input.installments < 1 || input.installments > 12) {
      return err(validation('Installments must be between 1 and 12'))
    }
    const card = validateCard(input.card, this.clock.now())
    if (!card.ok) return card
    if (!isUuid(transactionId)) return err(validation('Invalid transaction'))

    const transaction = await this.transactions.findById(transactionId)
    if (!transaction) return err(notFound('Transaction not found'))
    if (transaction.status !== 'PENDING') return err(conflict('The transaction is already finished'))

    const product = await this.products.findById(transaction.productId)
    if (!product) return err(notFound('Product not found'))
    if (product.stock < transaction.quantity) return err(conflict('Not enough units in stock'))

    const customer = await this.customers.findById(transaction.customerId)
    if (!customer) return err(notFound('Customer not found'))

    if (transaction.externalId) {
      const existing = await this.gateway.getCharge(transaction.externalId)
      if (!existing.ok) return existing
      const waited = isFinalStatus(existing.value.status) ? existing : await this.waitForFinal(existing.value)
      if (!waited.ok) return waited
      return this.applyFinal(transaction, waited.value, transaction.cardBrand, transaction.cardLastFour)
    }

    const policies = await this.gateway.getPolicies()
    if (!policies.ok) return policies
    const token = await this.gateway.tokenizeCard(card.value)
    if (!token.ok) return token

    const signature = integritySignature({
      reference: transaction.reference,
      amountInCents: transaction.totalCents,
      currency: transaction.currency,
      secret: this.integritySecret,
    })
    const charge = await this.gateway.createCharge({
      acceptanceToken: policies.value.termsToken,
      acceptPersonalAuth: policies.value.personalDataToken,
      amountInCents: transaction.totalCents,
      currency: transaction.currency,
      customerEmail: customer.email,
      reference: transaction.reference,
      signature,
      cardToken: token.value.id,
      installments: input.installments,
    })
    if (!charge.ok) {
      await this.transactions.settle(transaction.id, {
        status: 'ERROR',
        statusMessage: charge.error.message,
        cardBrand: token.value.brand,
        cardLastFour: token.value.lastFour,
      })
      return charge
    }

    const attached = await this.transactions.attachCharge(transaction.id, {
      externalId: charge.value.id,
      cardBrand: token.value.brand,
      cardLastFour: token.value.lastFour,
    })
    if (!attached.ok) return attached

    const finalCharge = await this.waitForFinal(charge.value)
    if (!finalCharge.ok) return finalCharge
    return this.applyFinal(attached.value, finalCharge.value, token.value.brand, token.value.lastFour)
  }

  private async waitForFinal(first: Charge): Promise<Result<Charge>> {
    let current = first
    for (let attempt = 0; attempt < 8; attempt += 1) {
      if (isFinalStatus(current.status)) return ok(current)
      await this.clock.sleep(400 + attempt * 200)
      const next = await this.gateway.getCharge(current.id)
      if (!next.ok) return next
      current = next.value
    }
    if (isFinalStatus(current.status)) return ok(current)
    return err(timeout('The payment is still in progress'))
  }

  private async applyFinal(
    transaction: Transaction,
    charge: Charge,
    brand: string | null,
    lastFour: string | null,
  ): Promise<Result<TransactionView>> {
    const status = normalizeStatus(charge.status)
    const settled = await this.transactions.settle(transaction.id, {
      status,
      externalId: charge.id,
      cardBrand: brand,
      cardLastFour: lastFour,
      statusMessage: charge.statusMessage,
    })
    if (!settled) {
      const current = await this.transactions.findById(transaction.id)
      if (!current) return err(notFound('Transaction not found'))
      return this.viewOf(current)
    }

    if (status !== 'APPROVED') {
      const delivery = await this.deliveries.update(transaction.deliveryId, {
        status: 'CANCELLED',
        productId: null,
        quantity: null,
      })
      if (!delivery.ok) return delivery
      return ok(toView(settled, delivery.value))
    }

    const decremented = await this.products.decrementStock(transaction.productId, transaction.quantity)
    if (!decremented) {
      const noted = await this.transactions.note(
        transaction.id,
        'Payment approved, but the product is out of stock',
      )
      const delivery = await this.deliveries.update(transaction.deliveryId, {
        status: 'CANCELLED',
        productId: null,
        quantity: null,
      })
      if (!delivery.ok) return delivery
      return ok(toView(noted ?? settled, delivery.value))
    }

    const delivery = await this.deliveries.update(transaction.deliveryId, {
      status: 'ASSIGNED',
      productId: transaction.productId,
      quantity: transaction.quantity,
    })
    if (!delivery.ok) return delivery
    return ok(toView(settled, delivery.value))
  }

  private async viewOf(transaction: Transaction): Promise<Result<TransactionView>> {
    const delivery = await this.deliveries.findById(transaction.deliveryId)
    if (!delivery) return err(notFound('Delivery not found'))
    return ok(toView(transaction, delivery))
  }
}
