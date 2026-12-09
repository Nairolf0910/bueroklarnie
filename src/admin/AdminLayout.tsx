import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  FileText,
  Upload,
  MessageCircle,
  ClipboardList,
  FileCheck,
  LogOut,
  Menu,
  X,
  HelpCircle,
  Settings,
  Mail,
  ChevronRight,
  GraduationCap,
  UserCog,
  PackageCheck,
  FileSpreadsheet,
  ExternalLink,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { useAuth } from '../context/useAuth';
import { supabase } from '../lib/supabase';

const navigation = [
  { name: 'Dashboard',  href: '/admin',            icon: LayoutDashboard, exact: true },
  { name: 'Kunden',     href: '/admin/kunden',      icon: Users },
  { name: 'Aufträge',   href: '/admin/auftraege',   icon: FileText },
  { name: 'Dateien',    href: '/admin/dateien',     icon: Upload },
  { name: 'Belegakten & PDFs', href: '/admin/belegakten', icon: PackageCheck },
  { name: 'Kontakte',   href: '/admin/kontakte',    icon: Mail },
  { name: 'Notizen',    href: '/admin/notizen',     icon: MessageCircle },
  { name: 'Aufgaben',   href: '/admin/aufgaben',    icon: ClipboardList },
  { name: 'FAQ',        href: '/admin/faq',         icon: HelpCircle },
  { name: 'Inhalte',    href: '/admin/inhalte',     icon: Settings },
  { name: 'Schulung',   href: '/admin/schulung',    icon: GraduationCap },
  { name: 'Büro-Team', href: '/admin/team',        icon: UserCog },
];

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [neuCount, setNeuCount] = useState(0);
  const { signOut, profile } = useAuth();
  const location = useLocation();

  // Aktiven Nav-Eintrag für Breadcrumb ermitteln
  const currentNav = navigation.find(item =>
    item.exact
      ? location.pathname === item.href
      : location.pathname.startsWith(item.href + '/') || location.pathname === item.href
  ) ?? navigation[0];

  useEffect(() => {
    supabase
      .from('contact_messages')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'neu')
      .then(({ count }) => setNeuCount(count ?? 0));
  }, []);

  // Sidebar bei Routenwechsel schließen
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-anthracite-50">
      {/* Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed left-0 bottom-0 w-64 bg-dark-blue-900 text-white z-50 flex flex-col transform transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ top: 'env(safe-area-inset-top, 0px)' }}
      >
        {/* Sidebar Header */}
        <div
          className="flex items-center justify-between px-5 border-b border-white/10 flex-shrink-0"
          style={{ height: 'calc(64px + env(safe-area-inset-top, 0px))', paddingTop: 'env(safe-area-inset-top, 0px)' }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-petrol-500 rounded-lg flex items-center justify-center">
              <FileCheck className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-white tracking-tight">BüroKlarNie</span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            aria-label="Menü schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-5 pb-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Navigation</p>
        </div>

        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto">
          {navigation.map((item) => (
            <NavLink
              key={item.name}
              to={item.href}
              end={item.exact}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-petrol-600 text-white shadow-lg shadow-petrol-900/30'
                    : 'text-white/60 hover:bg-white/8 hover:text-white'
                }`
              }
            >
              <item.icon className="w-4 h-4 flex-shrink-0" />
              <span className="flex-1">{item.name}</span>
              {item.name === 'Kontakte' && neuCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-petrol-400 text-white text-xs font-bold">
                  {neuCount}
                </span>
              )}
            </NavLink>
          ))}
          <a
            href="/admin-app/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-white/60 hover:bg-white/8 hover:text-white transition-all"
          >
            <FileSpreadsheet className="w-4 h-4 flex-shrink-0" />
            <span className="flex-1">Buchhaltung & Sicherungen</span>
            <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
          </a>
        </nav>

        {/* User + Abmelden */}
        <div className="flex-shrink-0 p-3 border-t border-white/10">
          <div className="flex items-center gap-3 px-3 py-2.5 mb-1">
            <div className="w-8 h-8 rounded-full bg-petrol-600 flex items-center justify-center text-sm font-bold text-white flex-shrink-0">
              {profile?.full_name?.charAt(0)?.toUpperCase() || 'A'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{profile?.full_name || 'Admin'}</p>
              <p className="text-xs text-white/40 truncate">{profile?.email || ''}</p>
            </div>
          </div>
          <button
            onClick={signOut}
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-white/60 hover:bg-red-500/15 hover:text-red-400 transition-all"
          >
            <LogOut className="w-4 h-4" />
            Abmelden
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Top Header */}
        <header
          className="sticky z-30 bg-white/90 backdrop-blur-sm border-b border-anthracite-200 flex items-center px-4 lg:px-8 gap-4"
          style={{
            top: 'env(safe-area-inset-top, 0px)',
            paddingTop: 'env(safe-area-inset-top, 0px)',
            height: 'calc(64px + env(safe-area-inset-top, 0px))',
          }}
        >
          {/* Hamburger – nur mobile */}
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden p-2 rounded-lg hover:bg-anthracite-100 transition-colors flex-shrink-0"
            aria-label="Menü öffnen"
          >
            <Menu className="w-5 h-5 text-anthracite-600" />
          </button>

          {/* Dynamischer Breadcrumb */}
          <div className="flex items-center gap-1.5 text-sm min-w-0">
            <span className="text-anthracite-400 flex-shrink-0">Admin</span>
            <ChevronRight className="w-3.5 h-3.5 text-anthracite-300 flex-shrink-0" />
            <span className="font-semibold text-dark-blue-900 truncate">{currentNav.name}</span>
          </div>

          <div className="ml-auto flex-shrink-0">
            <span className="hidden sm:block text-xs text-anthracite-400 bg-anthracite-100 px-3 py-1.5 rounded-full">
              Backoffice
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 pb-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
