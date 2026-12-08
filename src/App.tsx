import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminRoute } from './components/AdminRoute';
import { AdminLayout } from './admin/AdminLayout';
import { Header } from './components/Header';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { ToastProvider } from './components/ui/Toast';
import { Loader2 } from 'lucide-react';

import { Landing } from './pages/Landing';
import { Login } from './pages/Login';
import { NotFound } from './pages/NotFound';

const Register         = lazy(() => import('./pages/Register').then(m => ({ default: m.Register })));
const ForgotPassword   = lazy(() => import('./pages/ForgotPassword').then(m => ({ default: m.ForgotPassword })));
const ResetPassword    = lazy(() => import('./pages/ResetPassword').then(m => ({ default: m.ResetPassword })));
const Dashboard        = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const Upload           = lazy(() => import('./pages/Upload').then(m => ({ default: m.Upload })));
const Requests         = lazy(() => import('./pages/Requests').then(m => ({ default: m.Requests })));
const RequestDetail    = lazy(() => import('./pages/RequestDetail').then(m => ({ default: m.RequestDetail })));
const NewRequest       = lazy(() => import('./pages/NewRequest').then(m => ({ default: m.NewRequest })));
const Notifications    = lazy(() => import('./pages/Notifications').then(m => ({ default: m.Notifications })));
const Profile          = lazy(() => import('./pages/Profile').then(m => ({ default: m.Profile })));
const Contact          = lazy(() => import('./pages/Contact').then(m => ({ default: m.Contact })));
const FAQ              = lazy(() => import('./pages/FAQ').then(m => ({ default: m.FAQ })));
const Impressum        = lazy(() => import('./pages/Impressum').then(m => ({ default: m.Impressum })));
const Datenschutz      = lazy(() => import('./pages/Datenschutz').then(m => ({ default: m.Datenschutz })));
const AgbAcceptance    = lazy(() => import('./pages/AgbAcceptance').then(m => ({ default: m.AgbAcceptance })));

