const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { execFile } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs/promises');
const os = require('os');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);
const MUSTANG_VERSION = '2.26.0';
const MAX_EINVOICE_BYTES = 50 * 1024 * 1024;
const CUSTOMER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VAULT_MAGIC = Buffer.from('BKNV1');
const VAULT_ITERATIONS = 310_000;
let mainWindow = null;
let pendingCustomerId = null;
let rendererReady = false;
let vaultKey = null;
let vaultWriteQueue = Promise.resolve();

// Ermittelt den Pfad zur lokalen Tresorkonfiguration.
function vaultConfigPath() {
  return path.join(app.getPath('userData'), 'vault-config.json');
}

// Ermittelt den Speicherordner des verschlüsselten Tresors.
function vaultDirectory() {
  return path.join(app.getPath('userData'), 'encrypted-vault');
}

// Leitet aus Passwort und Salt den lokalen Tresorschlüssel ab.
function deriveVaultKey(password, salt) {
  return crypto.pbkdf2Sync(password, salt, VAULT_ITERATIONS, 32, 'sha256');
}

// Erzeugt den lokalen Prüfwert zur Passwortverifikation.
function vaultVerifier(key) {
  return crypto.createHmac('sha256', key).update('Bueroklarnie local vault verifier v1').digest();
}

// Stellt sicher, dass der Tresor entsperrt ist.
function requireVaultKey() {
  if (!vaultKey) throw new Error('Der lokale Tresor ist gesperrt. Bitte App neu starten und entsperren.');
  return vaultKey;
}

// Verschlüsselt Tresordaten mit AES-GCM.
function encryptVaultBytes(value) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.createHmac('sha256', requireVaultKey()).update(salt).digest();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value), cipher.final()]);
  return Buffer.concat([VAULT_MAGIC, salt, iv, cipher.getAuthTag(), encrypted]);
}

// Entschlüsselt und validiert verschlüsselte Tresordaten.
function decryptVaultBytes(value) {
  if (value.length < 50 || !value.subarray(0, 5).equals(VAULT_MAGIC)) {
    throw new Error('Die Tresordatei ist beschädigt oder hat ein unbekanntes Format.');
  }
  const salt = value.subarray(5, 21);
  const iv = value.subarray(21, 33);
  const tag = value.subarray(33, 49);
  const key = crypto.createHmac('sha256', requireVaultKey()).update(salt).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(value.subarray(49)), decipher.final()]);
}

