const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs/promises');
const os = require('os');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);
const MUSTANG_VERSION = '2.26.0';
const MAX_EINVOICE_BYTES = 50 * 1024 * 1024;
const CUSTOMER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let mainWindow = null;
let pendingCustomerId = null;

function customerIdFromUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'bueroklarnie-admin:') return null;
    const id = url.hostname === 'customer' ? url.pathname.slice(1) : '';
    return CUSTOMER_ID_PATTERN.test(id) ? id : null;
  } catch {
    return null;
  }
}

function deliverPendingCustomerId() {
  if (!pendingCustomerId || !mainWindow || mainWindow.webContents.isLoading()) return;
  mainWindow.webContents.send('open-customer', pendingCustomerId);
  pendingCustomerId = null;
}

function handleDeepLink(value) {
  const customerId = customerIdFromUrl(value);
  if (!customerId) return;
  pendingCustomerId = customerId;
  if (mainWindow && !mainWindow.webContents.isLoading()) {
    deliverPendingCustomerId();
  }
  mainWindow?.focus();
}

function createWindow() {
  mainWindow = new BrowserWindow({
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

  mainWindow.webContents.on('did-finish-load', deliverPendingCustomerId);
  mainWindow.on('closed', () => { mainWindow = null; });
  if (!app.isPackaged) {
    mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const deepLink = commandLine.find((argument) => argument.startsWith('bueroklarnie-admin://'));
    if (deepLink) handleDeepLink(deepLink);
    mainWindow?.focus();
  });
  app.on('open-url', (event, url) => {
    event.preventDefault();
    handleDeepLink(url);
  });

  app.whenReady().then(() => {
    if (app.isPackaged) {
      app.setAsDefaultProtocolClient('bueroklarnie-admin');
    } else {
      app.setAsDefaultProtocolClient('bueroklarnie-admin', process.execPath, [path.resolve(process.argv[1])]);
      const deepLink = process.argv.find((argument) => argument.startsWith('bueroklarnie-admin://'));
      if (deepLink) handleDeepLink(deepLink);
    }
    createWindow();
  });
}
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
    : extension === 'xml'
      ? { name: 'E-Rechnung XML', extensions: ['xml'] }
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

  if (result.canceled || !result.filePath) return { canceled: true };
  await fs.writeFile(result.filePath, Buffer.from(base64, 'base64'));
  return { canceled: false, filePath: result.filePath };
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

ipcMain.handle('validate-einvoice', async (_event, payload) => {
  const { name, base64 } = payload || {};
  if (typeof name !== 'string') throw new Error('Der Dateiname der E-Rechnung fehlt.');
  const extension = path.extname(name).toLowerCase();
  if (!['.pdf', '.xml'].includes(extension)) {
    throw new Error('Mustangproject kann hier nur PDF- und XML-E-Rechnungen prüfen.');
  }
  if (
    typeof base64 !== 'string'
    || base64.length > Math.ceil(MAX_EINVOICE_BYTES * 4 / 3) + 8
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)
  ) {
    throw new Error('Die E-Rechnung ist ungültig oder größer als 50 MB.');
  }

  const input = Buffer.from(base64, 'base64');
  if (input.length === 0 || input.length > MAX_EINVOICE_BYTES) {
    throw new Error('Die E-Rechnung ist leer oder größer als 50 MB.');
  }

  const runtimeDirectory = app.isPackaged
    ? path.join(process.resourcesPath, 'mustang')
    : path.join(__dirname, '../resources/mustang');
  const executableName = process.platform === 'win32' ? 'java.exe' : 'java';
  const javaPath = path.join(runtimeDirectory, 'jre', 'bin', executableName);
  const cliPath = path.join(runtimeDirectory, `Mustang-CLI-${MUSTANG_VERSION}.jar`);
  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'bueroklarnie-einvoice-'));
  const sourcePath = path.join(tempDirectory, extension === '.pdf' ? 'source.pdf' : 'source.xml');

  try {
    await fs.access(javaPath);
    await fs.access(cliPath);
    await fs.writeFile(sourcePath, input, { flag: 'wx' });

    const runMustang = async (args) => {
      try {
        const result = await execFileAsync(javaPath, [
          '-Xmx1G',
          '-Dfile.encoding=UTF-8',
          '-jar',
          cliPath,
          '--disable-file-logging',
          ...args,
        ], {
          cwd: tempDirectory,
          encoding: 'utf8',
          maxBuffer: 16 * 1024 * 1024,
          timeout: 180_000,
          windowsHide: true,
        });
        return { exitCode: 0, stdout: result.stdout, stderr: result.stderr };
      } catch (error) {
        if (Number.isInteger(error.code)) {
          return {
            exitCode: error.code,
            stdout: error.stdout || '',
            stderr: error.stderr || '',
          };
        }
        throw new Error(`Mustangproject konnte nicht ausgeführt werden: ${error.message}`);
      }
    };

    const validation = await runMustang(['--action', 'validate', '--source', sourcePath]);
    let extractedXml = extension === '.xml' ? input.toString('utf8') : null;
    let extractionError = null;
    let extractionOutput = '';
    let extractionExitCode = null;
    if (extension === '.pdf') {
      const extractedPath = path.join(tempDirectory, 'extracted.xml');
      try {
        const extraction = await runMustang(['--action', 'extract', '--source', sourcePath, '--out', extractedPath]);
        extractionExitCode = extraction.exitCode;
        extractedXml = await fs.readFile(extractedPath, 'utf8').catch((error) => {
          if (error.code === 'ENOENT') return null;
          throw error;
        });
        if (!extractedXml) extractionOutput = extraction.stderr.slice(0, 8000) || extraction.stdout.slice(0, 8000);
      } catch (error) {
        extractionError = error.message;
      }
    }

    return {
      validationExitCode: validation.exitCode,
      validationXml: validation.stdout,
      validationStderr: validation.stderr.slice(0, 8000),
      extractedXml,
      extractionError,
      extractionOutput,
      extractionExitCode,
    };
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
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
