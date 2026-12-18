import React from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { App } from './App'
import { setApiUrl } from './api'
import { store } from './store'
import './styles.css'

setApiUrl(import.meta.env.VITE_API_URL || 'http://localhost:3000')

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <React.StrictMode>
      <Provider store={store}>
        <App />
      </Provider>
    </React.StrictMode>,
  )
}
