import { validation } from './errors'
import { err, ok, Result } from './result'

export const BASE_FEE_CENTS = 200_000
export const DELIVERY_FEE_CENTS = 1_200_000
export const MAX_QUANTITY = 10

export interface Quote {
  productAmountCents: number
  baseFeeCents: number
  deliveryFeeCents: number
  totalCents: number
  currency: 'COP'
}

export function feeSchedule(): Pick<Quote, 'baseFeeCents' | 'deliveryFeeCents' | 'currency'> {
  return {
    baseFeeCents: BASE_FEE_CENTS,
    deliveryFeeCents: DELIVERY_FEE_CENTS,
    currency: 'COP',
  }
}

export function quote(unitPriceCents: number, quantity: number): Result<Quote> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    return err(validation('Quantity must be between 1 and 10'))
  }
  if (!Number.isInteger(unitPriceCents) || unitPriceCents < 1) {
    return err(validation('Invalid product price'))
  }
  const productAmountCents = unitPriceCents * quantity
  return ok({
    productAmountCents,
    baseFeeCents: BASE_FEE_CENTS,
    deliveryFeeCents: DELIVERY_FEE_CENTS,
    totalCents: productAmountCents + BASE_FEE_CENTS + DELIVERY_FEE_CENTS,
    currency: 'COP',
  })
}
