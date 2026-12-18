import { HttpPaymentGateway } from '../src/infrastructure/payments/gateway'
import { AppConfig } from '../src/infrastructure/config'

function config(base = 'https://pay.example.test/v1'): AppConfig {
  return {
    paymentBaseUrl: base,
    paymentPublicKey: 'pub-key',
    paymentPrivateKey: 'prv-key',
    paymentIntegritySecret: 'secret',
    databaseUrl: 'postgres://localhost/casa',
    databaseSsl: false,
    port: 3000,
    corsOrigin: 'http://localhost:5173',
  }
}

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === null ? '' : JSON.stringify(body)),
  } as Response
}

describe('payment gateway', () => {
  const fetchMock = jest.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    global.fetch = fetchMock
  })

  it('reads acceptance documents and tokenizes a card', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        data: {
          presigned_acceptance: { acceptance_token: 'terms', permalink: 'https://example.test/terms' },
          presigned_personal_data_auth: { acceptance_token: 'personal', permalink: 'https://example.test/personal' },
        },
      }),
    )
    const gateway = new HttpPaymentGateway(config())
    const policies = await gateway.getPolicies()
    expect(policies.ok && policies.value.termsPermalink).toBe('https://example.test/terms')
    expect(String(fetchMock.mock.calls[0][1].headers['x-merchant-public-key'])).toBe('pub-key')

    fetchMock.mockResolvedValueOnce(
      jsonResponse(201, { data: { id: 'tok_1', brand: 'VISA', last_four: '4242' } }),
    )
    const token = await gateway.tokenizeCard({
      number: '4242424242424242',
      cvc: '123',
      expMonth: '12',
      expYear: '30',
      cardHolder: 'Ada Lopez',
    })
    expect(token.ok && token.value.id).toBe('tok_1')
    const sent = JSON.parse(String(fetchMock.mock.calls[1][1].body))
    expect(sent.number).toBe('4242424242424242')
    expect(String(fetchMock.mock.calls[1][1].headers.Authorization)).toBe('Bearer pub-key')
  })

  it('creates a charge and reads it back', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, { data: { id: 'ch_1', status: 'PENDING', status_message: null } }))
      .mockResolvedValueOnce(jsonResponse(200, { data: { id: 99, status: 'APPROVED', status_message: 'ok' } }))
    const gateway = new HttpPaymentGateway(config('https://pay.example.test/v1/'))
    const created = await gateway.createCharge({
      acceptanceToken: 'terms',
      acceptPersonalAuth: 'personal',
      amountInCents: 1500,
      currency: 'COP',
      customerEmail: 'ada@example.com',
      reference: 'TX-1',
      signature: 'abc',
      cardToken: 'tok_1',
      installments: 1,
    })
    expect(created.ok && created.value.status).toBe('PENDING')
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    expect(body.payment_method.type).toBe('CARD')
    expect(body.signature).toBe('abc')
    expect(String(fetchMock.mock.calls[0][1].headers.Authorization)).toBe('Bearer prv-key')
    const loaded = await gateway.getCharge('ch/1')
    expect(loaded.ok && loaded.value.id).toBe('99')
    expect(String(fetchMock.mock.calls[1][0])).toContain('ch%2F1')
  })

  it('hides provider failures and card numbers', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(422, { error: { reason: 'card 4242424242424242 at pay.example.test' } }),
    )
    const gateway = new HttpPaymentGateway(config())
    const failed = await gateway.getPolicies()
    expect(failed.ok).toBe(false)
    if (failed.ok) return
    expect(failed.error.message).not.toContain('4242424242424242')
    expect(failed.error.message).not.toContain('pay.example.test')

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: {} }))
    expect((await gateway.tokenizeCard({ number: '1', cvc: '1', expMonth: '12', expYear: '30', cardHolder: 'A' })).ok).toBe(false)
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => 'not-json' } as Response)
    expect((await gateway.getCharge('x')).ok).toBe(false)
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => '' } as Response)
    expect((await gateway.getCharge('x')).ok).toBe(false)
    fetchMock.mockRejectedValueOnce(new Error('down'))
    expect((await gateway.getCharge('x')).ok).toBe(false)
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: {} }))
    expect((await new HttpPaymentGateway(config('not a url')).getPolicies()).ok).toBe(false)
  })
})
