import { useEffect, useState } from 'react'
import { formatCop, preview } from '../domain/money'
import { backToDetails, payForOrder, useAppDispatch, useAppSelector } from '../store'
import { ProductArt } from '../ui/art'

export function SummaryScreen() {
  const dispatch = useAppDispatch()
  const checkout = useAppSelector((state) => state.checkout)
  const catalog = useAppSelector((state) => state.catalog)
  const [revealed, setRevealed] = useState(false)
  const product = catalog.products.find((item) => item.id === checkout.productId) ?? catalog.products[0]

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dispatch(backToDetails())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch])

  if (!checkout.card) {
    return (
      <main className="screen">
        <p>Vuelve a escribir la tarjeta para continuar.</p>
        <button className="button" type="button" onClick={() => dispatch(backToDetails())}>
          Volver a los datos
        </button>
      </main>
    )
  }

  if (!product || !catalog.fees) {
    return (
      <main className="screen">
        <p>Cargando el resumen…</p>
      </main>
    )
  }

  const amounts = preview(product.priceCents, checkout.quantity, catalog.fees)

  return (
    <div className={revealed ? 'backdrop is-revealed' : 'backdrop'} data-testid="backdrop">
      <section className="backdrop-back">
        <p className="brand">Sobremesa</p>
        <h1>{product.name}</h1>
        <p>
          {checkout.quantity} {checkout.quantity === 1 ? 'unidad' : 'unidades'} · {checkout.customer.fullName}
        </p>
        <p>Revisa el cobro antes de pagar.</p>
        <ProductArt sku={product.sku} />
      </section>
      <section className="backdrop-front" role="dialog" aria-modal="true" aria-labelledby="summary-title">
        <button className="reveal" type="button" onClick={() => setRevealed((value) => !value)}>
          {revealed ? 'Ver resumen' : 'Ver pedido'}
        </button>
        <h2 id="summary-title">Resumen del pago</h2>
        <dl className="totals">
          <div>
            <dt>Valor del producto</dt>
            <dd>{formatCop(amounts.productAmountCents)}</dd>
          </div>
          <div>
            <dt>Tarifa base</dt>
            <dd>{formatCop(amounts.baseFeeCents)}</dd>
          </div>
          <div>
            <dt>Envío</dt>
            <dd>{formatCop(amounts.deliveryFeeCents)}</dd>
          </div>
          <div className="grand">
            <dt>Total</dt>
            <dd>{formatCop(amounts.totalCents)}</dd>
          </div>
        </dl>
        <p className="muted">
          {checkout.card.cardHolder} · {checkout.card.number.slice(-4)} · {checkout.installments} cuota
          {checkout.installments > 1 ? 's' : ''}
        </p>
        {checkout.error && (
          <p className="alert" role="alert">
            {checkout.error}
          </p>
        )}
        <div className="pay-bar">
          <button className="button ghost" type="button" onClick={() => dispatch(backToDetails())}>
            Corregir datos
          </button>
          <button className="button" type="button" disabled={checkout.paying} onClick={() => dispatch(payForOrder())}>
            {checkout.paying ? 'Pagando…' : 'Pagar ahora'}
          </button>
        </div>
      </section>
    </div>
  )
}
