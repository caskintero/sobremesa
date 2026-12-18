import { CardForm, CustomerForm, DeliveryForm, PaymentResult, Step } from './types'

export const SESSION_KEY = 'sobremesa.checkout.v1'

export interface CheckoutState {
  step: Step
  productId: string | null
  quantity: number
  customer: CustomerForm
  delivery: DeliveryForm
  card: CardForm | null
  installments: number
  acceptedTerms: boolean
  acceptedPersonalData: boolean
  transactionId: string | null
  result: PaymentResult | null
  paying: boolean
  error: string | null
}

export const emptyCustomer = (): CustomerForm => ({ fullName: '', email: '', phone: '' })
export const emptyDelivery = (): DeliveryForm => ({ addressLine: '', city: '', region: '', postalCode: '' })

export function initialCheckout(): CheckoutState {
  return {
    step: 'product',
    productId: null,
    quantity: 1,
    customer: emptyCustomer(),
    delivery: emptyDelivery(),
    card: null,
    installments: 1,
    acceptedTerms: false,
    acceptedPersonalData: false,
    transactionId: null,
    result: null,
    paying: false,
    error: null,
  }
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function clampQuantity(value: unknown): number {
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1) return 1
  return Math.min(number, 10)
}

export function sanitizeSession(input: unknown): CheckoutState {
  const base = initialCheckout()
  if (!input || typeof input !== 'object') return base
  const raw = input as Record<string, unknown>
  const steps: Step[] = ['product', 'details', 'summary', 'result']
  let step: Step = steps.includes(raw.step as Step) ? (raw.step as Step) : 'product'
  const customerRaw = (raw.customer ?? {}) as Record<string, unknown>
  const deliveryRaw = (raw.delivery ?? {}) as Record<string, unknown>
  const result = raw.result && typeof raw.result === 'object' ? (raw.result as PaymentResult) : null
  const transactionId = typeof raw.transactionId === 'string' ? raw.transactionId : null
  if (step === 'summary') step = 'details'
  if (step === 'result' && !result && !transactionId) step = 'product'
  return {
    ...base,
    step,
    productId: typeof raw.productId === 'string' ? raw.productId : null,
    quantity: clampQuantity(raw.quantity),
    customer: {
      fullName: text(customerRaw.fullName),
      email: text(customerRaw.email),
      phone: text(customerRaw.phone),
    },
    delivery: {
      addressLine: text(deliveryRaw.addressLine),
      city: text(deliveryRaw.city),
      region: text(deliveryRaw.region),
      postalCode: text(deliveryRaw.postalCode),
    },
    card: null,
    installments: clampQuantity(raw.installments),
    acceptedTerms: raw.acceptedTerms === true,
    acceptedPersonalData: raw.acceptedPersonalData === true,
    transactionId,
    result,
  }
}

export function loadSession(): CheckoutState {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return initialCheckout()
    return sanitizeSession(JSON.parse(raw))
  } catch {
    return initialCheckout()
  }
}

export function saveSession(state: CheckoutState): void {
  const snapshot = {
    step: state.step,
    productId: state.productId,
    quantity: state.quantity,
    customer: state.customer,
    delivery: state.delivery,
    installments: state.installments,
    acceptedTerms: state.acceptedTerms,
    acceptedPersonalData: state.acceptedPersonalData,
    transactionId: state.transactionId,
    result: state.result,
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(snapshot))
}
