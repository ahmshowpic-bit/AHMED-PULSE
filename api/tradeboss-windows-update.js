// Windows in-app update manifest (Ahmed, 30 Dec 2026). The installed
// Windows app checks this on open; bump version/url/sha256/size per release.
export default function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = 200;
  res.end(JSON.stringify({
    version: "1.4.0",
    url: "https://ahmed-pulse.vercel.app/TradeBoss-Setup.exe",
    sha256: "44f4dfa24cb77a38e23c6b25b27f7c6f16c864348ace71b6dda5f25b87b0b799",
    sizeBytes: 83852475,
    mandatory: false,
    notes: "أصبحت تحديثات تطبيق ويندوز تتم تلقائيًا داخل التطبيق، مع إشعار عند توفر إصدار جديد وشريط تقدم أثناء التنزيل."
  }));
}
