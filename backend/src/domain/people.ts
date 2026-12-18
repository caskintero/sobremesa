import { validation } from './errors'
import { err, ok, Result } from './result'

export interface CustomerInput {
  fullName: string
  email: string
  phone: string
}

export interface DeliveryInput {
  addressLine: string
  city: string
  region: string
  postalCode: string
}

export interface NormalizedCustomer {
  fullName: string
  email: string
  phone: string
}

export interface NormalizedDelivery {
  addressLine: string
  city: string
  region: string
  postalCode: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID_RE.test(value)
}

export function validateCustomer(input: CustomerInput): Result<NormalizedCustomer> {
  const fullName = (input.fullName ?? '').trim().replace(/\s+/g, ' ')
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'-]{1,79}$/.test(fullName)) {
    return err(validation('Invalid name'))
  }
  const email = (input.email ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    return err(validation('Invalid email'))
  }
  const phone = (input.phone ?? '').replace(/[\s()-]/g, '')
  if (!/^\+?\d{7,15}$/.test(phone)) return err(validation('Invalid phone'))
  return ok({ fullName, email, phone })
}

export function validateDelivery(input: DeliveryInput): Result<NormalizedDelivery> {
  const addressLine = (input.addressLine ?? '').trim().replace(/\s+/g, ' ')
  if (addressLine.length < 5 || addressLine.length > 120) return err(validation('Invalid address'))
  const city = (input.city ?? '').trim().replace(/\s+/g, ' ')
  const region = (input.region ?? '').trim().replace(/\s+/g, ' ')
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'-]{1,59}$/.test(city)) {
    return err(validation('Invalid city'))
  }
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ .'-]{1,59}$/.test(region)) {
    return err(validation('Invalid region'))
  }
  const postalCode = (input.postalCode ?? '').trim()
  if (!/^\d{4,10}$/.test(postalCode)) return err(validation('Invalid postal code'))
  return ok({ addressLine, city, region, postalCode })
}
