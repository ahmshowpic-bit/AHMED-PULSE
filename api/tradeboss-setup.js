// Own-domain Windows installer proxy (Ahmed, 30 Dec 2026): the customer downloads
// TradeBoss-Setup.exe from ahmed-pulse.vercel.app/tradeboss.apk and GitHub
// never shows. A plain rewrite to the GitHub release still 302-redirects
// to release-assets.githubusercontent.com, so stream it server-side.
// Range is forwarded so downloads can resume on slow connections.
import { Readable } from "node:stream";

export const config = { maxDuration: 60 };

const UPSTREAM =
  "https://github.com/ahmshowpic-bit/AHMED-PULSE/releases/download/tradeboss-windows-1.5.0/TradeBoss-Setup-1.5.0.exe";

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    return res.end("Method not allowed");
  }
  const headers = {};
  if (req.headers.range) headers.range = req.headers.range;
  let upstream;
  try {
    upstream = await fetch(UPSTREAM, { headers, redirect: "follow" });
  } catch (e) {
    res.statusCode = 502;
    return res.end("Download unavailable, try again.");
  }
  if (!upstream.ok && upstream.status !== 206) {
    res.statusCode = 502;
    return res.end("Download unavailable, try again.");
  }
  res.statusCode = upstream.status;
  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader("Content-Disposition", 'attachment; filename="TradeBoss-Setup.exe"');
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "public, max-age=3600");
  for (const h of ["content-length", "content-range", "etag", "last-modified"]) {
    const v = upstream.headers.get(h);
    if (v) res.setHeader(h, v);
  }
  if (req.method === "HEAD" || !upstream.body) return res.end();
  Readable.fromWeb(upstream.body).pipe(res);
}
