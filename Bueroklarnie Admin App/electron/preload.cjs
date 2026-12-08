const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('adminApi', {
  isDesktop: true,
  vaultStatus: () => ipcRenderer.invoke('vault-status'),
  setupVault: (password) => ipcRenderer.invoke('vault-setup', password),
  unlockVault: (password) => ipcRenderer.invoke('vault-unlock', password),
  listVaultFiles: () => ipcRenderer.invoke('vault-list'),
  exportVaultFile: (id) => ipcRenderer.invoke('vault-export-file', id),
  saveFile: (payload) => ipcRenderer.invoke('save-file', payload),
  validateEInvoice: (payload) => ipcRenderer.invoke('validate-einvoice', payload),
  openBackup: () => ipcRenderer.invoke('open-backup'),
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),
  writeFiles: (payload) => ipcRenderer.invoke('write-files', payload),
  onOpenCustomer: (callback) => {
    const listener = (_event, customerId) => callback(customerId);
    ipcRenderer.on('open-customer', listener);
    ipcRenderer.send('renderer-ready');
    return () => ipcRenderer.removeListener('open-customer', listener);
  },
});
