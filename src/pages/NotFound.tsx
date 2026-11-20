import { Link } from 'react-router-dom';
import { FileCheck, Home, ArrowLeft } from 'lucide-react';

export function NotFound() {
  return (
    <div className="min-h-screen bg-anthracite-50 flex flex-col items-center justify-center px-4">
      <div className="text-center max-w-md">
        <div className="flex items-center justify-center gap-2 mb-8">
          <FileCheck className="w-10 h-10 text-petrol-600" />
          <span className="text-2xl font-bold text-dark-blue-900">BüroKlarNie</span>
        </div>
        <h1 className="text-8xl font-bold text-petrol-600 mb-4">404</h1>
        <h2 className="text-2xl font-semibold text-dark-blue-900 mb-3">Seite nicht gefunden</h2>
        <p className="text-anthracite-600 mb-8">
          Die Seite, die Sie suchen, existiert nicht oder wurde verschoben.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-2 px-5 py-3 border border-anthracite-200 text-dark-blue-900 rounded-lg font-medium hover:bg-anthracite-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Zurück
          </button>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-3 bg-petrol-600 text-white rounded-lg font-medium hover:bg-petrol-700 transition-colors"
          >
            <Home className="w-4 h-4" />
            Zur Startseite
          </Link>
        </div>
      </div>
    </div>
  );
}
