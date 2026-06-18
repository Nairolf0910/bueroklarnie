import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminRoute } from './components/AdminRoute';
import { Header } from './components/Header';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { ToastProvider } from './components/ui/Toast';
import { Loader2 } from 'lucide-react';

import { Landing } from './pages/Landing';
import { Login } from './pages/Login';
import { NotFound } from './pages/NotFound';

const Register = lazy(() => import('./pages/Register').then(m => ({ default: m.Register })));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword').then(m => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import('./pages/ResetPassword').then(m => ({ default: m.ResetPassword })));
const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const Upload = lazy(() => import('./pages/Upload').then(m => ({ default: m.Upload })));
const Requests = lazy(() => import('./pages/Requests').then(m => ({ default: m.Requests })));
const RequestDetail = lazy(() => import('./pages/RequestDetail').then(m => ({ default: m.RequestDetail })));
const NewRequest = lazy(() => import('./pages/NewRequest').then(m => ({ default: m.NewRequest })));
const Notifications = lazy(() => import('./pages/Notifications').then(m => ({ default: m.Notifications })));
const Profile = lazy(() => import('./pages/Profile').then(m => ({ default: m.Profile })));
const Contact = lazy(() => import('./pages/Contact').then(m => ({ default: m.Contact })));
const FAQ = lazy(() => import('./pages/FAQ').then(m => ({ default: m.FAQ })));
const Impressum = lazy(() => import('./pages/Impressum').then(m => ({ default: m.Impressum })));
const Datenschutz = lazy(() => import('./pages/Datenschutz').then(m => ({ default: m.Datenschutz })));
const AdminDashboard = lazy(() => import('../src/admin/pages/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const AdminAuftragDetail = lazy(() => import('../src/admin/pages/AdminAuftragDetail').then(m => ({ default: m.AdminAuftragDetail })));

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center">
    <Loader2 className="w-10 h-10 animate-spin text-petrol-600" />
  </div>
);

// Routen auf denen der globale Header NICHT gezeigt wird
// (haben eigene Navigation eingebaut)
const ROUTES_WITHOUT_HEADER = ['/'];

function AppLayout() {
  const location = useLocation();
  const showHeader = !ROUTES_WITHOUT_HEADER.includes(location.pathname);

  return (
    <div className="min-h-screen flex flex-col">
      {showHeader && <Header />}
      <main className="flex-1">
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/registrieren" element={<Register />} />
            <Route path="/passwort-vergessen" element={<ForgotPassword />} />
            <Route path="/passwort-reset" element={<ResetPassword />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/impressum" element={<Impressum />} />
            <Route path="/datenschutz" element={<Datenschutz />} />
            <Route path="/kontakt" element={<Contact />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/upload" element={<Upload />} />
              <Route path="/requests" element={<Requests />} />
              <Route path="/requests/:id" element={<RequestDetail />} />
              <Route path="/request/new" element={<NewRequest />} />
              <Route path="/benachrichtigungen" element={<Notifications />} />
              <Route path="/profil" element={<Profile />} />
            </Route>
            <Route element={<AdminRoute />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/requests/:id" element={<AdminAuftragDetail />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <OfflineBanner />
        <ToastProvider />
        <AppLayout />
      </Router>
    </AuthProvider>
  );
}
