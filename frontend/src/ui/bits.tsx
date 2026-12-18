const STEPS = ['Producto', 'Datos', 'Resumen', 'Estado']

export function StoreHeader({ subtitle }: { subtitle?: string }) {
  return (
    <header className="top">
      <p className="brand">Sobremesa</p>
      <p className="subtitle">{subtitle ?? 'Objetos para quedarse'}</p>
    </header>
  )
}

export function Stepper({ index }: { index: number }) {
  return (
    <ol className="stepper" aria-label="Pasos de la compra">
      {STEPS.map((label, step) => {
        const state = step === index ? 'is-current' : step < index ? 'is-done' : 'is-upcoming'
        return (
          <li key={label} className={state} aria-current={step === index ? 'step' : undefined}>
            <span className="step-mark" aria-hidden="true">
              {step + 1}
            </span>
            <span className="step-label">{label}</span>
          </li>
        )
      })}
    </ol>
  )
}
