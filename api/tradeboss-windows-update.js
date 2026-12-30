// Windows in-app update manifest (Ahmed, 30 Dec 2026). The installed
// Windows app checks this on open; bump version/url/sha256/size per release.
export default function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = 200;
  res.end(JSON.stringify({
    version: "1.5.0",
    url: "https://ahmed-pulse.vercel.app/TradeBoss-Setup.exe",
    sha256: "ed161069e51ea1882a900bbee9917a2597ff211ceb0dc75aa8a2e59c23f2c4a4",
    sizeBytes: 84011049,
    mandatory: false,
    notes: "كل أقسام تطبيق الهاتف على الكمبيوتر: إضافة الجهاز بخطواتها، اعتماد المشتريات، الفريق وصلاحياته، التجار وحساباتهم، التقارير، الدرج ورأس المال، سجل المباعة، الأجهزة المُبلَّغ عنها، النسخة الاحتياطية، وإشعارات المحل."
  }));
}
