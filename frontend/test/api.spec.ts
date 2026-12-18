import { getApiUrl, getCatalog, setApiUrl } from '../src/api'
import { createAppStore, patchDraft, payForOrder, saveDetails, selectProduct, transactionCreated } from '../src/store'

describe('api client', () => {
  beforeEach(() => {
    localStorage.clear()
    setApiUrl('http://localhost:3000/')
    expect(getApiUrl()).toBe('http://localhost:3000')
  })

  it('surfaces the provider message and a fallback', async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 400, json: async () => ({ message: 'Invalid email' }) })) as jest.Mock
    await expect(getCatalog()).rejects.toThrow('Correo inválido')
    global.fetch = jest.fn(async () => ({ ok: false, status: 422, json: async () => ({ message: 'Fondos insuficientes' }) })) as jest.Mock
    await expect(getCatalog()).rejects.toThrow('Fondos insuficientes')
    global.fetch = jest.fn(async () => ({ ok: false, status: 502, json: async () => ({ message: 'Payment provider responded 502' }) })) as jest.Mock
    await expect(getCatalog()).rejects.toThrow('El proveedor de pagos respondió 502')
    global.fetch = jest.fn(async () => ({ ok: false, status: 500, json: async () => { throw new Error('nope') } })) as jest.Mock
    await expect(getCatalog()).rejects.toThrow('No se pudo completar la solicitud')
  })

  it('reuses a pending transaction when the buyer retries', async () => {
    const calls: string[] = []
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input))
      return { ok: true, status: 200, json: async () => ({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', reference: 'TX-1', status: 'APPROVED', deliveryStatus: 'ASSIGNED', totalCents: 1, productAmountCents: 1, baseFeeCents: 0, deliveryFeeCents: 0, currency: 'COP', cardBrand: 'VISA', cardLastFour: '4242', statusMessage: null }) }
    }) as jest.Mock
    const store = createAppStore()
    store.dispatch(selectProduct('11111111-1111-4111-8111-111111111111'))
    store.dispatch(transactionCreated('cccccccc-cccc-4ccc-8ccc-cccccccccccc'))
    store.dispatch(patchDraft({
      customer: { fullName: 'Ada Lopez', email: 'ada@example.com', phone: '3001234567' },
      delivery: { addressLine: 'Calle 10', city: 'Bogota', region: 'Cundinamarca', postalCode: '110111' },
      acceptedTerms: true,
      acceptedPersonalData: true,
    }))
    store.dispatch(saveDetails({ number: '4242424242424242', cvc: '123', expMonth: '12', expYear: '30', cardHolder: 'Ada Lopez' }))
    await store.dispatch(payForOrder())
    expect(calls.some((url) => url.includes('/customers'))).toBe(false)
    expect(calls.some((url) => url.includes('/payments'))).toBe(true)
  })
})
