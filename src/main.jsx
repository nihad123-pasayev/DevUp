import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import MfaGate from "./pages/MfaGate";
import SiteBanner from "./SiteBanner.jsx";
import LanguageProvider from "./i18n/LanguageProvider";
import ThemeProvider from "./theme/ThemeProvider";
import { protectCode } from "./i18n/protectCode";
import { warnConsole } from "./consoleWarning.js";
import { isAdminSite } from "./admin/isAdmin.js";
protectCode();
warnConsole();
// eslint-disable-next-line react-refresh/only-export-components
const AdminApp = lazy(() => import("./admin/AdminApp.jsx"));
createRoot(document.getElementById('root')).render(
  <ThemeProvider>
    <LanguageProvider>
      <MfaGate>
        {isAdminSite ? (
          <Suspense fallback={null}>
            <AdminApp />
          </Suspense>
        ) : (
          <>
            <App />
            <SiteBanner />
          </>
        )}
      </MfaGate>
    </LanguageProvider>
  </ThemeProvider>
)
