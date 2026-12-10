package app.vercel.ahmed_pulse.twa;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.os.Environment;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * تنزيل الباتش وتطبيقه في الخلفية (WorkManager).
 *
 * - بيشتغل حتى لو التطبيق اتقفل، وبيكمّل بعد ريستارت الجهاز (WorkManager بيعيد الجدولة).
 * - شبكة مطلوبة (NetworkType.CONNECTED) + backoff تلقائي لو النت قطع.
 * - التنزيل بيكمّل من مكانه (Range + ملف .part).
 * - أي خطوة فشلت (تنزيل/تطبيق/هاش/توقيع/إصدار) → fallback تلقائي للـAPK الكامل.
 */
public class PatchWorker extends Worker {

    static final String K_URL = "patchUrl";
    static final String K_SHA = "patchSha";
    static final String K_SIZE = "patchSize";
    static final String K_APK_SHA = "apkSha";
    static final String K_CODE = "code";
    static final String K_FULL_URL = "fullUrl";

    public PatchWorker(@NonNull Context ctx, @NonNull WorkerParameters p) { super(ctx, p); }

    private SharedPreferences prefs() { return getApplicationContext().getSharedPreferences("updater", Context.MODE_PRIVATE); }

    private File dir() {
        File d = getApplicationContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (d == null) d = new File(getApplicationContext().getCacheDir(), "updates");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private void setState(String st, int pct, String err) {
        SharedPreferences.Editor e = prefs().edit()
                .putString("dl_mode", "patch")
                .putString("dl_state", st)
                .putInt("dl_pct", pct);
        if (err != null) e.putString("dl_err", err);
        e.apply();
    }

    /** لو الباتش فشل: نكمل بالـAPK الكامل بدل ما نسيب المستخدم واقف. */
    private void fallback(String reason) {
        try {
            String full = getInputData().getString(K_FULL_URL);
            String apkSha = getInputData().getString(K_APK_SHA);
            long code = getInputData().getLong(K_CODE, 0L);
            if (full == null || full.length() == 0) { setState("error", -1, reason); return; }
            Intent si = new Intent(getApplicationContext(), UpdateDownloadService.class);
            si.putExtra(UpdateDownloadService.EXTRA_URL, full);
            si.putExtra(UpdateDownloadService.EXTRA_SHA, apkSha == null ? "" : apkSha);
            si.putExtra(UpdateDownloadService.EXTRA_CODE, code);
            prefs().edit().putString("dl_mode", "svc").putString("dl_state", "running")
                    .putLong("dl_code", code).putLong("dl_min", code)
                    .putString("dl_sha", apkSha == null ? "" : apkSha).apply();
            if (Build.VERSION.SDK_INT >= 26) getApplicationContext().startForegroundService(si);
            else getApplicationContext().startService(si);
        } catch (Exception e) {
            setState("error", -1, reason);
        }
    }

    private static String sha256(File f) throws IOException {
        return PatchApplier.sha256Hex(f);
    }

    /** نفس توقيع التطبيق المثبت؟ (أندرويد نفسه بيرفض غير كده، بس بنتحقق قبل ما نعرض المثبّت) */
    static boolean sameSigner(Context ctx, String apkPath) {
        try {
            PackageManager pm = ctx.getPackageManager();
            PackageInfo mine = pm.getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNATURES);
            PackageInfo other = pm.getPackageArchiveInfo(apkPath, PackageManager.GET_SIGNATURES);
            if (mine == null || other == null || mine.signatures == null || other.signatures == null) return false;
            if (mine.signatures.length != other.signatures.length) return false;
            for (Signature a : mine.signatures) {
                boolean found = false;
                for (Signature b : other.signatures) {
                    if (a.equals(b) || java.util.Arrays.equals(a.toByteArray(), b.toByteArray())) { found = true; break; }
                }
                if (!found) return false;
            }
            return true;
        } catch (Exception e) { return false; }
    }

