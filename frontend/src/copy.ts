const API_COPY: Record<string, string> = {
  'Invalid card number': 'Número de tarjeta inválido',
  'Only Visa and Mastercard are accepted': 'Solo se aceptan Visa y Mastercard',
  'Invalid expiry date': 'Fecha de vencimiento inválida',
  'The card is expired': 'La tarjeta está vencida',
  'Invalid CVC': 'CVC inválido',
  'Invalid cardholder name': 'Nombre del titular inválido',
  'Invalid name': 'Nombre inválido',
  'Invalid email': 'Correo inválido',
  'Invalid phone': 'Teléfono inválido',
  'Invalid address': 'Dirección inválida',
  'Invalid city': 'Ciudad inválida',
  'Invalid region': 'Departamento inválido',
  'Invalid postal code': 'Código postal inválido',
  'Quantity must be between 1 and 10': 'La cantidad debe estar entre 1 y 10',
  'Invalid product price': 'El precio del producto es inválido',
  'Invalid product': 'Producto inválido',
  'Product not found': 'Producto no encontrado',
  'Invalid customer': 'Cliente inválido',
  'Customer not found': 'Cliente no encontrado',
  'Invalid delivery': 'Entrega inválida',
  'Delivery not found': 'Entrega no encontrada',
  'The delivery can no longer be edited': 'La entrega ya no se puede editar',
  'Nothing to update': 'No hay datos para actualizar',
  'Invalid identifiers': 'Identificadores inválidos',
  'The delivery does not belong to the customer': 'La entrega no pertenece al cliente',
  'The delivery is not pending': 'La entrega no está pendiente',
  'The delivery already has a transaction': 'La entrega ya tiene una transacción',
  'Not enough units in stock': 'No hay unidades suficientes',
  'Invalid transaction': 'Transacción inválida',
  'Transaction not found': 'Transacción no encontrada',
  'Accept the terms and the personal data policy': 'Acepta los términos y el tratamiento de datos',
  'Installments must be between 1 and 12': 'Las cuotas deben estar entre 1 y 12',
  'The transaction is already finished': 'La transacción ya finalizó',
  'The payment is still in progress': 'El pago sigue en proceso',
  'Payment approved, but the product is out of stock': 'Pago aprobado, pero el producto ya no tiene inventario',
  'Customer was not created': 'No se pudo crear el cliente',
  'Delivery was not created': 'No se pudo crear la entrega',
  'Delivery was not updated': 'No se pudo actualizar la entrega',
  'Transaction was not created': 'No se pudo crear la transacción',
  'Transaction is not pending': 'La transacción no está pendiente',
  'The record already exists': 'El registro ya existe',
  'Unexpected error': 'Error inesperado',
  'Invalid PORT': 'Puerto inválido',
  'The provider did not return the acceptance documents': 'El proveedor no entregó los documentos de aceptación',
  'The provider did not return the card token': 'El proveedor no entregó el token de la tarjeta',
  'The provider did not return the payment status': 'El proveedor no entregó el estado del pago',
  'Payment provider is unavailable': 'El proveedor de pagos no está disponible',
}

const DELIVERY_COPY: Record<string, string> = {
  ASSIGNED: 'asignada',
  PENDING: 'pendiente',
  CANCELLED: 'cancelada',
}

export function forBuyer(message: string): string {
  const exact = API_COPY[message]
  if (exact) return exact
  const responded = /^Payment provider responded (\d+)$/.exec(message)
  if (responded) return `El proveedor de pagos respondió ${responded[1]}`
  const missing = /^Missing environment variables: (.+)$/.exec(message)
  if (missing) return `Faltan variables de entorno: ${missing[1]}`
  return message
}

export function deliveryLabel(status: string): string {
  return DELIVERY_COPY[status] ?? status.toLowerCase()
}
