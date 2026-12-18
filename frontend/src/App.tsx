import { useEffect } from 'react'
import { DetailsScreen } from './screens/DetailsScreen'
import { ProductScreen } from './screens/ProductScreen'
import { ResultScreen } from './screens/ResultScreen'
import { SummaryScreen } from './screens/SummaryScreen'
import { loadCatalog, refreshTransaction, useAppDispatch, useAppSelector } from './store'

export function App() {
  const dispatch = useAppDispatch()
  const step = useAppSelector((state) => state.checkout.step)
  const transactionId = useAppSelector((state) => state.checkout.transactionId)

  useEffect(() => {
    dispatch(loadCatalog())
  }, [dispatch])

  useEffect(() => {
    window.history.replaceState(null, '', `#/${step}`)
  }, [step])

  useEffect(() => {
    if (step === 'result' && transactionId) dispatch(refreshTransaction(transactionId))
  }, [dispatch, step, transactionId])

  return (
    <div className="app">
      {step === 'product' && <ProductScreen />}
      {step === 'details' && <DetailsScreen />}
      {step === 'summary' && <SummaryScreen />}
      {step === 'result' && <ResultScreen />}
    </div>
  )
}
