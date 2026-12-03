import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import MfaGate from "./pages/MfaGate";
import LanguageProvider from "./i18n/LanguageProvider";
createRoot(document.getElementById('root')).render(
  <LanguageProvider>
    <MfaGate>
      <App />
    </MfaGate>
  </LanguageProvider>
)