// Admin pages
const AdminDashboard     = lazy(() => import('./admin/pages/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const AdminKunden        = lazy(() => import('./admin/pages/AdminKunden').then(m => ({ default: m.AdminKunden })));
const AdminKundeDetail   = lazy(() => import('./admin/pages/AdminKundeDetail').then(m => ({ default: m.AdminKundeDetail })));
const AdminAuftraege     = lazy(() => import('./admin/pages/AdminAuftraege').then(m => ({ default: m.AdminAuftraege })));
const AdminAuftragDetail = lazy(() => import('./admin/pages/AdminAuftragDetail').then(m => ({ default: m.AdminAuftragDetail })));
const AdminDateien       = lazy(() => import('./admin/pages/AdminDateien').then(m => ({ default: m.AdminDateien })));
const AdminBelegakten    = lazy(() => import('./admin/pages/AdminBelegakten').then(m => ({ default: m.AdminBelegakten })));
const AdminKontakte      = lazy(() => import('./admin/pages/AdminKontakte').then(m => ({ default: m.AdminKontakte })));
const AdminNotizen       = lazy(() => import('./admin/pages/AdminNotizen').then(m => ({ default: m.AdminNotizen })));
const AdminAufgaben      = lazy(() => import('./admin/pages/AdminAufgaben').then(m => ({ default: m.AdminAufgaben })));
const AdminFAQ           = lazy(() => import('./admin/pages/AdminFAQ').then(m => ({ default: m.AdminFAQ })));
const AdminContent       = lazy(() => import('./admin/pages/AdminContent').then(m => ({ default: m.AdminContent })));
const AdminSchulung      = lazy(() => import('./admin/pages/AdminSchulung').then(m => ({ default: m.AdminSchulung })));
const AdminTeam          = lazy(() => import('./admin/pages/AdminTeam').then(m => ({ default: m.AdminTeam })));

// Zeigt die Ladeansicht für verzögert geladene Seiten an.
const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center">
    <Loader2 className="w-10 h-10 animate-spin text-petrol-600" />
  </div>
);

const ROUTES_WITHOUT_HEADER = ['/'];

// Stellt das gemeinsame Seitenlayout und die Routing-Zustände bereit.
function AppLayout() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');
  const showHeader = !ROUTES_WITHOUT_HEADER.includes(location.pathname) && !isAdminRoute;

  useEffect(() => {
    const pageMeta: Record<string, { title: string; description: string }> = {
      '/': {
        title: 'BüroKlarNie – Professionelle Beleg-Organisation für Selbstständige',
        description: 'BüroKlarNie organisiert und prüft Rechnungen, Quittungen und Belege für Selbstständige vor EÜR oder Steuerberater-Übergabe.',
      },
      '/login': { title: 'Anmelden | BüroKlarNie', description: 'Melden Sie sich bei Ihrem BüroKlarNie-Konto an.' },
      '/registrieren': { title: 'Registrieren | BüroKlarNie', description: 'Erstellen Sie Ihr BüroKlarNie-Konto und organisieren Sie Ihre Belege.' },
      '/dashboard': { title: 'Dashboard | BüroKlarNie', description: 'Übersicht über Ihre Aufträge, Belege und Rückfragen.' },
      '/requests': { title: 'Meine Aufträge | BüroKlarNie', description: 'Verwalten und verfolgen Sie Ihre Beleg- und Prüfungsaufträge.' },
      '/upload': { title: 'Belege hochladen | BüroKlarNie', description: 'Laden Sie Rechnungen, Quittungen und Kontoauszüge sicher hoch.' },
      '/faq': { title: 'Häufige Fragen | BüroKlarNie', description: 'Antworten zu Beleg-Organisation, Abläufen und Preisen.' },
      '/kontakt': { title: 'Kontakt | BüroKlarNie', description: 'Kontaktieren Sie BüroKlarNie für Fragen zu Ihrem Auftrag.' },
      '/impressum': { title: 'Impressum | BüroKlarNie', description: 'Rechtliche Anbieterinformationen zu BüroKlarNie.' },
      '/datenschutz': { title: 'Datenschutz | BüroKlarNie', description: 'Datenschutzhinweise und Informationen zur Datenverarbeitung.' },
      '/agb-zustimmung': { title: 'AGB-Zustimmung | BüroKlarNie', description: 'Lesen und bestätigen Sie die für Ihren Vertrag geltenden AGB.' },
    };

    const meta = pageMeta[location.pathname] ?? {
      title: 'BüroKlarNie',
      description: 'Professionelle Beleg-Organisation für Selbstständige.',
    };
    document.title = meta.title;

    let description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!description) {
      description = document.createElement('meta');
      description.name = 'description';
      document.head.appendChild(description);
    }
    description.content = meta.description;
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col">
      {showHeader && <Header />}
      <main className="flex-1">
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Public */}
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/registrieren" element={<Register />} />
            <Route path="/passwort-vergessen" element={<ForgotPassword />} />
            <Route path="/passwort-reset" element={<ResetPassword />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/impressum" element={<Impressum />} />
            <Route path="/datenschutz" element={<Datenschutz />} />
            <Route path="/kontakt" element={<Contact />} />

            {/* Protected user routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="/agb-zustimmung" element={<AgbAcceptance />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/upload" element={<Upload />} />
              <Route path="/requests" element={<Requests />} />
              <Route path="/requests/:id" element={<RequestDetail />} />
              <Route path="/request/new" element={<NewRequest />} />
              <Route path="/benachrichtigungen" element={<Notifications />} />
              <Route path="/profil" element={<Profile />} />
            </Route>

            {/* Admin routes – alle unter /admin via AdminLayout (Outlet) */}
            <Route element={<AdminRoute />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="kunden" element={<AdminKunden />} />
                <Route path="kunden/:id" element={<AdminKundeDetail />} />
                <Route path="auftraege" element={<AdminAuftraege />} />
                <Route path="auftraege/:id" element={<AdminAuftragDetail />} />
                <Route path="dateien" element={<AdminDateien />} />
                <Route path="belegakten" element={<AdminBelegakten />} />
                <Route path="kontakte" element={<AdminKontakte />} />
                <Route path="notizen" element={<AdminNotizen />} />
                <Route path="aufgaben" element={<AdminAufgaben />} />
                <Route path="faq" element={<AdminFAQ />} />
                <Route path="inhalte" element={<AdminContent />} />
                <Route path="schulung" element={<AdminSchulung />} />
                <Route path="team" element={<AdminTeam />} />
                <Route path="requests/:id" element={<AdminAuftragDetail />} />
              </Route>
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}

// Steuert die zentrale Anwendung und ihre Routen.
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
