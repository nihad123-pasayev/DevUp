import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import MfaGate from "./pages/MfaGate";
import LanguageProvider from "./i18n/LanguageProvider";
import ThemeProvider from "./theme/ThemeProvider";
import { protectCode } from "./i18n/protectCode";
import { warnConsole } from "./consoleWarning.js";
protectCode();
warnConsole();
createRoot(document.getElementById('root')).render(
  <ThemeProvider>
    <LanguageProvider>
      <MfaGate>
        <App />
      </MfaGate>
    </LanguageProvider>
  </ThemeProvider>
)
