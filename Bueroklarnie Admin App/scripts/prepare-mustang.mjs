import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { chmod, cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';

const execFileAsync = promisify(execFile);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimePath = path.join(projectRoot, 'resources', 'mustang');
const mustangVersion = '2.26.0';
const mustangSha256 = '42d7868cb68264874a7b8cab4c3587b03b23ccc7cd72373da917f66758bb9736';
const markerName = '.bueroklarnie-managed-runtime.json';

const targetAliases = {
  linux: { apiOs: 'linux', marker: 'linux-x64' },
  windows: { apiOs: 'windows', marker: 'windows-x64' },
  win32: { apiOs: 'windows', marker: 'windows-x64' },
};

const requestedTarget = process.argv[2] || (process.platform === 'win32' ? 'windows' : process.platform);
const target = targetAliases[requestedTarget];
if (!target || process.arch !== 'x64') {
  throw new Error('Mustangproject-Bundles werden für Linux x64 und Windows x64 vorbereitet.');
}

// Lädt Dateien mit Größenlimit und prüft HTTP-Antworten.
async function fetchBuffer(url, maxBytes) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`Download fehlgeschlagen (${response.status}): ${url}`);
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > maxBytes) throw new Error(`Download überschreitet das Limit von ${maxBytes} Bytes.`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > maxBytes) throw new Error(`Download überschreitet das Limit von ${maxBytes} Bytes.`);
  return data;
}

// Sucht die Java-JRE-Struktur innerhalb eines entpackten Pakets.
async function findJavaHome(directory, depth = 0) {
  const executableName = target.apiOs === 'windows' ? 'java.exe' : 'java';
  if (await stat(path.join(directory, 'bin', executableName)).then(() => true, () => false)) return directory;
  if (depth >= 4) return null;

  const children = await readdir(directory, { withFileTypes: true });
  for (const child of children) {
    if (!child.isDirectory()) continue;
    const result = await findJavaHome(path.join(directory, child.name), depth + 1);
    if (result) return result;
  }
  return null;
}

// Prüft, ob Java und Mustangproject bereits vorbereitet sind.
async function existingRuntimeIsReady() {
  try {
    const marker = JSON.parse(await readFile(path.join(runtimePath, markerName), 'utf8'));
    const javaName = target.apiOs === 'windows' ? 'java.exe' : 'java';
    await stat(path.join(runtimePath, 'jre', 'bin', javaName));
    await stat(path.join(runtimePath, `Mustang-CLI-${mustangVersion}.jar`));
    return marker.target === target.marker && marker.mustangVersion === mustangVersion;
  } catch {
    return false;
  }
}

if (await existingRuntimeIsReady()) {
  console.log(`Mustangproject ${mustangVersion} ist für ${target.marker} bereits vorbereitet.`);
  process.exit(0);
}

const apiUrl = new URL(`https://api.adoptium.net/v3/assets/latest/21/hotspot`);
apiUrl.search = new URLSearchParams({
  architecture: 'x64',
  image_type: 'jre',
  os: target.apiOs,
  vendor: 'eclipse',
  project: 'jdk',
}).toString();

const assetsResponse = await fetch(apiUrl, { signal: AbortSignal.timeout(30_000) });
if (!assetsResponse.ok) throw new Error(`Adoptium-Laufzeit konnte nicht ermittelt werden (${assetsResponse.status}).`);
const assets = await assetsResponse.json();
const runtimePackage = assets[0]?.binary?.package;
if (
  !runtimePackage
  || !/^https:\/\/github\.com\/adoptium\/temurin21-binaries\/releases\//.test(runtimePackage.link)
  || !/^[0-9a-f]{64}$/i.test(runtimePackage.checksum)
  || !Number.isSafeInteger(runtimePackage.size)
) {
  throw new Error('Adoptium hat keine verifizierbaren Java-21-Laufzeitdaten geliefert.');
}

const tempPath = await mkdtemp(path.join(os.tmpdir(), 'bueroklarnie-mustang-'));
const archivePath = path.join(tempPath, runtimePackage.name);
const extractedPath = path.join(tempPath, 'extracted');

try {
  console.log(`Lade Java 21 JRE für ${target.marker} herunter …`);
  const runtimeArchive = await fetchBuffer(runtimePackage.link, 150 * 1024 * 1024);
  if (runtimeArchive.length !== runtimePackage.size) throw new Error('Die heruntergeladene Java-Laufzeit hat eine unerwartete Größe.');
  const runtimeHash = createHash('sha256').update(runtimeArchive).digest('hex');
  if (runtimeHash !== runtimePackage.checksum.toLowerCase()) throw new Error('SHA-256-Prüfung der Java-Laufzeit fehlgeschlagen.');
  await writeFile(archivePath, runtimeArchive);
  await mkdir(extractedPath);
  if (runtimePackage.name.toLowerCase().endsWith('.zip') && process.platform !== 'win32') {
    await execFileAsync('python3', ['-m', 'zipfile', '-e', archivePath, extractedPath], { timeout: 120_000 });
  } else {
    await execFileAsync('tar', ['-xf', archivePath, '-C', extractedPath], { timeout: 120_000 });
  }

  const javaHome = await findJavaHome(extractedPath);
  if (!javaHome) throw new Error('Java konnte im entpackten Adoptium-Paket nicht gefunden werden.');

  console.log(`Lade Mustangproject CLI ${mustangVersion} herunter …`);
  const cliUrl = `https://www.mustangproject.org/deploy/Mustang-CLI-${mustangVersion}.jar`;
  const cliJar = await fetchBuffer(cliUrl, 100 * 1024 * 1024);
  const cliHash = createHash('sha256').update(cliJar).digest('hex');
  if (cliHash !== mustangSha256) throw new Error('SHA-256-Prüfung des Mustangproject-CLI fehlgeschlagen.');

  const notice = await fetchBuffer('https://www.mustangproject.org/deploy/NOTICE', 2 * 1024 * 1024);
  const apacheLicense = await fetchBuffer('https://www.apache.org/licenses/LICENSE-2.0.txt', 2 * 1024 * 1024);

  const marker = await readFile(path.join(runtimePath, markerName), 'utf8').then(
    (content) => JSON.parse(content),
    () => null,
  );
  const existingEntries = await readdir(runtimePath).catch(() => []);
  if (existingEntries.length && !marker) {
    throw new Error(`Vorhandene Dateien in ${runtimePath} werden nicht automatisch überschrieben.`);
  }
  if (marker) await rm(runtimePath, { recursive: true, force: true });

  await mkdir(path.join(runtimePath, 'jre'), { recursive: true });
  await cp(javaHome, path.join(runtimePath, 'jre'), { recursive: true });
  await writeFile(path.join(runtimePath, `Mustang-CLI-${mustangVersion}.jar`), cliJar);
  await writeFile(path.join(runtimePath, 'Mustang-NOTICE.txt'), notice);
  await writeFile(path.join(runtimePath, 'Apache-2.0-LICENSE.txt'), apacheLicense);
  await writeFile(path.join(runtimePath, markerName), JSON.stringify({
    target: target.marker,
    mustangVersion,
    javaVersion: 21,
    runtimeSha256: runtimeHash,
    mustangSha256: cliHash,
  }, null, 2));
  if (target.apiOs === 'linux') {
    await chmod(path.join(runtimePath, 'jre', 'bin', 'java'), 0o755);
  }
  console.log(`Java 21 und Mustangproject ${mustangVersion} für ${target.marker} sind bereit.`);
} finally {
  await rm(tempPath, { recursive: true, force: true });
}
