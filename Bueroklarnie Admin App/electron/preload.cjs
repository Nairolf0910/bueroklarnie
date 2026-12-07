const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('adminApi', {
  saveFile: (payload) => ipcRenderer.invoke('save-file', payload),
  validateEInvoice: (payload) => ipcRenderer.invoke('validate-einvoice', payload),
  openBackup: () => ipcRenderer.invoke('open-backup'),
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),
  writeFiles: (payload) => ipcRenderer.invoke('write-files', payload),
  onOpenCustomer: (callback) => {
    const listener = (_event, customerId) => callback(customerId);
    ipcRenderer.on('open-customer', listener);
    return () => ipcRenderer.removeListener('open-customer', listener);
  },
});
