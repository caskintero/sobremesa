import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { App } from '../src/App'
import { setApiUrl } from '../src/api'
import { createAppStore, patchDraft, saveDetails, selectProduct } from '../src/store'
import { SESSION_KEY } from '../src/session'
import { CardMark, ProductArt } from '../src/ui/art'

const LAMP = {
  id: '11111111-1111-4111-8111-111111111111',
  sku: 'nube',
  name: 'Lámpara de cerámica Nube',
  description: 'Luz cálida para la mesa.',
  priceCents: 8_900_000,
  currency: 'COP',
  stock: 8,
}

function json(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response)
}

function catalog(stock = 8) {
  return {
    products: [
      { ...LAMP, stock },
      { ...LAMP, id: '22222222-2222-4222-8222-222222222222', sku: 'paramo', name: 'Manta de lana', stock: 5, priceCents: 14_500_000 },
      { ...LAMP, id: '33333333-3333-4333-8333-333333333333', sku: 'andes', name: 'Set de café', stock: 12, priceCents: 6_200_000 },
    ],
    fees: { baseFeeCents: 200_000, deliveryFeeCents: 1_200_000, currency: 'COP' },
  }
}

const approved = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  reference: 'TX-DEMO-1',
  status: 'APPROVED',
  deliveryStatus: 'ASSIGNED',
  totalCents: 10_300_000,
  productAmountCents: 8_900_000,
  baseFeeCents: 200_000,
  deliveryFeeCents: 1_200_000,
  currency: 'COP',
  cardBrand: 'VISA',
  cardLastFour: '4242',
  statusMessage: null,
}

function mockApi(options?: { policies?: number; pay?: number; catalogFails?: boolean }) {
  let stock = 8
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    if (url.endsWith('/api/catalog')) {
      if (options?.catalogFails) return Promise.reject(new Error('red'))
      return json(catalog(stock))
    }
    if (url.endsWith('/api/policies')) {
      if (options?.policies) return json({ message: 'no' }, options.policies)
      return json({ termsPermalink: 'https://example.test/terms', personalDataPermalink: 'https://example.test/data' })
    }
    if (url.endsWith('/api/customers')) return json({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })
    if (url.endsWith('/api/deliveries')) return json({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' })
    if (method === 'POST' && url.endsWith('/api/transactions')) return json({ id: approved.id })
    if (url.includes('/payments')) {
      if (options?.pay) return json({ message: 'Fondos insuficientes' }, options.pay)
      stock = 7
      return json(approved)
    }
    if (url.includes('/api/transactions/')) return json(approved)
    return json({ message: 'missing' }, 404)
  }) as jest.Mock
}

function renderApp() {
  return render(
    <Provider store={createAppStore()}>
      <App />
    </Provider>,
  )
}

describe('checkout screens', () => {
  beforeEach(() => {
    localStorage.clear()
    setApiUrl('http://localhost:3000')
    mockApi()
  })

  it('pays with a card and returns to the updated stock', async () => {
    const user = userEvent.setup()
    renderApp()
    expect(await screen.findByRole('heading', { name: LAMP.name })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Más' }))
    await user.click(screen.getByRole('button', { name: /Manta/ }))
    await user.click(screen.getByRole('button', { name: /cerámica Nube/ }))
    await user.click(screen.getByRole('button', { name: 'Pagar con tarjeta' }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByText('Nombre inválido')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Número de tarjeta/), '4242424242424242')
    expect(screen.getByLabelText('Visa')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^Mes/), '12')
    await user.type(screen.getByLabelText(/^Año/), '30')
    await user.type(screen.getByLabelText(/^CVC/), '123')
    await user.type(screen.getByLabelText(/Titular/), 'Ada Lopez')
    await user.type(screen.getByLabelText(/^Nombre/), 'Ada Lopez')
    await user.type(screen.getByLabelText(/^Correo/), 'ada@example.com')
    await user.type(screen.getByLabelText(/^Teléfono/), '3001234567')
    await user.type(screen.getByLabelText(/^Dirección/), 'Calle 10 20 30')
    await user.type(screen.getByLabelText(/^Ciudad/), 'Bogota')
    await user.type(screen.getByLabelText(/^Departamento/), 'Cundinamarca')
    await user.type(screen.getByLabelText(/Código postal/), '110111')
    await user.click(screen.getByRole('radio', { name: '2' }))
    await user.click(screen.getByRole('checkbox', { name: /reglamento/ }))
    await user.click(screen.getByRole('checkbox', { name: /tratamiento/ }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Tarifa base')).toBeInTheDocument()
    expect(screen.getByText('Envío')).toBeInTheDocument()
    expect(localStorage.getItem(SESSION_KEY)).not.toContain('4242424242424242')
    await user.click(screen.getByRole('button', { name: 'Ver pedido' }))
    expect(screen.getByTestId('backdrop').className).toContain('is-revealed')
    await user.click(screen.getByRole('button', { name: 'Pagar ahora' }))
    expect(await screen.findByText('Pago aprobado')).toBeInTheDocument()
    expect(screen.getByTestId('payment-result')).toHaveTextContent('TX-DEMO-1')
    await user.click(screen.getByRole('button', { name: 'Volver a la tienda' }))
    expect(await screen.findByText('7 unidades')).toBeInTheDocument()
  })

  it('recovers when the catalog or the contracts fail', async () => {
    mockApi({ catalogFails: true })
    const user = userEvent.setup()
    const view = renderApp()
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    mockApi()
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { name: LAMP.name })).toBeInTheDocument()
    view.unmount()

    mockApi({ policies: 500 })
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Pagar con tarjeta' }))
    expect(await screen.findByText('No se pudieron cargar los contratos')).toBeInTheDocument()
  })

  it('keeps the summary when the provider rejects the card', async () => {
    mockApi({ pay: 422 })
    const user = userEvent.setup()
    const store = createAppStore()
    store.dispatch(selectProduct(LAMP.id))
    store.dispatch(patchDraft({
      customer: { fullName: 'Ada Lopez', email: 'ada@example.com', phone: '3001234567' },
      delivery: { addressLine: 'Calle 10 20 30', city: 'Bogota', region: 'Cundinamarca', postalCode: '110111' },
      acceptedTerms: true,
      acceptedPersonalData: true,
    }))
    store.dispatch(saveDetails({ number: '4242424242424242', cvc: '123', expMonth: '12', expYear: '30', cardHolder: 'Ada Lopez' }))
    render(
      <Provider store={store}>
        <App />
      </Provider>,
    )
    await screen.findByText('Tarifa base')
    await user.click(screen.getByRole('button', { name: 'Pagar ahora' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Fondos insuficientes')
    expect(screen.getByText('Tarifa base')).toBeInTheDocument()
  })
})

describe('marks', () => {
  it('draws the fallback art and the mastercard mark', () => {
    render(
      <div>
        <ProductArt sku="otro" />
        <CardMark brand="MASTERCARD" />
        <CardMark brand={null} />
      </div>,
    )
    expect(screen.getByLabelText('Producto')).toBeInTheDocument()
    expect(screen.getByLabelText('Mastercard')).toBeInTheDocument()
  })
})
