import React from 'react'
import ReactDOM from 'react-dom/client'
import { ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
import App from './App.jsx'
import './index.css'
import { applyTheme, onSystemThemeChange } from './lib/theme'

applyTheme()
onSystemThemeChange(() => {})

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
        <ToastContainer position="bottom-center" theme="dark" limit={3} newestOnTop />
    </React.StrictMode>,
)
