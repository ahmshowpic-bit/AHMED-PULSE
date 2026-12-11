import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const versionPath = join(root, 'update', 'version.json');
const version = JSON.parse(readFileSync(versionPath, 'utf8'));
const apkName = process.argv[2] ? process.argv[2].split(/[\\/]/).pop() : String(version.apk || 'almotakhasess-store.apk').replace(/[^A-Za-z0-9._-]/g, '');
const apkPath = process.argv[2] || join(root, 'update', apkName);
let bytes;
try {
  bytes = readFileSync(apkPath);
} catch (e) {
  console.error(`APK file not found: ${apkPath}`);
  console.error('Put the new APK in update/ first (same file you will upload to GitHub), then run again.');
  process.exit(1);
}
const sha256 = createHash('sha256').update(bytes).digest('hex');
version.apk = apkName;
version.sha256 = sha256;
writeFileSync(versionPath, JSON.stringify(version, null, 2) + '\n');
console.log(`OK: ${apkName} (${bytes.length} bytes)`);
console.log(`sha256: ${sha256}`);
console.log(`wrote: update/version.json`);
