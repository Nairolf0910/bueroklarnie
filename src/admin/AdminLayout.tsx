import { NavLink, Outlet } from 'react-router-dom';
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
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

const navigation = [
  { name: 'Dashboard',  href: '/admin',            icon: LayoutDashboard, exact: true },
  { name: 'Kunden',     href: '/admin/kunden',      icon: Users },
  { name: 'Aufträge',   href: '/admin/auftraege',   icon: FileText },
  { name: 'Dateien',    href: '/admin/dateien',     icon: Upload },
  { name: 'Kontakte',   href: '/admin/kontakte',    icon: Mail },
  { name: 'Notizen',    href: '/admin/notizen',     icon: MessageCircle },
  { name: 'Aufgaben',   href: '/admin/aufgaben',    icon: ClipboardList },
  { name: 'FAQ',        href: '/admin/faq',         icon: HelpCircle },
  { name: 'Inhalte',    href: '/admin/inhalte',     icon: Settings },
];

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [neuCount, setNeuCount] = useState(0);
  const { signOut, profile } = useAuth();

  useEffect(() => {
    supabase
      .from('contact_messages')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'neu')
      .then(({ count }) => setNeuCount(count ?? 0));
  }, []);

  return (
    <div className="min-h-screen bg-anthracite-50">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 bottom-0 w-64 bg-dark-blue-900 text-white z-50 flex flex-col transform transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Logo */}
        <div className="flex items-center justify-between h-16 px-5 border-b border-white/10 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-petrol-500 rounded-lg flex items-center justify-center">
              <FileCheck className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-white tracking-tight">BüroKlarNie</span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nav label */}
        <div className="px-5 pt-5 pb-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Navigation</p>
        </div>

        {/* Nav items */}
        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto">
          {navigation.map((item) => (
            <NavLink
              key={item.name}
              to={item.href}
              end={item.exact}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group ${
                  isActive
                    ? 'bg-petrol-600 text-white shadow-lg shadow-petrol-900/30'
                    : 'text-white/60 hover:bg-white/8 hover:text-white'
                }`
              }
            >
              <item.icon className="w-4.5 h-4.5 flex-shrink-0" />
              <span className="flex-1">{item.name}</span>
              {item.name === 'Kontakte' && neuCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-petrol-400 text-white text-xs font-bold">
                  {neuCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* User + Logout */}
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
        {/* Top bar */}
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-sm border-b border-anthracite-200 h-16 flex items-center px-4 lg:px-8 gap-4 flex-shrink-0">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden p-2 rounded-lg hover:bg-anthracite-100 transition-colors"
          >
            <Menu className="w-5 h-5 text-anthracite-600" />
          </button>

          {/* Breadcrumb */}
          <div className="flex items-center gap-1.5 text-sm">
            <span className="text-anthracite-400">Admin</span>
            <ChevronRight className="w-3.5 h-3.5 text-anthracite-300" />
            <span className="font-semibold text-dark-blue-900">Dashboard</span>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <span className="hidden sm:block text-xs text-anthracite-400 bg-anthracite-100 px-3 py-1.5 rounded-full">
              Backoffice
            </span>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 lg:p-8 pb-12">
          <Outlet />
        </main>

        {/* Admin footer */}
        <footer className="flex-shrink-0 border-t border-anthracite-200 bg-white px-4 lg:px-8 py-4">
          <p className="text-xs text-anthracite-400 text-center">
            BüroKlarNie Admin · Internes Backoffice · © {new Date().getFullYear()}
          </p>
        </footer>
      </div>
    </div>
  );
}
