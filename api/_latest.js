// Single source for the latest Windows build (Ahmed, 31 Dec 2026):
// the in-app update manifest, the installer proxy and the sales site
// all read this, so a new Windows build updates every surface at once.
export const WINDOWS_LATEST = {
  version: "1.5.0",
  url: "https://ahmed-pulse.vercel.app/TradeBoss-Setup.exe",
  upstream:
    "https://github.com/ahmshowpic-bit/AHMED-PULSE/releases/download/tradeboss-windows-1.5.0/TradeBoss-Setup-1.5.0.exe",
  sha256: "ed161069e51ea1882a900bbee9917a2597ff211ceb0dc75aa8a2e59c23f2c4a4",
  sizeBytes: 84011049,
  mandatory: false,
  notes: "كل أقسام تطبيق الهاتف على الكمبيوتر: إضافة الجهاز بخطواتها، اعتماد المشتريات، الفريق وصلاحياته، التجار وحساباتهم، التقارير، الدرج ورأس المال، سجل المباعة، الأجهزة المُبلَّغ عنها، النسخة الاحتياطية، وإشعارات المحل."
};

export const ANDROID_MANIFEST_URL =
  "https://github.com/ahmshowpic-bit/AHMED-PULSE/releases/latest/download/update-manifest.json";

export const ANDROID_FALLBACK = {
  versionName: "4.34",
  apkUrl:
    "https://github.com/ahmshowpic-bit/AHMED-PULSE/releases/download/tradeboss-4.34-119/tradeboss-4.34-119-release.apk",
  sizeBytes: 43986432
};

// Latest Android build straight from the release manifest the app itself
// checks, so publishing a build updates the site and download proxy with
// no site edit. Falls back to the last known build if GitHub is down.
export async function latestAndroid() {
  try {
    const r = await fetch(ANDROID_MANIFEST_URL, { redirect: "follow" });
    if (!r.ok) throw new Error("manifest " + r.status);
    const m = await r.json();
    if (!m || typeof m.apkUrl !== "string" ||
        !m.apkUrl.startsWith("https://github.com/ahmshowpic-bit/AHMED-PULSE/releases/download/"))
      throw new Error("bad manifest");
    return {
      versionName: String(m.versionName || ""),
      versionCode: Number(m.versionCode || 0),
      apkUrl: m.apkUrl,
      sizeBytes: Number(m.sizeBytes || 0),
      notes: String(m.notes || "")
    };
  } catch {
    return { ...ANDROID_FALLBACK, versionCode: 119, notes: "" };
  }
}
