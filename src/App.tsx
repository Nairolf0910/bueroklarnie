import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminRoute } from './components/AdminRoute';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { ToastProvider } from './components/ui/Toast';

import { Landing } from './pages/Landing';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { Dashboard } from './pages/Dashboard';
import { Upload } from './pages/Upload';
import { Requests } from './pages/Requests';
import { RequestDetail } from './pages/RequestDetail';
import { NewRequest } from './pages/NewRequest';
import { Notifications } from './pages/Notifications';
import { Profile } from './pages/Profile';
import { Contact } from './pages/Contact';
import { FAQ } from './pages/FAQ';
import { Impressum } from './pages/Impressum';
import { Datenschutz } from './pages/Datenschutz';

import { AdminDashboard } from '../src/admin/pages/AdminDashboard';
import { AdminAuftragDetail } from '../src/admin/pages/AdminAuftragDetail';

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <OfflineBanner />
        {/* Toast global überall verfügbar */}
        <ToastProvider />
        <div className="min-h-screen flex flex-col">
          <Header />
          <main className="flex-1">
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
            </Routes>
          </main>
          <Footer />
        </div>
      </Router>
    </AuthProvider>
  );
}
