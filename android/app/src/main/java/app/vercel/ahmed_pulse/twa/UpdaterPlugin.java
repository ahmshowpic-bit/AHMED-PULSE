package app.vercel.ahmed_pulse.twa;

import android.app.DownloadManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.os.Environment;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

// تحديث التطبيق من GitHub: فحص ملف الإصدار، تنزيل الـ APK، وفتح شاشة التثبيت بتاعة أندرويد.
// مفيش سيرفر: الملفين على GitHub. أندرويد نفسه بيرفض أي APK مش موقّع بنفس المفتاح.
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    private long installedCode() {
        try {
            PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
        } catch (Exception e) { return 0; }
    }

    private String installedName() {
        try {
            return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName;
        } catch (Exception e) { return ""; }
    }

    private boolean canInstall() {
        if (Build.VERSION.SDK_INT < 26) return true;
        return getContext().getPackageManager().canRequestPackageInstalls();
    }

    private SharedPreferences prefs() { return getContext().getSharedPreferences("updater", Context.MODE_PRIVATE); }

    private File apkFile() {
        File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, "update.apk");
    }

    private DownloadManager dm() { return (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE); }

    private void clearDownload() {
        try {
            long id = prefs().getLong("dl_id", -1);
            if (id >= 0) dm().remove(id);
        } catch (Exception e) { /* تجاهل */ }
        prefs().edit().remove("dl_id").remove("dl_code").remove("dl_min").remove("dl_sha").apply();
        try { File f = apkFile(); if (f.exists()) f.delete(); } catch (Exception e) { /* تجاهل */ }
    }

    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        r.put("versionCode", installedCode());
        r.put("versionName", installedName());
        r.put("canInstall", canInstall());
        // تنظيف أي APK قديم متنزل قبل كده
        try { long dc = prefs().getLong("dl_code", 0); if (dc > 0 && installedCode() >= dc) clearDownload(); } catch (Exception e) { /* تجاهل */ }
        call.resolve(r);
    }

    @PluginMethod
    public void cleanup(PluginCall call) {
        clearDownload();
        call.resolve();
    }

    @PluginMethod
    public void check(final PluginCall call) {
        final String url = call.getString("url", "");
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(8000);
                c.setUseCaches(false);
                c.setRequestProperty("Cache-Control", "no-cache");
                int code = c.getResponseCode();
                if (code != 200) { JSObject r = new JSObject(); r.put("ok", false); r.put("status", code); call.resolve(r); return; }
                InputStream in = new BufferedInputStream(c.getInputStream());
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[4096]; int n; int total = 0;
                while ((n = in.read(buf)) > 0) { bo.write(buf, 0, n); total += n; if (total > 20000) break; }
                JSObject r = new JSObject();
                r.put("ok", true);
                r.put("body", bo.toString("UTF-8"));
                call.resolve(r);
            } catch (Exception e) {
                JSObject r = new JSObject(); r.put("ok", false); r.put("error", String.valueOf(e.getMessage())); call.resolve(r);
            } finally { if (c != null) c.disconnect(); }
        }).start();
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject("settings: " + e.getMessage()); }
    }

    // التنزيل بيتم بمدير تنزيل أندرويد نفسه: بيكمل في الخلفية وبيكمل من مكانه لو النت قطع.
    @PluginMethod
    public void download(final PluginCall call) {
        final String url = call.getString("url", "");
        final long minCode = call.getLong("minVersionCode", 0L);
        final String wantSha = call.getString("sha256", "");
        try {
            clearDownload();
            File out = apkFile();
            DownloadManager.Request rq = new DownloadManager.Request(Uri.parse(url));
            rq.setTitle("المتخصص");
            rq.setDescription("جاري تنزيل التحديث");
            rq.setMimeType("application/vnd.android.package-archive");
            rq.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            rq.setAllowedOverMetered(true);
            rq.setAllowedOverRoaming(true);
            // مش Wi-Fi بس: واي فاي أو موبايل، ومن غير ما يستنى الجهاز يبقى فاضي
            rq.setAllowedNetworkTypes(DownloadManager.Request.NETWORK_WIFI | DownloadManager.Request.NETWORK_MOBILE);
            rq.setRequiresDeviceIdle(false);
            rq.setDestinationUri(Uri.fromFile(out));
            long id = dm().enqueue(rq);
            prefs().edit().putLong("dl_id", id).putLong("dl_code", minCode).putLong("dl_min", minCode).putString("dl_sha", wantSha == null ? "" : wantSha).apply();
            JSObject r = new JSObject(); r.put("started", true); r.put("code", minCode);
            call.resolve(r);
        } catch (Exception e) { call.reject("net: " + e.getMessage()); }
    }

    // حالة التنزيل: none | running | paused | ready | error
    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        SharedPreferences sp = prefs();
        long id = sp.getLong("dl_id", -1);
        r.put("code", sp.getLong("dl_code", 0));
        if (id < 0) { r.put("state", "none"); call.resolve(r); return; }
        Cursor c = null;
        try {
            c = dm().query(new DownloadManager.Query().setFilterById(id));
            if (c == null || !c.moveToFirst()) { clearDownload(); r.put("state", "none"); call.resolve(r); return; }
            int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            long got = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long tot = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            r.put("pct", tot > 0 ? (int) (got * 100 / tot) : -1);
            if (st == DownloadManager.STATUS_SUCCESSFUL) {
                String err = verify(sp.getLong("dl_min", 0), sp.getString("dl_sha", ""), tot);
                if (err == null) { r.put("state", "ready"); }
                else { clearDownload(); r.put("state", "error"); r.put("error", err); }
            } else if (st == DownloadManager.STATUS_FAILED) {
                clearDownload(); r.put("state", "error"); r.put("error", "net");
            } else if (st == DownloadManager.STATUS_PAUSED) {
                int reason = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                r.put("state", "paused");
                r.put("reason", reason == DownloadManager.PAUSED_WAITING_FOR_NETWORK ? "waiting-network"
                        : reason == DownloadManager.PAUSED_QUEUED_FOR_WIFI ? "queued-wifi"
                        : reason == DownloadManager.PAUSED_WAITING_TO_RETRY ? "retry" : "unknown");
            } else {
                r.put("state", "running");
            }
            call.resolve(r);
        } catch (Exception e) {
            r.put("state", "error"); r.put("error", "net"); call.resolve(r);
        } finally { if (c != null) c.close(); }
    }

    // تحقق إن الملف فعلًا APK بتاع التطبيق ده وبإصدار أحدث. بيرجع null لو سليم أو كود الخطأ.
    private String verify(long minCode, String wantSha, long expectedLen) {
        try {
            File out = apkFile();
            if (!out.exists()) return "net";
            if (expectedLen > 0 && out.length() != expectedLen) return "incomplete";
            if (wantSha != null && wantSha.length() == 64) {
                java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
                InputStream fin = new java.io.FileInputStream(out);
                byte[] b2 = new byte[16384]; int k;
                while ((k = fin.read(b2)) > 0) md.update(b2, 0, k);
                fin.close();
                StringBuilder hx = new StringBuilder();
                for (byte x : md.digest()) hx.append(String.format("%02x", x));
                if (!hx.toString().equalsIgnoreCase(wantSha)) return "sha-mismatch";
            }
            PackageManager pm = getContext().getPackageManager();
            PackageInfo pi = pm.getPackageArchiveInfo(out.getAbsolutePath(), 0);
            if (pi == null) return "bad-apk";
            long code2 = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            if (!getContext().getPackageName().equals(pi.packageName)) return "wrong-package";
            if (code2 < minCode || code2 <= installedCode()) return "stale:" + code2;
            return null;
        } catch (Exception e) { return "bad-apk"; }
    }

    // فتح رابط بره التطبيق (متصفح) — للتحميل اليدوي لو مدير التنزيل وقف
    @PluginMethod
    public void openUrl(PluginCall call) {
        final String url = call.getString("url", "");
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject("url: " + e.getMessage()); }
    }

    @PluginMethod
    public void install(PluginCall call) {
        try {
            File f = apkFile();
            if (!f.exists()) { call.reject("nofile"); return; }
            Context ctx = getContext();
            Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject("install: " + e.getMessage()); }
    }
}
