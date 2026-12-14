import { lazy, Suspense } from 'react'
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
// The admin panel is the same code on its own address (the devup-admin Vercel project)
const isAdmin =
  import.meta.env.VITE_ADMIN_APP === "1" || window.location.hostname.startsWith("devup-admin");
// eslint-disable-next-line react-refresh/only-export-components
const AdminApp = lazy(() => import("./admin/AdminApp.jsx"));
createRoot(document.getElementById('root')).render(
  <ThemeProvider>
    <LanguageProvider>
      <MfaGate>
        {isAdmin ? (
          <Suspense fallback={null}>
            <AdminApp />
          </Suspense>
        ) : (
          <App />
        )}
      </MfaGate>
    </LanguageProvider>
  </ThemeProvider>
)
