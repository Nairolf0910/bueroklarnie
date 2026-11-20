import { X, Download, FileText } from 'lucide-react';
import { useEffect } from 'react';

interface FilePreviewModalProps {
  fileName: string;
  fileType: string;
  signedUrl: string;
  onClose: () => void;
  onDownload: () => void;
}

export function FilePreviewModal({ fileName, fileType, signedUrl, onClose, onDownload }: FilePreviewModalProps) {
  const isImage = fileType?.startsWith('image/');
  const isPdf = fileType === 'application/pdf';

  // ESC-Taste schließt das Modal
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-anthracite-100 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <FileText className="w-5 h-5 text-petrol-600 flex-shrink-0" />
            <p className="font-semibold text-dark-blue-900 truncate">{fileName}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={onDownload}
              className="inline-flex items-center gap-2 px-3 py-1.5 bg-petrol-600 text-white text-sm rounded-lg hover:bg-petrol-700 transition-colors"
            >
              <Download className="w-4 h-4" /> Herunterladen
            </button>
            <button onClick={onClose} className="p-2 hover:bg-anthracite-100 rounded-lg transition-colors">
              <X className="w-5 h-5 text-anthracite-600" />
            </button>
          </div>
        </div>

        {/* Inhalt */}
        <div className="flex-1 overflow-auto flex items-center justify-center bg-anthracite-50 p-4">
          {isImage && (
            <img
              src={signedUrl}
              alt={fileName}
              className="max-w-full max-h-full object-contain rounded-lg shadow"
            />
          )}
          {isPdf && (
            <iframe
              src={signedUrl}
              title={fileName}
              className="w-full h-full min-h-[60vh] rounded-lg border-0"
            />
          )}
          {!isImage && !isPdf && (
            <div className="text-center py-12">
              <FileText className="w-16 h-16 text-anthracite-300 mx-auto mb-4" />
              <p className="text-anthracite-600 font-medium mb-2">Vorschau nicht verfügbar</p>
              <p className="text-anthracite-400 text-sm mb-4">Dieser Dateityp kann nicht direkt angezeigt werden.</p>
              <button
                onClick={onDownload}
                className="inline-flex items-center gap-2 px-4 py-2 bg-petrol-600 text-white rounded-lg hover:bg-petrol-700 transition-colors"
              >
                <Download className="w-4 h-4" /> Datei herunterladen
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
