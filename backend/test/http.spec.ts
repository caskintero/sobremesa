import { ArgumentMetadata, ArgumentsHost, HttpException, ValidationPipe } from '@nestjs/common'
import { CheckoutFacade } from '../src/application/checkout'
import { notFound, provider, timeout, validation, conflict } from '../src/domain/errors'
import { err, ok } from '../src/domain/result'
import { AllExceptionsFilter } from '../src/infrastructure/http/all-exceptions.filter'
import {
  CatalogController,
  CustomersController,
  DeliveriesController,
  HealthController,
  PoliciesController,
  ProductsController,
  TransactionsController,
} from '../src/infrastructure/http/controllers'
import { CreateCustomerDto, PayDto } from '../src/infrastructure/http/dto'
import { originAllowed } from '../src/infrastructure/http/origin'
import { httpStatus, unwrap } from '../src/infrastructure/http/unwrap'

const ID = '11111111-1111-4111-8111-111111111111'

function facade(methods: Record<string, unknown>): CheckoutFacade {
  return methods as unknown as CheckoutFacade
}

describe('http adapters', () => {
  it('accepts the edge header only when a secret is configured', () => {
    expect(originAllowed(undefined, '')).toBe(true)
    expect(originAllowed('secret', 'secret')).toBe(true)
    expect(originAllowed(undefined, 'secret')).toBe(false)
  })

  it('maps result codes to http statuses', () => {
    expect(httpStatus('validation')).toBe(400)
    expect(httpStatus('not_found')).toBe(404)
    expect(httpStatus('conflict')).toBe(409)
    expect(httpStatus('provider')).toBe(502)
    expect(httpStatus('timeout')).toBe(504)
    expect(httpStatus('other' as 'validation')).toBe(500)
    expect(unwrap(ok({ id: 1 }))).toEqual({ id: 1 })
    expect(() => unwrap(err(notFound('no')))).toThrow(HttpException)
    expect(() => unwrap(err(validation('bad')))).toThrow(HttpException)
    expect(() => unwrap(err(conflict('busy')))).toThrow(HttpException)
    expect(() => unwrap(err(provider('down')))).toThrow(HttpException)
    expect(() => unwrap(err(timeout('wait')))).toThrow(HttpException)
  })

  it('formats known and unknown exceptions', () => {
    const filter = new AllExceptionsFilter()
    const response = { status: jest.fn().mockReturnThis(), json: jest.fn() }
    const host = { switchToHttp: () => ({ getResponse: () => response }) } as unknown as ArgumentsHost
    filter.catch(new HttpException('nope', 400), host)
    filter.catch(new HttpException({ message: 'invalid' }, 422), host)
    filter.catch(new Error('secret 4242424242424242'), host)
    expect(response.json).toHaveBeenCalledWith({ message: 'nope' })
    expect(response.json).toHaveBeenCalledWith({ message: 'Unexpected error' })
    expect(JSON.stringify(response.json.mock.calls)).not.toContain('4242424242424242')
  })

  it('delegates each route to the use case', async () => {
    const checkout = facade({
      listProducts: async () => ok([{ id: ID }]),
      getProduct: async () => err(notFound('Product not found')),
      getCatalog: async () => ok({ products: [], fees: { baseFeeCents: 1, deliveryFeeCents: 2, currency: 'COP' } }),
      getPolicies: async () => ok({ termsPermalink: 'https://example.test/t', personalDataPermalink: 'https://example.test/p' }),
      createCustomer: async () => ok({ id: ID }),
      getCustomer: async () => ok({ id: ID }),
      createDelivery: async () => ok({ id: ID }),
      listDeliveries: async () => ok([]),
      getDelivery: async () => ok({ id: ID }),
      updateDelivery: async () => ok({ id: ID }),
      createPending: async () => ok({ id: ID, reference: 'TX-1' }),
      listTransactions: async () => ok([]),
      getTransaction: async () => ok({ id: ID }),
      pay: async () => ok({ id: ID, status: 'APPROVED' }),
    })
    const products = new ProductsController(checkout)
    await expect(products.list()).resolves.toEqual([{ id: ID }])
    await expect(products.get(ID)).rejects.toBeInstanceOf(HttpException)
    await expect(new CatalogController(checkout).get()).resolves.toMatchObject({ fees: { currency: 'COP' } })
    await expect(new PoliciesController(checkout).get()).resolves.toMatchObject({ termsPermalink: 'https://example.test/t' })
    const customers = new CustomersController(checkout)
    await expect(customers.create({ fullName: 'Ada Lopez', email: 'ada@example.com', phone: '3001234567' })).resolves.toEqual({ id: ID })
    await expect(customers.get(ID)).resolves.toEqual({ id: ID })
    const deliveries = new DeliveriesController(checkout)
    await expect(deliveries.create({ customerId: ID, addressLine: 'Calle 10 20', city: 'Bogota', region: 'Cundinamarca', postalCode: '110111' })).resolves.toEqual({ id: ID })
    await expect(deliveries.list(ID)).resolves.toEqual([])
    await expect(deliveries.get(ID)).resolves.toEqual({ id: ID })
    await expect(deliveries.update(ID, { city: 'Cali' })).resolves.toEqual({ id: ID })
    const transactions = new TransactionsController(checkout)
    await expect(transactions.create({ customerId: ID, deliveryId: ID, productId: ID, quantity: 1 })).resolves.toMatchObject({ reference: 'TX-1' })
    await expect(transactions.list()).resolves.toEqual([])
    await expect(transactions.get(ID)).resolves.toEqual({ id: ID })
    await expect(
      transactions.pay(ID, {
        card: { number: '4242424242424242', cvc: '123', expMonth: '12', expYear: '30', cardHolder: 'Ada Lopez' },
        installments: 1,
        acceptedTerms: true,
        acceptedPersonalData: true,
      }),
    ).resolves.toMatchObject({ status: 'APPROVED' })
    const health = new HealthController({ query: async () => ({ rows: [{ ok: 1 }], rowCount: 1 }) })
    await expect(health.get()).resolves.toEqual({ status: 'ok' })
  })

  it('validates request bodies', async () => {
    const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
    const meta = (metatype: unknown): ArgumentMetadata => ({ type: 'body', metatype: metatype as ArgumentMetadata['metatype'] })
    await expect(pipe.transform({ fullName: 'A', email: 'nope', phone: '1' }, meta(CreateCustomerDto))).rejects.toBeTruthy()
    const pay = await pipe.transform(
      {
        card: { number: '4242424242424242', cvc: '123', expMonth: '12', expYear: '30', cardHolder: 'Ada Lopez' },
        installments: 1,
        acceptedTerms: true,
        acceptedPersonalData: true,
      },
      meta(PayDto),
    )
    expect(pay.card.number).toBe('4242424242424242')
    await expect(pipe.transform({ ...pay, extra: true }, meta(PayDto))).rejects.toBeTruthy()
  })
})