    private boolean download(String url, File out, File part) {
        long have = part.exists() ? part.length() : 0;
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setUseCaches(false);
            c.setRequestProperty("Cache-Control", "no-cache");
            if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
            int code = c.getResponseCode();
            if (code != 200 && code != 206) return false;
            long total = -1;
            String cr = c.getHeaderField("Content-Range");
            if (cr != null) { int i = cr.lastIndexOf('/'); if (i > 0) try { total = Long.parseLong(cr.substring(i + 1).trim()); } catch (Exception ignore) { } }
            if (code == 200) have = 0; // السيرفر رجّع الملف كله: نبدأ من الأول
            InputStream in = new BufferedInputStream(c.getInputStream(), 64 * 1024);
            OutputStream os = new FileOutputStream(part, have > 0);
            byte[] buf = new byte[64 * 1024];
            long got = have;
            int n;
            while ((n = in.read(buf)) > 0) {
                os.write(buf, 0, n);
                got += n;
                if (total > 0) setState("running", (int) Math.min(99, got * 100 / total), null);
                else setState("running", -1, null);
            }
            os.flush();
            os.close();
            in.close();
            if (total > 0 && part.length() != total) return false;
            if (!part.renameTo(out)) return false;
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    @NonNull
    @Override
    public Result doWork() {
        String url = getInputData().getString(K_URL);
        String patchSha = getInputData().getString(K_SHA);
        String apkSha = getInputData().getString(K_APK_SHA);
        long wantCode = getInputData().getLong(K_CODE, 0L);
        if (url == null || url.length() == 0) { fallback("no-patch"); return Result.failure(); }

        File d = dir();
        File patch = new File(d, "update.apatch");
        File part = new File(d, "update.apatch.part");
        File out = new File(d, "update.apk");

        setState("running", 0, null);
        boolean ok = download(url, patch, part);
        if (!ok) {
            // شبكة: نسيب WorkManager يعيد المحاولة (backoff). بعد 4 محاولات نرجع للكامل.
            if (getRunAttemptCount() < 4) return Result.retry();
            fallback("net");
            return Result.failure();
        }

        try {
            if (patchSha != null && patchSha.length() == 64) {
                String got = sha256(patch);
                if (!got.equalsIgnoreCase(patchSha)) { fallback("patch-sha"); return Result.failure(); }
            }
            setState("running", 99, null);
            String oldApk = getApplicationContext().getApplicationInfo().sourceDir;
            PatchApplier.apply(new File(oldApk), patch, out); // بيرمي استثناء لو الهاش مش مطابق

            if (apkSha != null && apkSha.length() == 64) {
                String got = sha256(out);
                if (!got.equalsIgnoreCase(apkSha)) { fallback("apk-sha"); return Result.failure(); }
            }
            if (!sameSigner(getApplicationContext(), out.getAbsolutePath())) { fallback("signer"); return Result.failure(); }

            PackageManager pm = getApplicationContext().getPackageManager();
            PackageInfo pi = pm.getPackageArchiveInfo(out.getAbsolutePath(), 0);
            if (pi == null || !getApplicationContext().getPackageName().equals(pi.packageName)) { fallback("bad-apk"); return Result.failure(); }
            long code2 = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            if (wantCode > 0 && code2 != wantCode) { fallback("stale"); return Result.failure(); }

            prefs().edit()
                    .putString("dl_mode", "patch").putString("dl_state", "ready")
                    .putInt("dl_pct", 100).putLong("dl_tot", out.length())
                    .putLong("dl_code", wantCode).putLong("dl_min", wantCode)
                    .putString("dl_sha", apkSha == null ? "" : apkSha)
                    .putString("dl_how", "patch:" + patch.length()).apply();
            try { patch.delete(); } catch (Exception ignore) { }
            return Result.success();
        } catch (Exception e) {
            fallback("apply:" + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
            return Result.failure();
        }
    }
}
