// Windows in-app update manifest (Ahmed, 30 Dec 2026). The installed
// Windows app checks this on open; bump version/url/sha256/size per release.
export default function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = 200;
  res.end(JSON.stringify({
    version: "1.4.2",
    url: "https://ahmed-pulse.vercel.app/TradeBoss-Setup.exe",
    sha256: "76d70bacc201e502025f605f528de05bc86a5f3d0b8fb02ed5d230d1c45b0937",
    sizeBytes: 83864035,
    mandatory: false,
    notes: "تصل تغييرات المتجر أولًا بأول، ويتصل التطبيق عند الاستخدام فقط."
  }));
}
