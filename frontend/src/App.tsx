import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AboutPage } from './pages/AboutPage';
import { SchedulePage } from './pages/SchedulePage';
import { CoachesPage } from './pages/CoachesPage';
import { ContactPage } from './pages/ContactPage';
import { FAQPage } from './pages/FAQPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PricingPage } from './pages/PricingPage';

// Loaded only when someone opens one, because Material UI is large and the public pages don't use it.
const AccountLayout = lazy(async () => ({
  default: (await import('./account/AccountLayout')).AccountLayout,
}));
const AccountPage = lazy(async () => ({ default: (await import('./pages/AccountPage')).AccountPage }));
const ConfirmEmailPage = lazy(async () => ({ default: (await import('./pages/ConfirmEmailPage')).ConfirmEmailPage }));
const ForgotPasswordPage = lazy(async () => ({ default: (await import('./pages/ForgotPasswordPage')).ForgotPasswordPage }));
const LoginPage = lazy(async () => ({ default: (await import('./pages/LoginPage')).LoginPage }));
const SetPasswordPage = lazy(async () => ({ default: (await import('./pages/SetPasswordPage')).SetPasswordPage }));
const SignUpPage = lazy(async () => ({ default: (await import('./pages/SignUpPage')).SignUpPage }));
const ManagePage = lazy(async () => ({ default: (await import('./pages/ManagePage')).ManagePage }));

function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="coaches" element={<CoachesPage />} />
        <Route path="schedule" element={<SchedulePage />} />
        <Route path="classes" element={<Navigate to="/schedule" replace />} />
        <Route path="pricing" element={<PricingPage />} />
        <Route path="faq" element={<FAQPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route
          element={
            <Suspense fallback={<p role="status">Loading…</p>}>
              <AccountLayout />
            </Suspense>
          }
        >
          <Route path="login" element={<LoginPage />} />
          <Route path="sign-up" element={<SignUpPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="set-password" element={<SetPasswordPage />} />
          <Route path="confirm-email" element={<ConfirmEmailPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="manage/*" element={<ManagePage />} />
        </Route>
        <Route path="home" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
