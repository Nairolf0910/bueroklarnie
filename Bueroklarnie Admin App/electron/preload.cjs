const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('adminApi', {
  isDesktop: true,
  // Prüft, ob ein lokaler Tresor eingerichtet ist.
  vaultStatus: () => ipcRenderer.invoke('vault-status'),
  // Richtet einen neuen lokalen Tresor mit Passwort ein.
  setupVault: (password) => ipcRenderer.invoke('vault-setup', password),
  // Entsperrt den Tresor für den aktuellen App-Prozess.
  unlockVault: (password) => ipcRenderer.invoke('vault-unlock', password),
  // Listet die verschlüsselten Tresordateien auf.
  listVaultFiles: () => ipcRenderer.invoke('vault-list'),
  // Exportiert eine Tresordatei entschlüsselt auf dem Datenträger.
  exportVaultFile: (id) => ipcRenderer.invoke('vault-export-file', id),
  // Speichert eine Datei im lokalen Tresor.
  saveFile: (payload) => ipcRenderer.invoke('save-file', payload),
  // Validiert eine E-Rechnung mit der lokalen Mustangproject-Installation.
  validateEInvoice: (payload) => ipcRenderer.invoke('validate-einvoice', payload),
  // Öffnet ein verschlüsseltes Sicherungsbackup.
  openBackup: () => ipcRenderer.invoke('open-backup'),
  // Lässt den Benutzer einen Zielordner auswählen.
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),
  // Schreibt mehrere Dateien in den Tresor oder einen Ordner.
  writeFiles: (payload) => ipcRenderer.invoke('write-files', payload),
  // Registriert die Navigation zu einer Kunden-ID aus einem Deep-Link.
  onOpenCustomer: (callback) => {
    const listener = (_event, customerId) => callback(customerId);
    ipcRenderer.on('open-customer', listener);
    ipcRenderer.send('renderer-ready');
    return () => ipcRenderer.removeListener('open-customer', listener);
  },
});
