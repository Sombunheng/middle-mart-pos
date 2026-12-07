
import React from 'react'
import ReactDOM from 'react-dom/client'

import App from './App'
// Khmer font, bundled with the app so it also works offline
import '@fontsource-variable/kantumruy-pro'
import './index.css'

ReactDOM.createRoot(
  document.getElementById('root')!
).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
