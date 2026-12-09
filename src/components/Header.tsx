import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, FileCheck, LogOut, User, ChevronDown, LayoutDashboard, ShieldCheck } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/useAuth';
import { NotificationDropdown } from './NotificationDropdown';

export function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const { user, profile, signOut, isAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const userMenuRef = useRef<HTMLDivElement>(null);

  const isActive = (path: string) => location.pathname === path;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setIsUserMenuOpen(false);
    setIsMenuOpen(false);
  }, [location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const initials = profile?.full_name
    ? profile.full_name.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase()
    : user?.email?.[0]?.toUpperCase() || 'K';

  return (
    <header
      className="bg-white/95 backdrop-blur-xl border-b border-anthracite-100 sticky z-50 shadow-[0_1px_10px_rgba(26,32,82,0.03)]"
      style={{
        top: 'env(safe-area-inset-top, 0px)',
        paddingTop: 'env(safe-area-inset-top, 0px)',
      }}
    >
      <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-petrol-50">
              <FileCheck className="w-5 h-5 text-petrol-700" />
            </span>
            <span className="text-lg font-bold tracking-tight text-dark-blue-900">BüroKlarNie</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-8">
            <Link
              to="/"
              className={`text-sm font-medium transition-colors ${
                isActive('/') ? 'text-petrol-600' : 'text-anthracite-600 hover:text-dark-blue-900'
              }`}
            >
              Startseite
            </Link>
            <Link
              to="/kontakt"
              className={`text-sm font-medium transition-colors ${
                isActive('/kontakt') ? 'text-petrol-600' : 'text-anthracite-600 hover:text-dark-blue-900'
              }`}
            >
              Kontakt
            </Link>

            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className={`text-sm font-medium transition-colors ${
                    isActive('/dashboard') ? 'text-petrol-600' : 'text-anthracite-600 hover:text-dark-blue-900'
                  }`}
                >
                  Dashboard
                </Link>

                <NotificationDropdown />

                <div className="relative pl-4 border-l border-anthracite-200" ref={userMenuRef}>
                  <button
                    onClick={() => setIsUserMenuOpen((v) => !v)}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-anthracite-50 transition-colors"
                    aria-label="Benutzermenu öffnen"
                  >
                    <div className="w-8 h-8 rounded-full bg-petrol-600 flex items-center justify-center text-white text-sm font-semibold flex-shrink-0">
                      {initials}
                    </div>
                    <div className="hidden lg:block text-left">
                      <p className="text-sm font-medium text-dark-blue-900 leading-tight">
                        {profile?.full_name?.split(' ')[0] || 'Konto'}
                      </p>
                      {isAdmin && (
                        <span className="inline-flex items-center px-1.5 py-0 rounded text-[10px] font-semibold bg-petrol-50 text-petrol-700">
                          Admin
                        </span>
                      )}
                    </div>
                    <ChevronDown className={`w-4 h-4 text-anthracite-400 transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2 w-56 bg-white border border-anthracite-200 rounded-xl shadow-lg py-1 z-50">
                      <div className="px-4 py-3 border-b border-anthracite-100">
                        <p className="text-sm font-semibold text-dark-blue-900 truncate">
                          {profile?.full_name || 'Kein Name'}
                        </p>
                        <p className="text-xs text-anthracite-500 truncate mt-0.5">{user.email}</p>
                        {profile?.company_name && (
                          <p className="text-xs text-anthracite-400 truncate">{profile.company_name}</p>
                        )}
                      </div>

                      <div className="py-1">
                        <Link
                          to="/profil"
                          className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                            isActive('/profil')
                              ? 'bg-petrol-50 text-petrol-700 font-medium'
                              : 'text-anthracite-700 hover:bg-anthracite-50'
                          }`}
                        >
                          <User className="w-4 h-4" />
                          Mein Profil
                        </Link>

                        <Link
                          to="/dashboard"
                          className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                            isActive('/dashboard')
                              ? 'bg-petrol-50 text-petrol-700 font-medium'
                              : 'text-anthracite-700 hover:bg-anthracite-50'
                          }`}
                        >
                          <LayoutDashboard className="w-4 h-4" />
                          Dashboard
                        </Link>

                        {isAdmin && (
                          <Link
                            to="/admin"
                            className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                              location.pathname.startsWith('/admin')
                                ? 'bg-petrol-50 text-petrol-700 font-medium'
                                : 'text-anthracite-700 hover:bg-anthracite-50'
                            }`}
                          >
                            <ShieldCheck className="w-4 h-4" />
                            Adminbereich
                          </Link>
                        )}
                      </div>

                      <div className="border-t border-anthracite-100 py-1">
                        <button
                          onClick={handleSignOut}
                          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                          Abmelden
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="text-sm font-medium text-anthracite-600 hover:text-dark-blue-900 transition-colors"
                >
                  Anmelden
                </Link>
                <Link
                  to="/registrieren"
                  className="px-4 py-2 bg-petrol-600 text-white rounded-lg text-sm font-medium hover:bg-petrol-700 transition-colors"
                >
                  Registrieren
                </Link>
              </>
            )}
          </div>

          {/* Mobile menu button */}
          <button
            className="md:hidden p-2 rounded-lg hover:bg-anthracite-50 transition-colors"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label={isMenuOpen ? 'Menü schließen' : 'Menü öffnen'}
            aria-expanded={isMenuOpen}
            aria-controls="header-mobile-navigation"
          >
            {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Navigation */}
        {isMenuOpen && (
          <div id="header-mobile-navigation" className="md:hidden py-4 border-t border-anthracite-100">
            <div className="flex flex-col gap-1">
              {user && (
                <div className="flex items-center gap-3 px-2 py-3 mb-2 bg-anthracite-50 rounded-xl">
                  <div className="w-10 h-10 rounded-full bg-petrol-600 flex items-center justify-center text-white text-sm font-semibold flex-shrink-0">
                    {initials}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-dark-blue-900">{profile?.full_name || 'Konto'}</p>
                    <p className="text-xs text-anthracite-500">{user.email}</p>
                  </div>
                </div>
              )}

              <Link
                to="/"
                className={`px-2 py-2.5 rounded-lg text-sm font-medium ${
                  isActive('/') ? 'text-petrol-600 bg-petrol-50' : 'text-anthracite-600'
                }`}
                onClick={() => setIsMenuOpen(false)}
              >
                Startseite
              </Link>
              <Link
                to="/kontakt"
                className={`px-2 py-2.5 rounded-lg text-sm font-medium ${
                  isActive('/kontakt') ? 'text-petrol-600 bg-petrol-50' : 'text-anthracite-600'
                }`}
                onClick={() => setIsMenuOpen(false)}
              >
                Kontakt
              </Link>

              {user ? (
                <>
                  <Link
                    to="/dashboard"
                    className={`px-2 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2 ${
                      isActive('/dashboard') ? 'text-petrol-600 bg-petrol-50' : 'text-anthracite-600'
                    }`}
                    onClick={() => setIsMenuOpen(false)}
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    Dashboard
                  </Link>
                  <Link
                    to="/profil"
                    className={`px-2 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2 ${
                      isActive('/profil') ? 'text-petrol-600 bg-petrol-50' : 'text-anthracite-600'
                    }`}
                    onClick={() => setIsMenuOpen(false)}
                  >
                    <User className="w-4 h-4" />
                    Mein Profil
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/admin"
                      className={`px-2 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2 ${
                        location.pathname.startsWith('/admin') ? 'text-petrol-600 bg-petrol-50' : 'text-anthracite-600'
                      }`}
                      onClick={() => setIsMenuOpen(false)}
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Adminbereich
                    </Link>
                  )}
                  <div className="border-t border-anthracite-100 mt-2 pt-2">
                    <button
                      onClick={() => { handleSignOut(); setIsMenuOpen(false); }}
                      className="flex items-center gap-2 px-2 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 w-full transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      Abmelden
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="px-2 py-2.5 rounded-lg text-sm font-medium text-anthracite-600"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Anmelden
                  </Link>
                  <Link
                    to="/registrieren"
                    className="px-2 py-2.5 rounded-lg text-sm font-medium text-petrol-600"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Registrieren
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
