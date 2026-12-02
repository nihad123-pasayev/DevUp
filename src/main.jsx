import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import MfaGate from "./pages/MfaGate";
createRoot(document.getElementById('root')).render(

<MfaGate>
  <App />
</MfaGate>
)
