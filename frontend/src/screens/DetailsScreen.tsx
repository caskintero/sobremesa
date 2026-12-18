import { FormEvent, useEffect, useState } from 'react'
import { getPolicies } from '../api'
import { detectBrand, digitsOnly, formatCardNumber } from '../domain/card'
import { validateCheckout } from '../domain/form'
import { backToProduct, patchDraft, saveDetails, useAppDispatch, useAppSelector } from '../store'
import { CardMark } from '../ui/art'
import { Stepper, StoreHeader } from '../ui/bits'

export function DetailsScreen() {
  const dispatch = useAppDispatch()
  const checkout = useAppSelector((state) => state.checkout)
  const [cardNumber, setCardNumber] = useState(checkout.card?.number ?? '')
  const [cvc, setCvc] = useState(checkout.card?.cvc ?? '')
  const [expMonth, setExpMonth] = useState(checkout.card?.expMonth ?? '')
  const [expYear, setExpYear] = useState(checkout.card?.expYear ?? '')
  const [cardHolder, setCardHolder] = useState(checkout.card?.cardHolder ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [policies, setPolicies] = useState<{ termsPermalink: string; personalDataPermalink: string } | null>(null)
  const [policyError, setPolicyError] = useState('')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dispatch(backToProduct())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch])

  useEffect(() => {
    getPolicies()
      .then((next) => {
        setPolicies(next)
        setPolicyError('')
      })
      .catch(() => setPolicyError('No se pudieron cargar los contratos'))
  }, [])

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const card = { number: digitsOnly(cardNumber), cvc, expMonth, expYear, cardHolder }
    const nextErrors = validateCheckout({
      customer: checkout.customer,
      delivery: checkout.delivery,
      card,
      acceptedTerms: checkout.acceptedTerms,
      acceptedPersonalData: checkout.acceptedPersonalData,
    })
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    dispatch(saveDetails(card))
  }

  const brand = detectBrand(digitsOnly(cardNumber))

  return (
    <div className="modal-root">
      <form className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="details-title" onSubmit={onSubmit}>
        <StoreHeader subtitle="Datos de pago y entrega" />
        <Stepper index={1} />
        <h1 id="details-title">Tarjeta y entrega</h1>
        <label>
          Número de tarjeta
          <span className="card-row">
            <input
              inputMode="numeric"
              autoComplete="cc-number"
              value={formatCardNumber(cardNumber)}
              onChange={(event) => setCardNumber(digitsOnly(event.target.value).slice(0, 16))}
            />
            <CardMark brand={brand} />
          </span>
          {errors.number && <small className="field-error">{errors.number}</small>}
        </label>
        <div className="split">
          <label>
            Mes
            <input inputMode="numeric" autoComplete="cc-exp-month" value={expMonth} maxLength={2} onChange={(event) => setExpMonth(digitsOnly(event.target.value).slice(0, 2))} />
          </label>
          <label>
            Año
            <input inputMode="numeric" autoComplete="cc-exp-year" value={expYear} maxLength={2} onChange={(event) => setExpYear(digitsOnly(event.target.value).slice(0, 2))} />
          </label>
        </div>
        {errors.expMonth && <small className="field-error">{errors.expMonth}</small>}
        <div className="split">
          <label>
            CVC
            <input inputMode="numeric" autoComplete="cc-csc" value={cvc} maxLength={3} onChange={(event) => setCvc(digitsOnly(event.target.value).slice(0, 3))} />
            {errors.cvc && <small className="field-error">{errors.cvc}</small>}
          </label>
          <label>
            Titular de la tarjeta
            <input autoComplete="cc-name" value={cardHolder} onChange={(event) => setCardHolder(event.target.value)} />
            {errors.cardHolder && <small className="field-error">{errors.cardHolder}</small>}
          </label>
        </div>
        <label>
          Nombre
          <input
            autoComplete="name"
            value={checkout.customer.fullName}
            onChange={(event) => dispatch(patchDraft({ customer: { ...checkout.customer, fullName: event.target.value } }))}
          />
          {errors.fullName && <small className="field-error">{errors.fullName}</small>}
        </label>
        <label>
          Correo
          <input
            type="email"
            autoComplete="email"
            value={checkout.customer.email}
            onChange={(event) => dispatch(patchDraft({ customer: { ...checkout.customer, email: event.target.value } }))}
          />
          {errors.email && <small className="field-error">{errors.email}</small>}
        </label>
        <label>
          Teléfono
          <input
            inputMode="tel"
            autoComplete="tel"
            value={checkout.customer.phone}
            onChange={(event) => dispatch(patchDraft({ customer: { ...checkout.customer, phone: event.target.value } }))}
          />
          {errors.phone && <small className="field-error">{errors.phone}</small>}
        </label>
        <label>
          Dirección
          <input
            autoComplete="street-address"
            value={checkout.delivery.addressLine}
            onChange={(event) => dispatch(patchDraft({ delivery: { ...checkout.delivery, addressLine: event.target.value } }))}
          />
          {errors.addressLine && <small className="field-error">{errors.addressLine}</small>}
        </label>
        <div className="split">
          <label>
            Ciudad
            <input
              value={checkout.delivery.city}
              onChange={(event) => dispatch(patchDraft({ delivery: { ...checkout.delivery, city: event.target.value } }))}
            />
            {errors.city && <small className="field-error">{errors.city}</small>}
          </label>
          <label>
            Departamento
            <input
              value={checkout.delivery.region}
              onChange={(event) => dispatch(patchDraft({ delivery: { ...checkout.delivery, region: event.target.value } }))}
            />
            {errors.region && <small className="field-error">{errors.region}</small>}
          </label>
        </div>
        <label>
          Código postal
          <input
            inputMode="numeric"
            value={checkout.delivery.postalCode}
            onChange={(event) => dispatch(patchDraft({ delivery: { ...checkout.delivery, postalCode: event.target.value } }))}
          />
          {errors.postalCode && <small className="field-error">{errors.postalCode}</small>}
        </label>
        <fieldset className="installments">
          <legend>Cuotas</legend>
          <div className="pills">
            {[1, 2, 3, 6, 12].map((value) => (
              <label key={value} className="pill">
                <input
                  type="radio"
                  name="installments"
                  value={value}
                  checked={checkout.installments === value}
                  onChange={() => dispatch(patchDraft({ installments: value }))}
                />
                <span>{value}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {policyError && <p className="alert">{policyError}</p>}
        <label className="check">
          <input
            type="checkbox"
            checked={checkout.acceptedTerms}
            onChange={(event) => dispatch(patchDraft({ acceptedTerms: event.target.checked }))}
          />
          <span>
            Acepto el reglamento de usuarios
            {policies && (
              <>
                {' '}
                <a href={policies.termsPermalink} target="_blank" rel="noreferrer">
                  ver documento
                </a>
              </>
            )}
          </span>
        </label>
        {errors.acceptedTerms && <small className="field-error">{errors.acceptedTerms}</small>}
        <label className="check">
          <input
            type="checkbox"
            checked={checkout.acceptedPersonalData}
            onChange={(event) => dispatch(patchDraft({ acceptedPersonalData: event.target.checked }))}
          />
          <span>
            Acepto el tratamiento de datos
            {policies && (
              <>
                {' '}
                <a href={policies.personalDataPermalink} target="_blank" rel="noreferrer">
                  ver documento
                </a>
              </>
            )}
          </span>
        </label>
        {errors.acceptedPersonalData && <small className="field-error">{errors.acceptedPersonalData}</small>}
        <div className="actions">
          <button className="button ghost" type="button" onClick={() => dispatch(backToProduct())}>
            Volver
          </button>
          <button className="button" type="submit">
            Continuar
          </button>
        </div>
      </form>
    </div>
  )
}
