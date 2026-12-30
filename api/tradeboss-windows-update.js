// Windows in-app update manifest (Ahmed, 30 Dec 2026). The installed
// Windows app checks this on open; bump version/url/sha256/size per release.
export default function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = 200;
  res.end(JSON.stringify({
    version: "1.4.1",
    url: "https://ahmed-pulse.vercel.app/TradeBoss-Setup.exe",
    sha256: "0a4a68d6c2de17affdae09e5d9f4692bdd9c38b8ca51075b2d0763b62719441a",
    sizeBytes: 83845617,
    mandatory: false,
    notes: "أُضيف رقم الإدارة مع زرّي الاتصال وواتساب في شاشات الحظر والترخيص والصيانة، وعدّ تنازلي للفترة التجريبية."
  }));
}
