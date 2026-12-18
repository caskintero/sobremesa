import { useEffect, useState } from 'react'
import { deliveryLabel, forBuyer } from '../copy'
import { formatCop } from '../domain/money'
import { retryFromResult, returnToStore, useAppDispatch, useAppSelector } from '../store'
import { Stepper, StoreHeader } from '../ui/bits'

const COPY: Record<string, { title: string; body: string }> = {
  APPROVED: { title: 'Pago aprobado', body: 'El pedido quedó asignado para entrega.' },
  DECLINED: { title: 'Pago rechazado', body: 'No se descontó el inventario.' },
  ERROR: { title: 'No se completó el pago', body: 'Puedes intentar con otra tarjeta.' },
  VOIDED: { title: 'Pago anulado', body: 'No se descontó el inventario.' },
  PENDING: { title: 'El pago sigue en proceso', body: 'Conservamos el número de transacción.' },
}

export function ResultScreen() {
  const dispatch = useAppDispatch()
  const result = useAppSelector((state) => state.checkout.result)
  const [seconds, setSeconds] = useState(20)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSeconds((current) => (current <= 0 ? 0 : current - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (seconds === 0) dispatch(returnToStore())
  }, [dispatch, seconds])

  const copy = COPY[result?.status ?? ''] ?? COPY.ERROR

  return (
    <main className="screen result">
      <StoreHeader subtitle="Estado del pago" />
      <Stepper index={3} />
      <p className={`status status-${(result?.status ?? 'error').toLowerCase()}`}>{copy.title}</p>
      <h1>{copy.body}</h1>
      {result && (
        <>
          <p className="reference" data-testid="payment-result">
            {result.reference}
          </p>
          <p className="price">{formatCop(result.totalCents)}</p>
          {result.cardLastFour && (
            <p className="muted">
              {result.cardBrand} ···· {result.cardLastFour}
            </p>
          )}
          {result.statusMessage && <p className="muted">{forBuyer(result.statusMessage)}</p>}
          <p className="muted">Entrega: {deliveryLabel(result.deliveryStatus)}</p>
        </>
      )}
      <p className="muted">Volvemos a la tienda en {seconds} s</p>
      <div className="actions">
        <button className="button ghost" type="button" onClick={() => dispatch(retryFromResult())}>
          Volver a los datos
        </button>
        <button className="button" type="button" onClick={() => dispatch(returnToStore())}>
          Volver a la tienda
        </button>
      </div>
    </main>
  )
}
