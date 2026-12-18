import { detectBrand, digitsOnly, luhnOk } from './card'
import { CardForm, CustomerForm, DeliveryForm } from '../types'

export interface CheckoutDraft {
  customer: CustomerForm
  delivery: DeliveryForm
  card: CardForm
  acceptedTerms: boolean
  acceptedPersonalData: boolean
}

export function validateCheckout(draft: CheckoutDraft, now = new Date()): Record<string, string> {
  const errors: Record<string, string> = {}
  const name = draft.customer.fullName.trim().replace(/\s+/g, ' ')
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'-]{1,79}$/.test(name)) {
    errors.fullName = 'Nombre inválido'
  }
  const email = draft.customer.email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Correo inválido'
  const phone = draft.customer.phone.replace(/[\s()-]/g, '')
  if (!/^\+?\d{7,15}$/.test(phone)) errors.phone = 'Teléfono inválido'

  const address = draft.delivery.addressLine.trim()
  if (address.length < 5 || address.length > 120) errors.addressLine = 'Dirección inválida'
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'-]{1,59}$/.test(draft.delivery.city.trim())) {
    errors.city = 'Ciudad inválida'
  }
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'-]{1,59}$/.test(draft.delivery.region.trim())) {
    errors.region = 'Departamento inválido'
  }
  if (!/^\d{4,10}$/.test(draft.delivery.postalCode.trim())) errors.postalCode = 'Código postal inválido'

  const number = digitsOnly(draft.card.number)
  if (!luhnOk(number) || !detectBrand(number)) errors.number = 'Tarjeta Visa o Mastercard inválida'
  const month = Number(draft.card.expMonth)
  const year = Number(draft.card.expYear)
  const expiry = new Date(Date.UTC(2000 + year, month, 1))
  const current = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  if (!/^\d{2}$/.test(draft.card.expMonth) || !/^\d{2}$/.test(draft.card.expYear) || month < 1 || month > 12 || expiry <= current) {
    errors.expMonth = 'Fecha de vencimiento inválida'
  }
  if (!/^\d{3}$/.test(draft.card.cvc)) errors.cvc = 'CVC inválido'
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'-]{1,58}$/.test(draft.card.cardHolder.trim())) {
    errors.cardHolder = 'Titular inválido'
  }
  if (!draft.acceptedTerms) errors.acceptedTerms = 'Acepta el reglamento'
  if (!draft.acceptedPersonalData) errors.acceptedPersonalData = 'Acepta el tratamiento de datos'
  return errors
}
