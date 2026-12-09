// Wandelt einen Base64-String in Byte-Daten um.
function toBlob(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

// Speichert Byte-Daten über einen temporären Browser-Download.
function downloadBytes(name: string, bytes: Uint8Array, type = 'application/octet-stream') {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const url = URL.createObjectURL(new Blob([copy.buffer], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFileName(name: string) {
  return Array.from(name, (character) => {
    const code = character.charCodeAt(0);
    return '<>:"/\\|?*'.includes(character) || code <= 0x1f ? '_' : character;
  }).join('');
}

if (!window.adminApi) {
  Object.defineProperty(window, 'adminApi', {
    configurable: true,
    value: {
      isDesktop: false,
      async saveFile({ name, base64 }: { name: string; base64: string }) {
        downloadBytes(name, toBlob(base64));
        return { canceled: false, filePath: name };
      },
      // Öffnet die Auswahl für ein verschlüsseltes Browser-Backup.
      async openBackup() {
        return new Promise((resolve) => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.bknbak';
          input.onchange = async () => {
            const file = input.files?.[0];
            if (!file) {
              resolve(null);
              return;
            }
            const bytes = new Uint8Array(await file.arrayBuffer());
            let binary = '';
            for (let index = 0; index < bytes.length; index += 0x8000) {
              binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
            }
            resolve({ name: file.name, base64: btoa(binary) });
          };
          input.click();
        });
      },
      async chooseFolder() {
        if (!('showDirectoryPicker' in window)) {
          return null;
        }
        return (window as unknown as {
          showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
        }).showDirectoryPicker();
      },
      async writeFiles({ folder, files }: {
        folder: FileSystemDirectoryHandle | null;
        files: Array<{ name: string; base64: string }>;
      }) {
        if (!folder) {
          const written: string[] = [];
          for (const file of files) {
            downloadBytes(file.name, toBlob(file.base64));
            written.push(file.name);
          }
          return written;
        }
        const written: string[] = [];
        for (const file of files) {
          const safeName = sanitizeFileName(file.name);
          const handle = await folder.getFileHandle(safeName, { create: true });
          const writable = await handle.createWritable();
          await writable.write(toBlob(file.base64));
          await writable.close();
          written.push(safeName);
        }
        return written;
      },
      // Meldet, dass die E-Rechnungsprüfung nur in der Desktop-App verfügbar ist.
      async validateEInvoice() {
        throw new Error('Die lokale Mustang-E-Rechnungsprüfung ist nur in der Desktop-App verfügbar.');
      },
      onOpenCustomer(callback: (customerId: string) => void) {
        const customerId = new URLSearchParams(window.location.search).get('customer');
        if (customerId) {
          queueMicrotask(() => callback(customerId));
        }
        return () => undefined;
      },
    },
  });
}
