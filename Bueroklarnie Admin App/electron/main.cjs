const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs/promises');

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'BüroKlarNie Admin',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (!app.isPackaged) {
    win.loadURL('http://127.0.0.1:5173');
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

ipcMain.handle('save-file', async (_event, { name, base64 }) => {
  const extension = path.extname(name).replace('.', '').toLowerCase();
  const filter = extension === 'pdf'
    ? { name: 'PDF', extensions: ['pdf'] }
    : extension === 'xlsx'
    ? { name: 'Excel-Arbeitsmappe', extensions: ['xlsx'] }
    : extension === 'bknbak'
      ? { name: 'Verschlüsseltes Backup', extensions: ['bknbak'] }
      : { name: 'Alle Dateien', extensions: ['*'] };
  const result = await dialog.showSaveDialog({
    title: 'Datei speichern',
    defaultPath: name,
    filters: [filter, { name: 'Alle Dateien', extensions: ['*'] }],
  });

  ipcMain.handle('open-backup', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Verschlüsseltes Backup auswählen',
      properties: ['openFile'],
      filters: [{ name: 'BüroKlarNie Backup', extensions: ['bknbak'] }, { name: 'Alle Dateien', extensions: ['*'] }],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const content = await fs.readFile(result.filePaths[0]);
    return { name: path.basename(result.filePaths[0]), base64: content.toString('base64') };
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  await fs.writeFile(result.filePath, Buffer.from(base64, 'base64'));
  return { canceled: false, filePath: result.filePath };
});

ipcMain.handle('choose-folder', async () => {
  const result = await dialog.showOpenDialog({ title: 'Zielordner wählen', properties: ['openDirectory', 'createDirectory'] });
  if (result.canceled || result.filePaths[0] == null) return null;
  return result.filePaths[0];
});

ipcMain.handle('write-files', async (_event, { folder, files }) => {
  await fs.mkdir(folder, { recursive: true });
  const written = [];
  for (const file of files) {
    const safeName = file.name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
    const target = path.join(folder, safeName);
    await fs.writeFile(target, Buffer.from(file.base64, 'base64'));
    written.push(target);
  }
  return written;
});