// Liest die verschlüsselte Liste der Tresordateien.
async function readVaultManifest() {
  const manifestPath = path.join(vaultDirectory(), 'manifest.bknvault');
  try {
    const encrypted = await fs.readFile(manifestPath);
    const manifest = JSON.parse(decryptVaultBytes(encrypted).toString('utf8'));
    if (!Array.isArray(manifest)) throw new Error('Das Tresorverzeichnis ist ungültig.');
    return manifest;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

// Schreibt die verschlüsselte Tresordateiliste atomar.
async function writeVaultManifest(manifest) {
  const target = path.join(vaultDirectory(), 'manifest.bknvault');
  const temporary = `${target}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(temporary, encryptVaultBytes(Buffer.from(JSON.stringify(manifest))), { mode: 0o600 });
  await fs.rename(temporary, target);
}

// Ordnet parallele Tresorschreibvorgänge seriell an.
function serializeVaultWrite(operation) {
  const task = vaultWriteQueue.then(operation);
  vaultWriteQueue = task.then(() => undefined, () => undefined);
  return task;
}

// Speichert eine Datei sicher und verschlüsselt im lokalen Tresor.
async function saveToVault(name, content) {
  const safeName = path.basename(name)
    .replace(/[<>:"/\\|?*]/g, '_')
    .split('')
    .filter((character) => character.charCodeAt(0) >= 32)
    .join('')
    .trim();
  if (!safeName) throw new Error('Der Dateiname für den Tresor ist ungültig.');
  const bytes = Buffer.isBuffer(content) ? content : Buffer.from(content);
  if (!bytes.length) throw new Error('Leere Dateien können nicht im Tresor gespeichert werden.');

  return serializeVaultWrite(async () => {
    const directory = vaultDirectory();
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    const id = crypto.randomUUID();
    const filePath = path.join(directory, `${id}.bknvault`);
    const manifest = await readVaultManifest();
    await fs.writeFile(filePath, encryptVaultBytes(bytes), { flag: 'wx', mode: 0o600 });
    try {
      manifest.push({ id, name: safeName, createdAt: new Date().toISOString() });
      await writeVaultManifest(manifest);
    } catch (error) {
      await fs.rm(filePath, { force: true });
      throw error;
    }
    return { id, name: safeName, filePath };
  });
}

// Extrahiert eine gültige Kunden-ID aus einem Deep-Link.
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

// Übermittelt eine wartende Kunden-ID an den Renderer.
function deliverPendingCustomerId() {
  if (!pendingCustomerId || !rendererReady || !mainWindow || mainWindow.webContents.isLoading()) return;
  mainWindow.webContents.send('open-customer', pendingCustomerId);
  pendingCustomerId = null;
}

// Verarbeitet Kunden-Deep-Links und öffnet den passenden Kunden.
function handleDeepLink(value) {
  const customerId = customerIdFromUrl(value);
  if (!customerId) return;
  pendingCustomerId = customerId;
  deliverPendingCustomerId();
  mainWindow?.focus();
}

// Erstellt das Hauptfenster der Electron-Anwendung.
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'BüroKlarNie Admin',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      partition: 'bueroklarnie-admin-session',
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  rendererReady = false;
  mainWindow.webContents.on('did-start-loading', () => { rendererReady = false; });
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
    }
    const deepLink = process.argv.find((argument) => argument.startsWith('bueroklarnie-admin://'));
    if (deepLink) handleDeepLink(deepLink);
    createWindow();
  });
}
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// Meldet, ob der lokale Tresor bereits eingerichtet ist.
ipcMain.handle('vault-status', async () => {
  try {
    await fs.access(vaultConfigPath());
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
});

// Richtet den lokalen verschlüsselten Tresor mit einem neuen Passwort ein.
ipcMain.handle('vault-setup', async (_event, password) => {
  if (typeof password !== 'string' || password.length < 12) {
    throw new Error('Das Tresorpasswort muss mindestens 12 Zeichen lang sein.');
  }
  const configPath = vaultConfigPath();
  try {
    await fs.access(configPath);
    throw new Error('Der Tresor wurde bereits eingerichtet. Bitte entsperren Sie ihn.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const salt = crypto.randomBytes(16);
  const key = deriveVaultKey(password, salt);
  const config = {
    version: 1,
    salt: salt.toString('base64'),
    verifier: vaultVerifier(key).toString('base64'),
  };
  await fs.mkdir(app.getPath('userData'), { recursive: true });
  await fs.mkdir(vaultDirectory(), { recursive: true, mode: 0o700 });
  await fs.writeFile(configPath, JSON.stringify(config), { flag: 'wx', mode: 0o600 });
  vaultKey = key;
  return true;
});

// Entsperrt den lokalen Tresor mit dem Benutzerpasswort.
ipcMain.handle('vault-unlock', async (_event, password) => {
  if (typeof password !== 'string' || !password) throw new Error('Bitte geben Sie das Tresorpasswort ein.');
  const config = JSON.parse(await fs.readFile(vaultConfigPath(), 'utf8'));
  if (config.version !== 1) throw new Error('Die lokale Tresorkonfiguration wird nicht unterstützt.');
  const salt = Buffer.from(config.salt, 'base64');
  const expected = Buffer.from(config.verifier, 'base64');
  if (salt.length !== 16 || expected.length !== 32) throw new Error('Die lokale Tresorkonfiguration ist beschädigt.');
  const key = deriveVaultKey(password, salt);
  if (!crypto.timingSafeEqual(vaultVerifier(key), expected)) {
    key.fill(0);
    throw new Error('Das Tresorpasswort ist falsch.');
  }
  vaultKey?.fill(0);
  vaultKey = key;
  return true;
});

// Gibt die Metadaten der verschlüsselten Tresordateien zurück.
ipcMain.handle('vault-list', async () => {
  const manifest = await readVaultManifest();
  return manifest.map(({ id, name, createdAt }) => ({ id, name, createdAt }));
});

// Exportiert eine ausgewählte Tresordatei in Klartext.
ipcMain.handle('vault-export-file', async (_event, id) => {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) {
    throw new Error('Die Tresordatei ist ungültig.');
  }
  const manifest = await readVaultManifest();
  const entry = manifest.find((item) => item.id === id);
  if (!entry) throw new Error('Die Datei wurde im Tresor nicht gefunden.');
  const encrypted = await fs.readFile(path.join(vaultDirectory(), `${id}.bknvault`));
  const content = decryptVaultBytes(encrypted);
  const extension = path.extname(entry.name).slice(1) || '*';
  const result = await dialog.showSaveDialog({
    title: 'Datei entschlüsselt exportieren',
    defaultPath: entry.name,
    filters: [{ name: 'Datei', extensions: [extension] }, { name: 'Alle Dateien', extensions: ['*'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  await fs.writeFile(result.filePath, content);
  return { canceled: false, filePath: result.filePath };
});

// Löst wartende Kunden-Navigation aus, sobald der Renderer bereit ist.
ipcMain.on('renderer-ready', (event) => {
  if (event.sender !== mainWindow?.webContents) return;
  rendererReady = true;
  deliverPendingCustomerId();
});

// Speichert eine Base64-Datei in den lokalen Tresor.
ipcMain.handle('save-file', async (_event, { name, base64 }) => {
  if (typeof name !== 'string' || typeof base64 !== 'string') {
    throw new Error('Datei oder Dateiname fehlt.');
  }
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) {
    throw new Error('Der Dateiinhalt ist ungültig.');
  }
  const saved = await saveToVault(name, Buffer.from(base64, 'base64'));
  return { canceled: false, filePath: `Lokaler Tresor / ${saved.name}` };
});

// Öffnet einen Datei-Dialog zur Auswahl eines verschlüsselten Backups.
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

// Validiert und extrahiert eine E-Rechnung mit Mustangproject.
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

// Öffnet einen Ordner-Dialog für Exportziele.
ipcMain.handle('choose-folder', async () => {
  const result = await dialog.showOpenDialog({ title: 'Zielordner wählen', properties: ['openDirectory', 'createDirectory'] });
  if (result.canceled || result.filePaths[0] == null) return null;
  return result.filePaths[0];
});

// Schreibt mehrere Dateien gebündelt in den Tresor.
ipcMain.handle('write-files', async (_event, { files }) => {
  if (!Array.isArray(files)) throw new Error('Die Dateiliste ist ungültig.');
  const written = [];
  for (const file of files) {
    if (typeof file.name !== 'string' || typeof file.base64 !== 'string') {
      throw new Error('Eine Tresordatei enthält ungültige Daten.');
    }
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(file.base64)) {
      throw new Error(`Der Dateiinhalt von "${file.name}" ist ungültig.`);
    }
    const saved = await saveToVault(file.name, Buffer.from(file.base64, 'base64'));
    written.push(saved.name);
  }
  return written;
});

app.on('before-quit', () => {
  vaultKey?.fill(0);
  vaultKey = null;
});
