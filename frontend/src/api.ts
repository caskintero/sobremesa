import { forBuyer } from './copy'
import { CardForm, Catalog, CustomerForm, DeliveryForm, PaymentResult } from './types'

let apiUrl = 'http://localhost:3000'

export function setApiUrl(url: string): void {
  apiUrl = url.replace(/\/$/, '')
}

export function getApiUrl(): string {
  return apiUrl
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = typeof body.message === 'string' ? forBuyer(body.message) : 'No se pudo completar la solicitud'
    throw new Error(message)
  }
  return body as T
}

export function getCatalog(): Promise<Catalog> {
  return request('/api/catalog')
}

export function getPolicies(): Promise<{ termsPermalink: string; personalDataPermalink: string }> {
  return request('/api/policies')
}

export function createCustomer(input: CustomerForm): Promise<{ id: string }> {
  return request('/api/customers', { method: 'POST', body: JSON.stringify(input) })
}

export function createDelivery(input: DeliveryForm & { customerId: string }): Promise<{ id: string }> {
  return request('/api/deliveries', { method: 'POST', body: JSON.stringify(input) })
}

export function createTransaction(input: {
  customerId: string
  deliveryId: string
  productId: string
  quantity: number
}): Promise<{ id: string }> {
  return request('/api/transactions', { method: 'POST', body: JSON.stringify(input) })
}

export function pay(
  transactionId: string,
  input: { card: CardForm; installments: number; acceptedTerms: boolean; acceptedPersonalData: boolean },
): Promise<PaymentResult> {
  return request(`/api/transactions/${transactionId}/payments`, { method: 'POST', body: JSON.stringify(input) })
}

export function getTransaction(transactionId: string): Promise<PaymentResult> {
  return request(`/api/transactions/${transactionId}`)
}
