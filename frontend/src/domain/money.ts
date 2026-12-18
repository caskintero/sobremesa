import { Fees } from '../types'

export interface Preview {
  productAmountCents: number
  baseFeeCents: number
  deliveryFeeCents: number
  totalCents: number
}

export function formatCop(cents: number): string {
  const pesos = Math.round(cents / 100)
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(pesos)
}

export function preview(unitPriceCents: number, quantity: number, fees: Fees): Preview {
  const productAmountCents = unitPriceCents * quantity
  return {
    productAmountCents,
    baseFeeCents: fees.baseFeeCents,
    deliveryFeeCents: fees.deliveryFeeCents,
    totalCents: productAmountCents + fees.baseFeeCents + fees.deliveryFeeCents,
  }
}
