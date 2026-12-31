// Windows in-app update manifest (Ahmed, 30 Dec 2026). The installed
// Windows app checks this on open. Values live in _latest.js, shared
// with the installer proxy and the sales site.
import { WINDOWS_LATEST } from "./_latest.js";

export default function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = 200;
  const { upstream, ...manifest } = WINDOWS_LATEST;
  res.end(JSON.stringify(manifest));
}
