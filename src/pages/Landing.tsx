import { Link } from 'react-router-dom';
import {
  FileCheck,
  AlertTriangle,
  FileSpreadsheet,
  Clock,
  Shield,
  CheckCircle,
  HelpCircle,
  ArrowRight,
  FileText,
  ClipboardCheck,
  TrendingUp,
  MessageCircle,
  MessageSquare,
  Users,
  Zap,
  Phone,
  Mail,
  MapPin,
  UserCheck,
  Briefcase,
  Building2,
  Send,
  Flag,
  Cloud,
  Upload,
  Loader2,
  LogOut,
  Menu,
  X,
  Quote,
  Rocket,
  Star,
  Heart,
} from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/useAuth';
import type { FaqEntry, ProcessStep, TrustItem, PricingPlan } from '../types/database';

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Upload,
  FileText,
  FileCheck,
  ClipboardCheck,
  CheckCircle,
  Shield,
  Flag,
  Cloud,
  UserCheck,
  Send,
  TrendingUp,
  MessageSquare,
};

const stats = [
  { value: '100%', label: 'DSGVO-konform' },
  { value: '2–5', label: 'Werktage Bearbeitung' },
  { value: '0 €', label: 'Versteckte Kosten' },
  { value: '1:1', label: 'Persönliche Betreuung' },
];

const targetGroups = [
  {
    icon: Briefcase,
    title: 'Solo-Selbständige',
    description: 'Freelancer, Berater und Solo-Unternehmer, die ihre Belege effizient organisieren möchten.',
    features: ['Zeitersparnis', 'Professionelle Aufbereitung', 'Keine Buchhaltungskenntnisse nötig'],
  },
  {
    icon: Building2,
    title: 'Kleingewerbetreibende',
    description: 'Inhaber kleiner Gewerbebetriebe mit begrenztem administrativem Personal.',
    features: ['Übersichtliche Struktur', 'Vorbereitung für den Steuerberater', 'Audit-sichere Dokumentation'],
  },
  {
    icon: Users,
    title: 'Neue Selbständige',
    description: 'Existenzgründer, die von Anfang an eine saubere Belegührung etablieren möchten.',
    features: ['Schneller Einstieg', 'Best-Practices', 'Vermeidung typischer Fehler'],
  },
];

const deliverables = [
  {
    icon: FileText,
    title: 'Kategorisierte Belegliste',
    description: 'Alle Belege chronologisch und nach Kategorien sortiert in einer übersichtlichen Tabelle.',
  },
  {
    icon: ClipboardCheck,
    title: 'Vollständigkeitsbericht',
    description: 'Übersicht über fehlende Belege, Unstimmigkeiten oder Optimierungspotenzial.',
  },
  {
    icon: TrendingUp,
    title: 'EÜR-vorbereitete Daten',
    description: 'Exportformat, das der Steuerberater direkt übernehmen kann.',
  },
  {
    icon: FileCheck,
    title: 'Digitale Archivierung',
    description: 'Alle Dokumente sicher gespeichert und jederzeit abrufbar.',
  },
];

const testimonials = [
  {
    text: 'Endlich Ordnung in meinem Beleg-Chaos. Ich habe als Freelancer nie Zeit für Papierkram – BüroKlarNie hat mir das abgenommen. Klare Empfehlung.',
    name: 'Marcus T.',
    role: 'Freiberuflicher Grafiker',
    stars: 5,
  },
  {
    text: 'Ich war skeptisch, aber die persönliche Betreuung hat mich überzeugt. Mein Steuerberater war begeistert, wie strukturiert die Unterlagen ankamen.',
    name: 'Sandra K.',
    role: 'Inhaberin, Catering-Betrieb',
    stars: 5,
  },
  {
    text: 'Als Existenzgründerin wusste ich nicht, wo anfangen. Das Team hat mir gezeigt, wie es richtig geht – schnell, unkompliziert, verlässlich.',
    name: 'Julia R.',
    role: 'Selbständige Übersetzerin',
    stars: 5,
  },
];

