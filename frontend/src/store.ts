import { configureStore, createAsyncThunk, createSlice, Middleware, PayloadAction } from '@reduxjs/toolkit'
import { TypedUseSelectorHook, useDispatch, useSelector } from 'react-redux'
import {
  createCustomer,
  createDelivery,
  createTransaction,
  getCatalog,
  getTransaction,
  pay,
} from './api'
import {
  CheckoutState,
  initialCheckout,
  loadSession,
  saveSession,
  sanitizeSession,
} from './session'
import { CardForm, CustomerForm, DeliveryForm, Fees, PaymentResult, Product } from './types'

interface CatalogState {
  products: Product[]
  fees: Fees | null
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
}

const catalogInitial: CatalogState = { products: [], fees: null, status: 'idle', error: null }

const catalogSlice = createSlice({
  name: 'catalog',
  initialState: catalogInitial,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadCatalog.pending, (state) => {
        state.status = 'loading'
        state.error = null
      })
      .addCase(loadCatalog.fulfilled, (state, action) => {
        state.status = 'ready'
        state.products = action.payload.products
        state.fees = action.payload.fees
      })
      .addCase(loadCatalog.rejected, (state, action) => {
        state.status = 'error'
        state.error = action.error.message ?? 'No se pudo cargar la tienda'
      })
  },
})

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckout(),
  reducers: {
    hydrate(state, action: PayloadAction<CheckoutState>) {
      return sanitizeSession(action.payload)
    },
    selectProduct(state, action: PayloadAction<string>) {
      state.productId = action.payload
      state.quantity = 1
    },
    setQuantity(state, action: PayloadAction<number>) {
      state.quantity = Math.min(10, Math.max(1, action.payload))
    },
    openDetails(state, action: PayloadAction<string>) {
      state.productId = action.payload
      state.step = 'details'
      state.error = null
    },
    patchDraft(
      state,
      action: PayloadAction<{
        customer?: CustomerForm
        delivery?: DeliveryForm
        installments?: number
        acceptedTerms?: boolean
        acceptedPersonalData?: boolean
      }>,
    ) {
      if (action.payload.customer) state.customer = action.payload.customer
      if (action.payload.delivery) state.delivery = action.payload.delivery
      if (action.payload.installments) state.installments = action.payload.installments
      if (action.payload.acceptedTerms !== undefined) state.acceptedTerms = action.payload.acceptedTerms
      if (action.payload.acceptedPersonalData !== undefined) {
        state.acceptedPersonalData = action.payload.acceptedPersonalData
      }
    },
    saveDetails(state, action: PayloadAction<CardForm>) {
      state.card = action.payload
      state.step = 'summary'
      state.error = null
    },
    backToDetails(state) {
      state.step = 'details'
      state.error = null
    },
    backToProduct(state) {
      state.step = 'product'
      state.error = null
    },
    retryFromResult(state) {
      state.step = 'details'
      state.card = null
      state.result = null
      state.transactionId = null
      state.paying = false
      state.error = null
      state.acceptedTerms = false
      state.acceptedPersonalData = false
    },
    transactionCreated(state, action: PayloadAction<string>) {
      state.transactionId = action.payload
    },
    resetToProduct(state) {
      state.step = 'product'
      state.card = null
      state.result = null
      state.transactionId = null
      state.paying = false
      state.error = null
      state.acceptedTerms = false
      state.acceptedPersonalData = false
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(payForOrder.pending, (state) => {
        state.paying = true
        state.error = null
      })
      .addCase(payForOrder.fulfilled, (state, action) => {
        state.paying = false
        state.result = action.payload
        state.step = 'result'
        state.card = null
      })
      .addCase(payForOrder.rejected, (state, action) => {
        state.paying = false
        state.error = action.error.message ?? 'No se pudo pagar'
      })
      .addCase(refreshTransaction.fulfilled, (state, action) => {
        state.result = action.payload
      })
  },
})

export const {
  hydrate,
  selectProduct,
  setQuantity,
  openDetails,
  patchDraft,
  saveDetails,
  backToDetails,
  backToProduct,
  retryFromResult,
  transactionCreated,
  resetToProduct,
} = checkoutSlice.actions

export const loadCatalog = createAsyncThunk('catalog/load', async () => getCatalog())

export const refreshTransaction = createAsyncThunk('checkout/refresh', async (id: string) => getTransaction(id))

export async function runPayment(
  read: () => CheckoutState,
  dispatch: (action: ReturnType<typeof transactionCreated>) => void,
): Promise<PaymentResult> {
  const state = read()
  if (!state.productId) throw new Error('Elige un producto')
  if (!state.card) throw new Error('Vuelve a escribir la tarjeta')
  let transactionId = state.transactionId
  if (!transactionId) {
    const customer = await createCustomer(state.customer)
    const delivery = await createDelivery({ customerId: customer.id, ...state.delivery })
    const created = await createTransaction({
      customerId: customer.id,
      deliveryId: delivery.id,
      productId: state.productId,
      quantity: state.quantity,
    })
    transactionId = created.id
    dispatch(transactionCreated(transactionId))
  }
  const current = read()
  if (!current.card) throw new Error('Vuelve a escribir la tarjeta')
  return pay(transactionId, {
    card: current.card,
    installments: current.installments,
    acceptedTerms: current.acceptedTerms,
    acceptedPersonalData: current.acceptedPersonalData,
  })
}

export const payForOrder = createAsyncThunk('checkout/pay', async (_, api) => {
  return runPayment(
    () => (api.getState() as { checkout: CheckoutState }).checkout,
    api.dispatch,
  )
})

export const returnToStore = createAsyncThunk('checkout/return', async (_, api) => {
  api.dispatch(resetToProduct())
  await api.dispatch(loadCatalog())
})

const persistCheckout: Middleware = (storeApi) => (next) => (action) => {
  const result = next(action)
  saveSession((storeApi.getState() as { checkout: CheckoutState }).checkout)
  return result
}

export function createAppStore() {
  return configureStore({
    reducer: {
      catalog: catalogSlice.reducer,
      checkout: checkoutSlice.reducer,
    },
    preloadedState: { checkout: loadSession() },
    middleware: (getDefault) => getDefault().concat(persistCheckout),
  })
}

export type AppStore = ReturnType<typeof createAppStore>
export type RootState = ReturnType<AppStore['getState']>
export type AppDispatch = AppStore['dispatch']

export const useAppDispatch = () => useDispatch<AppDispatch>()
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector

export const store = createAppStore()
