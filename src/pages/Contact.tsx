import { useState } from 'react';
import { Mail, Phone, MapPin, Send, CheckCircle, MessageSquare } from 'lucide-react';
import { supabase } from '../lib/supabase';

export function Contact() {
  const [formData, setFormData] = useState({ name: '', email: '', subject: '', message: '' });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { error } = await supabase.from('contact_messages').insert({
        name: formData.name.trim(),
        email: formData.email.trim(),
        subject: formData.subject.trim(),
        message: formData.message.trim(),
        status: 'neu',
      });
      if (error) throw error;
      setSent(true);
    } catch {
      setError('Beim Senden ist ein Fehler aufgetreten. Bitte versuchen Sie es erneut oder schreiben Sie uns direkt per E-Mail.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-anthracite-50 py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-dark-blue-900 mb-4">Kontakt</h1>
          <p className="text-lg text-anthracite-600 max-w-2xl mx-auto">
            Haben Sie Fragen? Wir antworten in der Regel innerhalb von 24 Stunden.
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-10">
          {/* Kontaktinfos */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 border border-anthracite-100 shadow-sm">
              <h2 className="text-xl font-semibold text-dark-blue-900 mb-6">So erreichen Sie uns</h2>
              <div className="space-y-5">
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 bg-petrol-100 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Mail className="w-5 h-5 text-petrol-600" />
                  </div>
                  <div>
                    <p className="font-medium text-dark-blue-900">E-Mail</p>
                    <a href="mailto:bueroklarnie@gmail.com" className="text-petrol-600 hover:text-petrol-700 transition-colors">
                      bueroklarnie@gmail.com
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 bg-petrol-100 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Phone className="w-5 h-5 text-petrol-600" />
                  </div>
                  <div>
                    <p className="font-medium text-dark-blue-900">Telefon</p>
                    <a href="tel:+491794394886" className="text-petrol-600 hover:text-petrol-700 transition-colors">
                      01794 / 394886
                    </a>
                    <p className="text-sm text-anthracite-500 mt-0.5">Mo–Fr: 9:00 – 17:00 Uhr</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 bg-green-100 rounded-xl flex items-center justify-center flex-shrink-0">
                    <MessageSquare className="w-5 h-5 text-green-600" />
                  </div>
                  <div>
                    <p className="font-medium text-dark-blue-900">WhatsApp</p>
                    <a
                      href="https://wa.me/491744731413"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-green-600 hover:text-green-700 transition-colors"
                    >
                      01744 731413
                    </a>
                    <p className="text-sm text-anthracite-500 mt-0.5">Auch abends erreichbar</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 bg-petrol-100 rounded-xl flex items-center justify-center flex-shrink-0">
                    <MapPin className="w-5 h-5 text-petrol-600" />
                  </div>
                  <div>
                    <p className="font-medium text-dark-blue-900">Adresse</p>
                    <p className="text-anthracite-600">
                      Florian Bock – BüroKlarNie<br />
                      Annenstraße 37<br />
                      06406 Bernburg (Saale)
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* WhatsApp CTA */}
            <a
              href="https://wa.me/491744731413"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 bg-green-500 hover:bg-green-600 text-white rounded-2xl p-5 transition-colors shadow-sm"
            >
              <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <p className="font-semibold">Direkt per WhatsApp schreiben</p>
                <p className="text-sm text-green-100">Schnelle Antwort, unkompliziert</p>
              </div>
            </a>
          </div>

          {/* Kontaktformular */}
          <div className="bg-white rounded-2xl p-8 border border-anthracite-100 shadow-sm">
            {sent ? (
              <div className="text-center py-8">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-8 h-8 text-green-600" />
                </div>
                <h3 className="text-xl font-semibold text-dark-blue-900 mb-2">Nachricht gesendet!</h3>
                <p className="text-anthracite-600">
                  Vielen Dank – wir melden uns in der Regel innerhalb von 24 Stunden bei Ihnen.
                </p>
              </div>
            ) : (
              <>
                <h2 className="text-xl font-semibold text-dark-blue-900 mb-6">Nachricht senden</h2>
                {error && (
                  <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                    {error}
                  </div>
                )}
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-dark-blue-900 mb-1">Name *</label>
                      <input
                        type="text" required
                        value={formData.name}
                        onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
                        placeholder="Ihr Name"
                        className="w-full px-4 py-2.5 border border-anthracite-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-petrol-500 text-dark-blue-900"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-dark-blue-900 mb-1">E-Mail *</label>
                      <input
                        type="email" required
                        value={formData.email}
                        onChange={e => setFormData(p => ({ ...p, email: e.target.value }))}
                        placeholder="ihre@email.de"
                        className="w-full px-4 py-2.5 border border-anthracite-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-petrol-500 text-dark-blue-900"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-dark-blue-900 mb-1">Betreff</label>
                    <input
                      type="text"
                      value={formData.subject}
                      onChange={e => setFormData(p => ({ ...p, subject: e.target.value }))}
                      placeholder="Worum geht es?"
                      className="w-full px-4 py-2.5 border border-anthracite-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-petrol-500 text-dark-blue-900"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-dark-blue-900 mb-1">Nachricht *</label>
                    <textarea
                      required rows={5}
                      value={formData.message}
                      onChange={e => setFormData(p => ({ ...p, message: e.target.value }))}
                      placeholder="Ihre Nachricht..."
                      className="w-full px-4 py-2.5 border border-anthracite-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-petrol-500 text-dark-blue-900 resize-none"
                    />
                  </div>
                  <button
                    type="submit" disabled={loading}
                    className="w-full flex items-center justify-center gap-2 py-3 px-6 bg-petrol-600 hover:bg-petrol-700 text-white rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? 'Wird gesendet...' : <><Send className="w-4 h-4" /> Nachricht senden</>}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