// -------------------------------------------------------------------
// Animierter Prozess-Flow (Scroll-triggered)
// -------------------------------------------------------------------
function ProcessFlow({ steps }: { steps: ProcessStep[] }) {
  const [visibleSteps, setVisibleSteps] = useState<Set<number>>(new Set());
  const [lineProgress, setLineProgress] = useState(0);
  const sectionRef = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);

  const getIcon = (iconName: string) => {
    const IconComponent = iconMap[iconName] || FileText;
    return IconComponent;
  };

  useEffect(() => {
    // Einzelne Schritte einblenden
    const observers: IntersectionObserver[] = [];
    stepRefs.current.forEach((ref, index) => {
      if (!ref) return;
      const obs = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setTimeout(() => {
              setVisibleSteps((prev) => new Set([...prev, index]));
            }, index * 150);
          }
        },
        { threshold: 0.3 }
      );
      obs.observe(ref);
      observers.push(obs);
    });

    // Verbindungslinie animieren
    const lineObs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          let progress = 0;
          const interval = setInterval(() => {
            progress += 2;
            setLineProgress(Math.min(progress, 100));
            if (progress >= 100) clearInterval(interval);
          }, 16);
        }
      },
      { threshold: 0.2 }
    );
    if (sectionRef.current) lineObs.observe(sectionRef.current);

    return () => {
      observers.forEach((o) => o.disconnect());
      lineObs.disconnect();
    };
  }, [steps]);

  if (steps.length === 0) return null;

  const colClass =
    steps.length <= 3
      ? `grid-cols-1 sm:grid-cols-${steps.length}`
      : steps.length === 4
      ? 'grid-cols-2 lg:grid-cols-4'
      : 'grid-cols-2 lg:grid-cols-5';

  return (
    <div ref={sectionRef} className="relative">
      {/* Desktop-Verbindungslinie */}
      <div className="hidden lg:block absolute top-[3.25rem] left-[calc(100%/(2*var(--cols,5)))] right-[calc(100%/(2*var(--cols,5)))] h-0.5 bg-anthracite-200 overflow-hidden rounded-full"
        style={{ '--cols': steps.length } as React.CSSProperties}>
        <div
          className="h-full bg-gradient-to-r from-petrol-400 to-petrol-600 transition-none rounded-full"
          style={{ width: `${lineProgress}%`, transition: lineProgress > 0 ? 'width 0.016s linear' : 'none' }}
        />
      </div>

      <div className={`grid ${colClass} gap-6 relative`}>
        {steps.map((step, index) => {
          const IconComponent = getIcon(step.icon);
          const isVisible = visibleSteps.has(index);
          return (
            <div
              key={step.id || index}
              ref={(el) => { stepRefs.current[index] = el; }}
              className={`relative transition-all duration-500 ease-out ${
                isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
              }`}
            >
              {/* Mobile-Verbindungslinie (vertikal) */}
              {index < steps.length - 1 && (
                <div className="lg:hidden absolute left-[1.625rem] top-[4.5rem] w-0.5 h-[calc(100%+1.5rem)] bg-petrol-200" />
              )}

              <div className="group bg-white rounded-2xl p-6 border border-anthracite-100 hover:border-petrol-300 hover:shadow-lg transition-all duration-300 flex flex-col items-center text-center lg:items-center lg:text-center sm:flex-row sm:items-start sm:text-left lg:flex-col lg:items-center lg:text-center gap-4 sm:gap-5 lg:gap-0">
                {/* Schrittnummer (Kreis) */}
                <div className="relative flex-shrink-0">
                  <div className={`w-[3.25rem] h-[3.25rem] rounded-full flex items-center justify-center font-bold text-lg shadow-md transition-all duration-300 z-10 relative ${
                    isVisible
                      ? 'bg-petrol-600 text-white shadow-petrol-500/30 scale-100'
                      : 'bg-anthracite-200 text-anthracite-500 scale-90'
                  }`}>
                    {index + 1}
                  </div>
                </div>

                <div className="lg:mt-5 flex-1 lg:flex-none">
                  <IconComponent className="w-8 h-8 text-petrol-500 mb-3 mx-auto hidden lg:block group-hover:scale-110 transition-transform" />
                  <h3 className="text-base font-semibold text-dark-blue-900 mb-1.5 leading-snug">{step.title}</h3>
                  <p className="text-sm text-anthracite-500 leading-relaxed">{step.description}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Landing() {
  const { user, profile, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [faqs, setFaqs] = useState<FaqEntry[]>([]);
  const [processSteps, setProcessSteps] = useState<ProcessStep[]>([]);
  const [trustItems, setTrustItems] = useState<TrustItem[]>([]);
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setIsVisible(true);
    loadContent();
  }, []);

  const loadContent = async () => {
    try {
      const [faqRes, stepsRes, trustRes, pricingRes] = await Promise.all([
        supabase.from('faq_entries').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('process_steps').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('trust_items').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('pricing_plans').select('*').eq('is_active', true).order('sort_order'),
      ]);

      if (faqRes.data) setFaqs(faqRes.data);
      if (stepsRes.data) setProcessSteps(stepsRes.data);
      if (trustRes.data) setTrustItems(trustRes.data);
      if (pricingRes.data) setPricingPlans(pricingRes.data);
    } catch (error) {
      console.error('Error loading content:', error);
    } finally {
      setLoading(false);
    }
  };

  const getIcon = (iconName: string) => {
    const IconComponent = iconMap[iconName] || FileText;
    return IconComponent;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-petrol-600" />
      </div>
    );
  }

  return (
    <div className="bg-white">
      {/* Navigation Bar – safe-area für Notch/Statusleiste */}
      <header
        className="fixed left-0 right-0 z-50 bg-white/90 backdrop-blur-xl border-b border-white/60 shadow-[0_6px_30px_rgba(18,28,43,0.04)]"
        style={{
          top: 0,
          paddingTop: 'env(safe-area-inset-top, 0px)',
        }}
      >
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-petrol-500 to-mint-500 shadow-sm shadow-petrol-500/20">
                <FileCheck className="w-5 h-5 text-white" />
              </span>
              <span className="text-lg font-bold tracking-tight text-dark-blue-900">BüroKlarNie</span>
            </Link>
            <div className="hidden md:flex items-center gap-8">
              <a href="#leistungen" className="text-sm text-anthracite-600 hover:text-dark-blue-900 transition-colors">Leistungen</a>
              <a href="#so-funktionierts" className="text-sm text-anthracite-600 hover:text-dark-blue-900 transition-colors">Ablauf</a>
              <a href="#preis" className="text-sm text-anthracite-600 hover:text-dark-blue-900 transition-colors">Preise</a>
              <a href="#ueber-uns" className="text-sm text-anthracite-600 hover:text-dark-blue-900 transition-colors">Über uns</a>
              <a href="#faq" className="text-sm text-anthracite-600 hover:text-dark-blue-900 transition-colors">FAQ</a>
              <a href="#kontakt" className="text-sm text-anthracite-600 hover:text-dark-blue-900 transition-colors">Kontakt</a>
            </div>
            <div className="flex items-center gap-3">
              {user ? (
                <>
                  <Link to="/dashboard" className="hidden sm:flex items-center gap-2 text-sm font-medium text-anthracite-600 hover:text-dark-blue-900 transition-colors">Dashboard</Link>
                  <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-anthracite-50 rounded-lg">
                    <span className="text-sm text-dark-blue-900">{profile?.full_name?.split(' ')[0] || 'Kunde'}</span>
                  </div>
                  <button onClick={signOut} className="p-2 rounded-lg hover:bg-anthracite-100 text-anthracite-600 hover:text-dark-blue-900 transition-colors" title="Abmelden" aria-label="Abmelden">
                    <LogOut className="w-5 h-5" />
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="hidden sm:block text-sm font-medium text-anthracite-600 hover:text-dark-blue-900 transition-colors">Anmelden</Link>
                  <Link to="/registrieren" className="px-4 py-2 bg-petrol-600 text-white rounded-lg text-sm font-medium hover:bg-petrol-700 transition-colors shadow-sm">Registrieren</Link>
                </>
              )}
              <button className="md:hidden p-2 rounded-lg hover:bg-anthracite-50 transition-colors" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label={mobileMenuOpen ? 'Menü schließen' : 'Menü öffnen'} aria-expanded={mobileMenuOpen} aria-controls="landing-mobile-navigation">
                {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
          {mobileMenuOpen && (
            <div id="landing-mobile-navigation" className="md:hidden py-4 border-t border-anthracite-100">
              <div className="flex flex-col gap-4">
                <a href="#leistungen" className="text-sm font-medium text-anthracite-600" onClick={() => setMobileMenuOpen(false)}>Leistungen</a>
                <a href="#so-funktionierts" className="text-sm font-medium text-anthracite-600" onClick={() => setMobileMenuOpen(false)}>Ablauf</a>
                <a href="#preis" className="text-sm font-medium text-anthracite-600" onClick={() => setMobileMenuOpen(false)}>Preise</a>
                <a href="#ueber-uns" className="text-sm font-medium text-anthracite-600" onClick={() => setMobileMenuOpen(false)}>Über uns</a>
                <a href="#faq" className="text-sm font-medium text-anthracite-600" onClick={() => setMobileMenuOpen(false)}>FAQ</a>
                {user ? (
                  <>
                    <Link to="/dashboard" className="text-sm font-medium text-anthracite-600" onClick={() => setMobileMenuOpen(false)}>Dashboard</Link>
                    <button onClick={() => { signOut(); setMobileMenuOpen(false); }} className="text-sm font-medium text-anthracite-600 text-left">Abmelden</button>
                  </>
                ) : (
                  <>
                    <Link to="/login" className="text-sm font-medium text-anthracite-600" onClick={() => setMobileMenuOpen(false)}>Anmelden</Link>
                    <Link to="/registrieren" className="px-4 py-2 bg-petrol-600 text-white rounded-lg text-sm font-medium text-center" onClick={() => setMobileMenuOpen(false)}>Registrieren</Link>
                  </>
                )}
              </div>
            </div>
          )}
        </nav>
      </header>

      {/* Hero – Abstand = Navbar-Höhe (64px) + Safe-Area oben */}
      <section
        className="relative min-h-[720px] lg:min-h-[780px] flex items-center bg-[linear-gradient(135deg,#121c2b_0%,#202d40_55%,#145c63_100%)] text-white overflow-hidden"
        style={{ paddingTop: 'calc(64px + env(safe-area-inset-top, 0px))' }}
      >
        <div className="absolute inset-0">
          <div className="absolute -top-32 left-[8%] h-96 w-96 rounded-full bg-mint-500/20 blur-[100px]" />
          <div className="absolute bottom-[-10rem] right-[-4rem] h-[32rem] w-[32rem] rounded-full bg-coral-500/10 blur-[120px]" />
          <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.9) 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24 relative z-10">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className={`transition-all duration-1000 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-mint-500/10 border border-mint-400/25 rounded-full text-sm text-mint-100 mb-6">
                <Zap className="w-4 h-4" />
                Für Selbständige in Deutschland
              </div>
              <h1 className="text-balance text-4xl md:text-5xl lg:text-[4.25rem] font-bold leading-[1.06] tracking-tight mb-6">
                Belege perfekt
                <span className="block text-mint-400">organisiert & geprüft</span>
              </h1>
              <p className="text-lg md:text-xl text-slate-300 mb-8 leading-relaxed max-w-xl">
                Wir bereiten Ihre Rechnungen und Quittungen strukturiert vor – die ideale Grundlage
                für Ihre EÜR oder die Übergabe an den Steuerberater.
              </p>
              <div className="flex flex-wrap gap-4 mb-8">
                <Link to="/registrieren" className="inline-flex items-center gap-2 px-7 py-3.5 bg-mint-500 hover:bg-mint-400 text-ink-900 rounded-xl text-base font-bold transition-all hover:-translate-y-0.5 shadow-lg shadow-mint-500/20">
                  Jetzt starten <ArrowRight className="w-5 h-5" />
                </Link>
                <a href="#leistungen" className="inline-flex items-center gap-2 px-7 py-3.5 bg-white/[0.07] hover:bg-white/[0.13] text-white rounded-xl text-base font-semibold transition-all border border-white/15 hover:-translate-y-0.5">
                  Mehr erfahren
                </a>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-sm text-anthracite-300">
                {trustItems.slice(0, 3).map((item, idx) => {
                  const IconComponent = getIcon(item.icon);
                  return (
                    <div key={item.id || idx} className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-full">
                      <IconComponent className="w-4 h-4 text-petrol-400" />
                      <span>{item.title}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className={`hidden lg:block transition-all duration-1000 delay-300 ${isVisible ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-8'}`}>
              <div className="relative">
                <div className="absolute -inset-5 rounded-[2rem] bg-gradient-to-r from-mint-500/20 to-coral-400/10 blur-2xl" />
                <div className="relative bg-white/[0.08] backdrop-blur-md border border-white/15 rounded-3xl p-6 shadow-2xl shadow-ink-900/20">
                  <div className="mb-5 flex items-center justify-between px-1">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-[0.18em] text-mint-400">Aktuelle Belegakte</p>
                      <p className="mt-1 text-sm font-semibold text-white">Geschäftsjahr 2026</p>
                    </div>
                    <div className="flex items-center gap-2 rounded-full bg-mint-400/10 px-3 py-1.5 text-xs font-semibold text-mint-300">
                      <span className="h-2 w-2 rounded-full bg-mint-400 shadow-[0_0_12px_rgba(73,199,161,.9)]" />
                      Bereit
                    </div>
                  </div>
                  <div className="space-y-4">
                    {[{Icon: FileText, label: 'Belege organisiert', sub: 'Kategorisiert & geprüft'},{Icon: ClipboardCheck, label: 'Vollständigkeitsprüfung', sub: 'Alle Angaben korrekt'},{Icon: TrendingUp, label: 'EÜR-vorbereitet', sub: 'Bereit für den Berater'}].map(({Icon, label, sub}, i) => (
                      <div key={i} className="group bg-white/[0.09] rounded-2xl p-4 flex items-center gap-4 border border-white/[0.06] transition-all duration-300 hover:translate-x-1 hover:bg-white/[0.13]">
                        <div className="w-12 h-12 bg-mint-400/15 rounded-xl flex items-center justify-center"><Icon className="w-6 h-6 text-mint-300" /></div>
                        <div className="flex-1"><p className="text-white font-medium">{label}</p><p className="text-anthracite-400 text-sm">{sub}</p></div>
                        <CheckCircle className="w-6 h-6 text-mint-400" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
          <a href="#stats" className="text-white/50 hover:text-white/80 transition-colors">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" /></svg>
          </a>
        </div>
      </section>

      {/* Stats */}
      <section id="stats" className="py-10 sm:py-12 bg-white border-b border-anthracite-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            {stats.map((stat, index) => (
              <div key={index} className="surface-muted min-h-28 text-center px-3 py-5 transition-transform duration-300 hover:-translate-y-1">
                <p className="text-3xl md:text-4xl font-bold tracking-tight text-dark-blue-900 mb-2">{stat.value}</p>
                <p className="text-sm text-anthracite-600">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Problem */}
      <section className="py-20 bg-anthracite-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <span className="inline-block px-4 py-2 bg-red-100 text-red-700 rounded-full text-sm font-medium mb-4">Das Problem</span>
            <h2 className="text-3xl md:text-4xl font-bold text-dark-blue-900 mb-4">Kennen Sie diese Situationen?</h2>
            <p className="text-lg text-anthracite-600 max-w-2xl mx-auto">Als Selbständiger haben Sie alle Hände voll zu tun. Die Beleg-Organisation bleibt oft bis zum Schluss liegen.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {[{Icon: AlertTriangle, title: 'Fehlende oder fehlerhafte Rechnungen', text: 'Nicht alle Ausgaben sind korrekt dokumentiert. Fehlende Angaben machen die Zuordnung für den Steuerberater schwierig.'},{Icon: FileSpreadsheet, title: 'Unstrukturierte Belegsammlung', text: 'Quittungen, Rechnungen und Bankauszüge liegen unsortiert vor. Der Überblick geht verloren und wichtige Dokumente fehlen.'},{Icon: Clock, title: 'Stress vor Abgabefristen', text: 'Kurz vor der Frist beginnt hektisches Sortieren. Fehler schleichen sich ein, der Steuerberater wartet.'}].map(({Icon, title, text}, i) => (
              <div key={i} className="bg-white p-8 rounded-2xl border border-anthracite-200 shadow-sm hover:shadow-xl transition-all duration-300 group">
                <div className="w-14 h-14 bg-red-100 rounded-xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform"><Icon className="w-7 h-7 text-red-600" /></div>
                <h3 className="text-xl font-semibold text-dark-blue-900 mb-3">{title}</h3>
                <p className="text-anthracite-600 leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Process Steps – Animierter Flow */}
      <section id="so-funktionierts" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <span className="inline-block px-4 py-2 bg-petrol-100 text-petrol-700 rounded-full text-sm font-medium mb-4">So funktioniert's</span>
            <h2 className="text-3xl md:text-4xl font-bold text-dark-blue-900 mb-4">In 5 Schritten zu geordneten Belegen</h2>
            <p className="text-lg text-anthracite-600 max-w-2xl mx-auto">
              Von der ersten Anfrage bis zum fertigen Export – transparent, persönlich, ohne Stress.
            </p>
          </div>
          <ProcessFlow steps={processSteps} />
          <div className="text-center mt-10">
            <Link
              to="/registrieren"
              className="inline-flex items-center gap-2 px-7 py-3.5 bg-petrol-600 hover:bg-petrol-700 text-white rounded-xl font-semibold transition-all hover:scale-105 shadow-md shadow-petrol-500/20"
            >
              Jetzt Schritt 1 starten <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="leistungen" className="py-20 bg-anthracite-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <span className="inline-block px-4 py-2 bg-petrol-100 text-petrol-700 rounded-full text-sm font-medium mb-4">Unsere Leistungen</span>
            <h2 className="text-3xl md:text-4xl font-bold text-dark-blue-900 mb-4">Professionelle Beleg-Organisation</h2>
            <p className="text-lg text-anthracite-600 max-w-2xl mx-auto">Alles aus einer Hand – ohne Steuerberatung, mit voller Transparenz.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {Icon: FileText, title: 'Beleg-Organisation', desc: 'Sortierung und Kategorisierung Ihrer Rechnungen, Quittungen und Bankauszüge nach Datum und Art.', features: ['Chronologische Ordnung','Kategorienbildung','Auffinden von Lücken']},
              {Icon: ClipboardCheck, title: 'Plausibilitätsprüfung', desc: 'Überprüfung Ihrer Belege auf formale Richtigkeit, Vollständigkeit und Nachvollziehbarkeit.', features: ['Formale Prüfung','Konsistenz-Check','Rückmeldung bei Auffälligkeiten']},
              {Icon: TrendingUp, title: 'EÜR-Vorbereitung', desc: 'Aufbereitung Ihrer Belege für die Einnahmen-Überschuss-Rechnung oder die Übergabe an Ihren Steuerberater.', features: ['Strukturierte Ausgabe','Kopie-fertig aufbereitet','Zeitsparend für den Berater']},
            ].map(({Icon, title, desc, features}, i) => (
              <div key={i} className="bg-white rounded-2xl p-8 shadow-sm hover:shadow-xl transition-all border border-anthracite-100 group relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-petrol-50 rounded-bl-3xl -translate-y-16 translate-x-16 group-hover:scale-150 transition-transform duration-500" />
                <div className="relative">
                  <div className="w-16 h-16 bg-petrol-100 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-petrol-200 transition-colors"><Icon className="w-8 h-8 text-petrol-600" /></div>
                  <h3 className="text-xl font-semibold text-dark-blue-900 mb-4">{title}</h3>
                  <p className="text-anthracite-600 mb-6 leading-relaxed">{desc}</p>
                  <ul className="text-sm text-anthracite-600 space-y-3">
                    {features.map((f,j) => <li key={j} className="flex items-center gap-3"><CheckCircle className="w-5 h-5 text-petrol-600 flex-shrink-0" />{f}</li>)}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Target Audience */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <span className="inline-block px-4 py-2 bg-dark-blue-100 text-dark-blue-700 rounded-full text-sm font-medium mb-4">Für wen?</span>
            <h2 className="text-3xl md:text-4xl font-bold text-dark-blue-900 mb-4">Unsere Zielgruppe</h2>
            <p className="text-lg text-anthracite-600 max-w-2xl mx-auto">Speziell entwickelt für Selbständige, die Wert auf strukturierte Belegührung legen.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {targetGroups.map((group, index) => (
              <div key={index} className="bg-anthracite-50 rounded-2xl p-8 hover:shadow-lg transition-shadow border border-transparent hover:border-petrol-200 group">
                <group.icon className="w-12 h-12 text-petrol-600 mb-6 group-hover:scale-110 transition-transform" />
                <h3 className="text-xl font-semibold text-dark-blue-900 mb-3">{group.title}</h3>
                <p className="text-anthracite-600 mb-6 leading-relaxed">{group.description}</p>
                <ul className="space-y-2">
                  {group.features.map((feature, idx) => (
                    <li key={idx} className="flex items-center gap-2 text-sm text-anthracite-600">
                      <CheckCircle className="w-4 h-4 text-petrol-600 flex-shrink-0" />{feature}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Deliverables */}
      <section className="py-20 bg-gradient-to-br from-dark-blue-50 to-petrol-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <span className="inline-block px-4 py-2 bg-petrol-100 text-petrol-700 rounded-full text-sm font-medium mb-4">Das erhalten Sie</span>
            <h2 className="text-3xl md:text-4xl font-bold text-dark-blue-900 mb-4">Ihre Lieferergebnisse</h2>
            <p className="text-lg text-anthracite-600 max-w-2xl mx-auto">Transparent und nachvollziehbar – so sehen Ihre aufbereiteten Unterlagen aus.</p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {deliverables.map((item, index) => (
              <div key={index} className="bg-white rounded-2xl p-6 shadow-sm hover:shadow-lg transition-shadow border border-anthracite-100">
                <div className="w-12 h-12 bg-petrol-100 rounded-xl flex items-center justify-center mb-4"><item.icon className="w-6 h-6 text-petrol-600" /></div>
                <h3 className="text-lg font-semibold text-dark-blue-900 mb-2">{item.title}</h3>
                <p className="text-sm text-anthracite-600 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <span className="inline-block px-4 py-2 bg-green-100 text-green-700 rounded-full text-sm font-medium mb-4">Vertrauen</span>
            <h2 className="text-3xl md:text-4xl font-bold text-dark-blue-900 mb-4">Warum uns vertrauen?</h2>
            <p className="text-lg text-anthracite-600 max-w-2xl mx-auto">Sicherheit und Transparenz stehen bei uns an erster Stelle.</p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {trustItems.map((item, index) => {
              const IconComponent = getIcon(item.icon);
              return (
                <div key={item.id || index} className="bg-anthracite-50 rounded-2xl p-6 text-center hover:bg-petrol-50 transition-colors group">
                  <div className="w-14 h-14 bg-petrol-100 rounded-xl flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform"><IconComponent className="w-7 h-7 text-petrol-600" /></div>
                  <h3 className="text-lg font-semibold text-dark-blue-900 mb-2">{item.title}</h3>
                  {item.description && <p className="text-sm text-anthracite-600">{item.description}</p>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Über uns */}
      <section id="ueber-uns" className="py-20 bg-gradient-to-br from-petrol-900 via-dark-blue-800 to-dark-blue-900 text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="flex justify-center">
              <div className="relative">
                <div className="w-48 h-48 rounded-full bg-gradient-to-br from-petrol-400 to-petrol-700 flex items-center justify-center shadow-2xl shadow-petrol-500/30">
                  <span className="text-7xl font-bold text-white select-none">F</span>
                </div>
                <div className="absolute -bottom-3 -right-3 w-14 h-14 bg-white rounded-full flex items-center justify-center shadow-lg">
                  <Heart className="w-7 h-7 text-petrol-600" fill="currentColor" />
                </div>
                <div className="absolute -top-3 -left-3 bg-petrol-500 text-white text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1 shadow">
                  <Rocket className="w-3 h-3" />Im Aufbau
                </div>
              </div>
            </div>
            <div>
              <span className="inline-block px-4 py-2 bg-white/10 border border-white/20 rounded-full text-sm text-petrol-200 mb-6">Wer steckt dahinter?</span>
              <h2 className="text-3xl md:text-4xl font-bold mb-6">Ein Mensch,<br />kein Konzern.</h2>
              <p className="text-anthracite-300 leading-relaxed mb-6">
                Hi, ich bin Florian – und ich baue BüroKlarNie auf, weil ich selbst gesehen habe,
                wie viel Zeit Selbständige mit Belegchaos verschwenden, statt ihr eigentliches Geschäft voranzubringen.
              </p>
              <p className="text-anthracite-300 leading-relaxed mb-8">
                BüroKlarNie ist kein anonymes Unternehmen. Jede Anfrage landet direkt bei mir.
                Das bedeutet: persönliche Betreuung, ehrliche Kommunikation und keine versteckten Kosten.
                Wir sind noch am Wachsen – und genau deshalb behandle ich jeden Erstkunden wie Gold.
              </p>
              <div className="flex flex-wrap gap-4">
                {['Direkter Ansprechpartner','Kein Call-Center','Antwort innerhalb 24h'].map((t,i) => (
                  <div key={i} className="flex items-center gap-2 bg-white/10 px-4 py-2.5 rounded-xl">
                    <CheckCircle className="w-5 h-5 text-petrol-400" />
                    <span className="text-sm text-anthracite-200">{t}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-20 bg-anthracite-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-4">
            <span className="inline-block px-4 py-2 bg-petrol-100 text-petrol-700 rounded-full text-sm font-medium mb-4">Stimmen</span>
            <h2 className="text-3xl md:text-4xl font-bold text-dark-blue-900 mb-4">Das sagen unsere Kunden</h2>
          </div>
          <div className="flex justify-center mb-10">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-700">
              <Rocket className="w-4 h-4 flex-shrink-0" />
              <span><strong>Hinweis:</strong> BüroKlarNie befindet sich im Aufbau. Die folgenden Testimonials sind illustrativ und spiegeln den angestrebten Service wider.</span>
            </div>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {testimonials.map((t, index) => (
              <div key={index} className="bg-white rounded-2xl p-8 shadow-sm hover:shadow-lg transition-shadow border border-anthracite-100 flex flex-col">
                <Quote className="w-8 h-8 text-petrol-200 mb-4 flex-shrink-0" />
                <p className="text-anthracite-600 leading-relaxed mb-6 flex-1 italic">"{t.text}"</p>
                <div className="border-t border-anthracite-100 pt-4">
                  <div className="flex items-center gap-1 mb-2">
                    {Array.from({ length: t.stars }).map((_, i) => <Star key={i} className="w-4 h-4 text-amber-400" fill="currentColor" />)}
                  </div>
                  <p className="font-semibold text-dark-blue-900 text-sm">{t.name}</p>
                  <p className="text-xs text-anthracite-500">{t.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="preis" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <span className="inline-block px-4 py-2 bg-petrol-100 text-petrol-700 rounded-full text-sm font-medium mb-4">Transparente Preise</span>
            <h2 className="text-3xl md:text-4xl font-bold text-dark-blue-900 mb-4">Wählen Sie Ihr Paket</h2>
            <p className="text-lg text-anthracite-600 max-w-2xl mx-auto">Einmalpreise ohne Abo – Sie zahlen nur für das, was Sie brauchen.</p>
          </div>
          {pricingPlans.length > 0 ? (
            <div className="grid gap-6 justify-center [grid-template-columns:repeat(auto-fit,minmax(280px,320px))] max-w-6xl mx-auto">
              {pricingPlans.map((plan, index) => (
                <div key={plan.id || index} className={`rounded-2xl p-7 flex flex-col relative overflow-hidden ${
                  plan.is_featured ? 'bg-dark-blue-900 text-white transform scale-105 shadow-xl' : 'bg-white border border-anthracite-200 hover:border-petrol-300 transition-colors'
                }`}>
                  {plan.is_featured && (
                    <>
                      <div className="absolute top-0 right-0 w-40 h-40 bg-petrol-500/20 rounded-bl-full" />
                      <div className="absolute -top-4 -right-4 bg-petrol-500 text-white text-xs font-bold px-4 py-1.5 rounded-full">Beliebt</div>
                    </>
                  )}
                  <div className="relative mb-4">
                    <h3 className={`text-xl font-semibold mb-1 ${plan.is_featured ? 'text-white' : 'text-dark-blue-900'}`}>{plan.name}</h3>
                    {plan.subtitle && <p className={`text-sm ${plan.is_featured ? 'text-anthracite-300' : 'text-anthracite-600'}`}>{plan.subtitle}</p>}
                  </div>
                  <div className="relative mb-4">
                    <span className={`text-4xl font-bold ${plan.is_featured ? 'text-white' : 'text-dark-blue-900'}`}>{plan.price_text}</span>
                    {plan.price_text !== 'Individuell' && <span className={`ml-1 text-sm ${plan.is_featured ? 'text-anthracite-400' : 'text-anthracite-500'}`}>brutto</span>}
                  </div>
                  {plan.description && <p className={`text-sm mb-5 ${plan.is_featured ? 'text-anthracite-300' : 'text-anthracite-600'}`}>{plan.description}</p>}
                  <ul className="space-y-2.5 mb-6 flex-1 relative">
                    {plan.features.map((feature, idx) => (
                      <li key={idx} className={`flex items-start gap-2.5 text-sm ${plan.is_featured ? 'text-anthracite-200' : 'text-anthracite-600'}`}>
                        <CheckCircle className={`w-4 h-4 flex-shrink-0 mt-0.5 ${plan.is_featured ? 'text-petrol-400' : 'text-petrol-600'}`} />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  {plan.price_text === 'Individuell'
                    ? <Link to="/kontakt" className={`relative block w-full py-2.5 px-5 text-center rounded-xl font-semibold transition-colors text-sm border-2 border-petrol-600 text-petrol-600 hover:bg-petrol-50`}>Anfrage stellen</Link>
                    : <Link to="/registrieren" className={`relative block w-full py-2.5 px-5 text-center rounded-xl font-semibold transition-colors text-sm ${plan.is_featured ? 'bg-petrol-500 hover:bg-petrol-600 text-white' : 'border-2 border-petrol-600 text-petrol-600 hover:bg-petrol-50'}`}>Jetzt buchen</Link>
                  }
                </div>
              ))}
            </div>
          ) : null}
          <p className="text-center text-sm text-anthracite-500 mt-8">Alle Preise zzgl. MwSt. – Einmalig, kein Abo.</p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-20 bg-anthracite-50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <span className="inline-block px-4 py-2 bg-petrol-100 text-petrol-700 rounded-full text-sm font-medium mb-4">FAQ</span>
            <h2 className="text-3xl md:text-4xl font-bold text-dark-blue-900 mb-4">Häufige Fragen</h2>
          </div>
          <div className="space-y-4">
            {faqs.length > 0 ? faqs.map((faq, index) => (
              <div key={faq.id || index} className={`bg-white rounded-2xl overflow-hidden transition-all ${openFaq === index ? 'ring-2 ring-petrol-500' : ''}`}>
                <button
                  onClick={() => setOpenFaq(openFaq === index ? null : index)}
                  className="w-full flex items-center justify-between p-6 text-left hover:bg-anthracite-50 transition-colors"
                  aria-expanded={openFaq === index}
                  aria-controls={`landing-faq-answer-${faq.id || index}`}
                >
                  <span className="font-semibold text-dark-blue-900 flex items-center gap-3">
                    <HelpCircle className={`w-5 h-5 flex-shrink-0 ${openFaq === index ? 'text-petrol-600' : 'text-anthracite-400'}`} />
                    {faq.question}
                  </span>
                  <span className={`text-xl font-light ${openFaq === index ? 'text-petrol-600 rotate-180' : 'text-anthracite-400'} transition-transform`}>↓</span>
                </button>
                {openFaq === index && (
                  <div id={`landing-faq-answer-${faq.id || index}`} className="px-6 pb-6"><p className="text-anthracite-600 leading-relaxed pl-8">{faq.answer}</p></div>
                )}
              </div>
            )) : <div className="text-center text-anthracite-500 py-8">Keine FAQs verfügbar</div>}
          </div>
        </div>
      </section>

      {/* Kontakt */}
      <section id="kontakt" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12">
            <div>
              <span className="inline-block px-4 py-2 bg-petrol-100 text-petrol-700 rounded-full text-sm font-medium mb-4">Kontakt</span>
              <h2 className="text-3xl md:text-4xl font-bold text-dark-blue-900 mb-6">Haben Sie Fragen?</h2>
              <p className="text-lg text-anthracite-600 mb-8 leading-relaxed">Schreiben Sie mir direkt – ich antworte persönlich, in der Regel innerhalb von 24 Stunden.</p>
              <div className="space-y-5">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-petrol-100 rounded-xl flex items-center justify-center flex-shrink-0"><Mail className="w-6 h-6 text-petrol-600" /></div>
                  <div>
                    <p className="font-semibold text-dark-blue-900">E-Mail</p>
                    <a href="mailto:bueroklarnie@gmail.com" className="text-petrol-600 hover:text-petrol-700 transition-colors">bueroklarnie@gmail.com</a>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-petrol-100 rounded-xl flex items-center justify-center flex-shrink-0"><Phone className="w-6 h-6 text-petrol-600" /></div>
                  <div>
                    <p className="font-semibold text-dark-blue-900">Telefon</p>
                    <a href="tel:+491794394886" className="text-petrol-600 hover:text-petrol-700 transition-colors">01794 / 394886</a>
                    <p className="text-sm text-anthracite-500 mt-0.5">Mo–Fr: 9:00 – 17:00 Uhr</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center flex-shrink-0"><MessageSquare className="w-6 h-6 text-green-600" /></div>
                  <div>
                    <p className="font-semibold text-dark-blue-900">WhatsApp</p>
                    <a href="https://wa.me/491744731413" target="_blank" rel="noopener noreferrer" className="text-green-600 hover:text-green-700 transition-colors">01744 731413</a>
                    <p className="text-sm text-anthracite-500 mt-0.5">Auch abends erreichbar bis 22 Uhr</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-petrol-100 rounded-xl flex items-center justify-center flex-shrink-0"><MapPin className="w-6 h-6 text-petrol-600" /></div>
                  <div>
                    <p className="font-semibold text-dark-blue-900">Adresse</p>
                    <p className="text-anthracite-600">Florian Bock – BüroKlarNie<br />Annenstraße 37<br />06406 Bernburg (Saale)</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-5">
              <div className="bg-anthracite-50 rounded-2xl p-8 shadow-sm border border-anthracite-100 flex-1">
                <Link to="/kontakt" className="flex flex-col items-center justify-center text-center h-full group">
                  <div className="w-20 h-20 bg-petrol-100 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-petrol-200 transition-colors"><MessageCircle className="w-10 h-10 text-petrol-600" /></div>
                  <h3 className="text-xl font-semibold text-dark-blue-900 mb-2">Nachricht senden</h3>
                  <p className="text-anthracite-600 mb-6">Nutzen Sie unser Kontaktformular für eine schnelle Antwort.</p>
                  <span className="inline-flex items-center gap-2 text-petrol-600 font-medium group-hover:gap-4 transition-all">Zum Kontaktformular <ArrowRight className="w-5 h-5" /></span>
                </Link>
              </div>
              <a href="https://wa.me/491744731413" target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-4 bg-green-500 hover:bg-green-600 text-white rounded-2xl p-5 transition-colors shadow-sm">
                <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0"><MessageSquare className="w-6 h-6" /></div>
                <div>
                  <p className="font-semibold">Direkt per WhatsApp</p>
                  <p className="text-sm text-green-100">Schnell &amp; unkompliziert – 01744 731413</p>
                </div>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-20 bg-gradient-to-br from-dark-blue-900 via-dark-blue-800 to-petrol-900 text-white relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 border border-white/20 rounded-full text-sm text-petrol-200 mb-6">
            <Zap className="w-4 h-4" />Jetzt starten
          </div>
          <h2 className="text-3xl md:text-5xl font-bold mb-6">Bereit für mehr Ordnung<br />in Ihren Belegen?</h2>
          <p className="text-xl text-anthracite-300 mb-8 max-w-2xl mx-auto">Starten Sie jetzt und erleben Sie, wie einfach Beleg-Organisation sein kann.</p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link to="/registrieren" className="inline-flex items-center gap-2 px-8 py-4 bg-petrol-500 hover:bg-petrol-600 text-white rounded-xl text-lg font-semibold transition-all transform hover:scale-105 shadow-lg">
              Jetzt registrieren <ArrowRight className="w-5 h-5" />
            </Link>
            <Link to="/kontakt" className="inline-flex items-center gap-2 px-8 py-4 bg-white/10 hover:bg-white/20 text-white rounded-xl text-lg font-semibold transition-all border border-white/20">Kontakt aufnehmen</Link>
          </div>
          <p className="mt-8 text-sm text-anthracite-400">Keine versteckten Kosten – Keine steuerliche Beratung – Transparente Preise</p>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-dark-blue-900 text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-4"><FileCheck className="w-8 h-8 text-petrol-400" /><span className="text-xl font-bold">BüroKlarNie</span></div>
              <p className="text-anthracite-400 text-sm leading-relaxed">Professionelle Organisation und Prüfung Ihrer Belege für die steuerliche EÜR-Vorbereitung. Persönlich betreut von Florian Bock.</p>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Navigation</h4>
              <ul className="space-y-2 text-sm text-anthracite-400">
                <li><a href="#leistungen" className="hover:text-white transition-colors">Leistungen</a></li>
                <li><a href="#so-funktionierts" className="hover:text-white transition-colors">Ablauf</a></li>
                <li><a href="#preis" className="hover:text-white transition-colors">Preise</a></li>
                <li><a href="#ueber-uns" className="hover:text-white transition-colors">Über uns</a></li>
                <li><a href="#faq" className="hover:text-white transition-colors">FAQ</a></li>
                <li><a href="#kontakt" className="hover:text-white transition-colors">Kontakt</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Rechtliches</h4>
              <ul className="space-y-2 text-sm text-anthracite-400">
                <li><Link to="/impressum" className="hover:text-white transition-colors">Impressum</Link></li>
                <li><Link to="/datenschutz" className="hover:text-white transition-colors">Datenschutz</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Kontakt</h4>
              <ul className="space-y-2 text-sm text-anthracite-400">
                <li><a href="mailto:bueroklarnie@gmail.com" className="hover:text-white transition-colors">bueroklarnie@gmail.com</a></li>
                <li><a href="tel:+491794394886" className="hover:text-white transition-colors">01794 / 394886</a></li>
                <li><a href="https://wa.me/491744731413" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">WhatsApp: 01744 731413</a></li>
                <li className="text-anthracite-500 text-xs pt-1">Annenstraße 37, 06406 Bernburg (Saale)</li>
              </ul>
            </div>
          </div>
          <div className="pt-8 border-t border-dark-blue-700 flex flex-col sm:flex-row justify-between items-center gap-4">
            <p className="text-anthracite-400 text-sm">© {new Date().getFullYear()} BüroKlarNie – Florian Bock. Alle Rechte vorbehalten.</p>
            <div className="bg-dark-blue-800 p-3 rounded-lg">
              <p className="text-xs text-anthracite-400">Keine Steuerberatung – Nur organisatorische Vorbereitung</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
