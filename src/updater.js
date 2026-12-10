// تحديث التطبيق (من غير سيرفر). الملفين في الريبو: مجلد update/
//   update/version.json  +  update/almotakhasess-store.apk
import { Capacitor, registerPlugin } from '@capacitor/core';

export const UPDATE_BASE = 'https://raw.githubusercontent.com/ahmshowpic-bit/AHMED-PULSE/main/update/';
export const VERSION_FILE = 'version.json';

let plugin = null;
try { plugin = registerPlugin('Updater'); } catch (e) { plugin = null; }

export const updaterAvailable = () => {
  try { return Capacitor.isNativePlatform() || !!window.__UPD_MOCK; } catch (e) { return !!window.__UPD_MOCK; }
};
const P = () => (window.__UPD_MOCK || plugin);

export const getInfo = () => P().info();
export const openInstallSettings = () => P().openInstallSettings();
export const cleanup = () => P().cleanup().catch(() => {});
export const installApk = () => P().install();
export const onProgress = (fn) => P().addListener('progress', fn);

// بيرجع { versionCode, versionName, notes, apk, force } لو فيه إصدار أحدث، وإلا null.
// أي فشل (مفيش نت / الملف مش موجود / JSON بايظ) = null: التطبيق يفتح عادي ومبيتقفلش.
export async function checkForUpdate() {
  try {
    if (!updaterAvailable()) return null;
    const info = await getInfo();
    const r = await P().check({ url: UPDATE_BASE + VERSION_FILE + '?t=' + Date.now() });
    if (!r || !r.ok || !r.body) return null;
    const j = JSON.parse(r.body);
    const code = Number(j.versionCode);
    if (!Number.isFinite(code) || code <= Number(info.versionCode)) return null;
    // باتش فرقي للنسخة المثبتة عند المستخدم (لو موجود): بننزّل الفرق بس
    const patches = Array.isArray(j.patches) ? j.patches : [];
    const mine = Number(info.versionCode);
    const pat = patches.find((x) => x && Number(x.from) === mine && x.file && /^[0-9a-fA-F]{64}$/.test(String(x.sha256 || '')));
    return {
      patch: pat ? {
        file: String(pat.file).replace(/[^A-Za-z0-9._-]/g, ''),
        sha256: String(pat.sha256).toLowerCase(),
        size: Number(pat.size) || 0,
      } : null,
      versionCode: code,
      versionName: String(j.versionName || ''),
      notes: String(j.notes || ''),
      apk: String(j.apk || 'almotakhasess-store.apk').replace(/[^A-Za-z0-9._-]/g, ''),
      force: j.force !== false,
      sha256: /^[0-9a-fA-F]{64}$/.test(String(j.sha256 || '')) ? String(j.sha256).toLowerCase() : '',
      canInstall: !!info.canInstall,
      current: info.versionName,
    };
  } catch (e) { return null; }
}

export const downloadStatus = () => P().status();
export const downloadApk = (u) => P().download({
  url: UPDATE_BASE + u.apk + '?t=' + Date.now(),
  minVersionCode: u.versionCode,
  sha256: u.sha256 || '',
  patchUrl: u.patch ? UPDATE_BASE + u.patch.file + '?t=' + Date.now() : '',
  patchSha: u.patch ? u.patch.sha256 : '',
});
export const canInstallNow = async () => { try { return !!(await getInfo()).canInstall; } catch (e) { return false; } };
