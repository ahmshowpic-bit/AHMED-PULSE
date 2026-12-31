// Sales-site latest builds (Ahmed, 31 Dec 2026): the site shows the
// current Android/Windows versions and sizes, resolved live from the
// same manifests the apps update from. No site edit per release.
import { WINDOWS_LATEST, latestAndroid } from "./_latest.js";

export default async function handler(req, res) {
  const android = await latestAndroid();
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.statusCode = 200;
  res.end(JSON.stringify({
    android: {
      version: android.versionName,
      sizeBytes: android.sizeBytes,
      url: "/tradeboss.apk"
    },
    windows: {
      version: WINDOWS_LATEST.version,
      sizeBytes: WINDOWS_LATEST.sizeBytes,
      url: "/TradeBoss-Setup.exe"
    },
    ios: { url: "/tradeboss" }
  }));
}
