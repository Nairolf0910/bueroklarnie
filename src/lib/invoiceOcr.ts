const MAX_PDF_PAGES = 10;
const MIN_NATIVE_TEXT_LENGTH = 24;

// Prüft, ob eine Datei für die lokale Rechnungs-OCR geeignet ist.
export function supportsInvoiceOcr(file: File) {
  const name = file.name.toLowerCase();
  return file.type === 'application/pdf'
    || name.endsWith('.pdf')
    || file.type.startsWith('image/')
    || /\.(jpe?g|png|webp|tiff?)$/.test(name);
}

// Erkennt Text in einer Rechnungsdatei mit OCR.
export async function recognizeInvoiceText(file: File): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;

  try {
    if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|tiff?)$/i.test(file.name)) {
      worker = await createWorker('deu');
      const { data } = await worker.recognize(file);
      return data.text.trim();
    }

    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdfWorker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker.default;

    const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
    const pdf = await loadingTask.promise;
    const pageCount = Math.min(pdf.numPages, MAX_PDF_PAGES);
    const pages: string[] = [];

    try {
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const nativeText = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .trim();

        if (nativeText.length >= MIN_NATIVE_TEXT_LENGTH) {
          pages.push(`[Seite ${pageNumber}]\n${nativeText}`);
          continue;
        }

        worker ??= await createWorker('deu');
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('OCR-Canvas konnte nicht erstellt werden.');

        await page.render({ canvasContext: context, canvas, viewport }).promise;
        const { data } = await worker.recognize(canvas);
        pages.push(`[Seite ${pageNumber}]\n${data.text.trim()}`);
        canvas.width = 0;
        canvas.height = 0;
      }
    } finally {
      await loadingTask.destroy();
    }

    if (pageCount < pdf.numPages) {
      pages.push(`[Hinweis: OCR auf die ersten ${MAX_PDF_PAGES} Seiten begrenzt.]`);
    }
    return pages.join('\n\n').trim();
  } finally {
    await worker?.terminate();
  }
}
