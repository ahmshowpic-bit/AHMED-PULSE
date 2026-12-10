package app.vercel.ahmed_pulse.twa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Environment;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

// تنزيل التحديث بأربع أجزاء متوازية بـRange، كل جزء في ملف .part لوحده.
// الجزء اللي خلص مبيتنزّلش تاني، وإعادة المحاولة بتكمّل من اللي اتحمّل.
// الخدمة foreground عشان أندرويد يعدّي التنزيل في الخلفية (Data Saver بيوقف تنزيل الخلفية العادي).
public class UpdateDownloadService extends Service {

    public static final String EXTRA_URL = "url";
    public static final String EXTRA_SHA = "sha256";
    public static final String EXTRA_CODE = "minCode";
    public static final String EXTRA_PARTS = "parts";

    private static final int NOTIF_ID = 4711;
    private static final String CHANNEL = "updates";
    private static final int PARTS = 4;
    private static final int MAX_ROUNDS = 60;

    private volatile boolean stop = false;
    private Thread worker;

    private SharedPreferences sp() { return getSharedPreferences("updater", Context.MODE_PRIVATE); }

    private File dir() {
        File d = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (d == null) d = new File(getCacheDir(), "updates");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private File apkFile() { return new File(dir(), "update.apk"); }
    private File partFile(int i) { return new File(dir(), "update.apk.p" + i); }

    private void setState(String st, int pct, long got, long tot, String err) {
        sp().edit().putString("dl_state", st).putInt("dl_pct", pct)
                .putLong("dl_got", got).putLong("dl_tot", tot)
                .putString("dl_err", err == null ? "" : err).apply();
    }

    private void notify(String title, int pct, boolean done) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "تحديث التطبيق", NotificationManager.IMPORTANCE_LOW);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
            NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
                    .setSmallIcon(android.R.drawable.stat_sys_download)
                    .setContentTitle(title)
                    .setOngoing(!done)
                    .setOnlyAlertOnce(true)
                    .setPriority(NotificationCompat.PRIORITY_LOW);
            if (!done) b.setProgress(100, Math.max(0, Math.min(100, pct)), false);
            Notification n = b.build();
            if (done) nm.notify(NOTIF_ID, n);
            else if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(NOTIF_ID, n);
        } catch (Exception e) { /* الإشعار مش أساسي للتنزيل */ }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) { stopSelf(); return START_NOT_STICKY; }
        final String url = intent.getStringExtra(EXTRA_URL);
        final String sha = intent.getStringExtra(EXTRA_SHA);
        final long code = intent.getLongExtra(EXTRA_CODE, 0L);
        if (url == null || url.length() < 10) { setState("error", 0, 0, 0, "net"); stopSelf(); return START_NOT_STICKY; }
        long prev = sp().getLong("dl_code", -1);
        if (prev > 0 && prev != code) { // إصدار مختلف: الأجزاء القديمة مش هتنفع
            for (int i = 0; i < PARTS; i++) { try { partFile(i).delete(); } catch (Exception e) { } }
            try { File o = apkFile(); if (o.exists()) o.delete(); } catch (Exception e) { }
        }
        sp().edit().putString("dl_mode", "svc").putLong("dl_code", code).putString("dl_sha", sha == null ? "" : sha).apply();
        setState("running", 0, 0, 0, "");
        notify("جاري تنزيل التحديث", 0, false);
        if (worker == null || !worker.isAlive()) {
            worker = new Thread(() -> run(url, sha));
            worker.start();
        }
        return START_NOT_STICKY;
    }

    private static void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { } }

    private long probeTotal(String url) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(15000);
            c.setUseCaches(false);
            c.setRequestProperty("Range", "bytes=0-0");
            int rc = c.getResponseCode();
            String cr = c.getHeaderField("Content-Range");
            if (cr != null) {
                int slash = cr.lastIndexOf('/');
                if (slash > 0) {
                    try { return Long.parseLong(cr.substring(slash + 1).trim()); } catch (Exception e) { }
                }
            }
            long len = c.getContentLength();
            if (rc == 200 && len > 0) return len;
            return 0;
        } catch (Exception e) { return 0; }
        finally { if (c != null) c.disconnect(); }
    }

    private long haveOf(File f) { return f.exists() ? f.length() : 0; }

    // تنزيل جزء واحد من start لـ end. بيرجع true لو الجزء بقى كامل.
    private boolean fetchPart(String url, int idx, long start, long end, long[] live, long total) {
        File pf = partFile(idx);
        long need = end - start + 1;
        int tries = 0;
        while (!stop) {
            long have = haveOf(pf);
            if (have == need) return true;
            if (have > need) { pf.delete(); have = 0; }
            HttpURLConnection c = null;
            FileOutputStream fo = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(15000);
                c.setReadTimeout(20000);
                c.setUseCaches(false);
                c.setRequestProperty("Range", "bytes=" + (start + have) + "-" + end);
                int rc = c.getResponseCode();
                if (rc != 206 && rc != 200) { tries++; sleep(Math.min(20000, 1000L * tries)); continue; }
                InputStream in = new BufferedInputStream(c.getInputStream(), 65536);
                fo = new FileOutputStream(pf, true);
                byte[] buf = new byte[65536];
                int k;
                long got = have;
                while (!stop && (k = in.read(buf)) > 0) {
                    fo.write(buf, 0, k);
                    got += k;
                    live[idx] = got;
                    tick(live, total);
                }
                fo.flush();
                try { fo.close(); } catch (Exception e) { }
                fo = null;
                try { in.close(); } catch (Exception e) { }
                if (haveOf(pf) == need) { live[idx] = need; return true; }
                tries++;
            } catch (Exception e) {
                tries++;
                sleep(Math.min(20000, 1000L * tries));
            } finally {
                if (fo != null) { try { fo.close(); } catch (Exception e) { } }
                if (c != null) c.disconnect();
            }
        }
        return false;
    }

    private long lastTick = 0;

    private void tick(long[] live, long total) {
        long now = System.currentTimeMillis();
        if (now - lastTick < 700) return;
        lastTick = now;
        long sum = 0;
        for (long v : live) sum += v;
        int pct = total > 0 ? (int) (sum * 100 / total) : -1;
        setState("running", pct, sum, total, "");
        notify("جاري تنزيل التحديث", pct < 0 ? 0 : pct, false);
    }

    private String sha256Of(File f) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            InputStream in = new FileInputStream(f);
            byte[] b = new byte[65536];
            int k;
            while ((k = in.read(b)) > 0) md.update(b, 0, k);
            in.close();
            StringBuilder sb = new StringBuilder();
            for (byte x : md.digest()) sb.append(String.format("%02x", x));
            return sb.toString();
        } catch (Exception e) { return ""; }
    }

    private void run(String url, String sha) {
        try {
            long total = probeTotal(url);
            if (total <= 0) { setState("error", 0, 0, 0, "net"); return; }
            long chunk = (total + PARTS - 1) / PARTS;
            long[] live = new long[PARTS];
            for (int i = 0; i < PARTS; i++) {
                long s = i * chunk;
                long e = Math.min(total - 1, s + chunk - 1);
                live[i] = s >= total ? 0 : haveOf(partFile(i));
            }
            int round = 0;
            for (;;) {
                boolean all = true;
                for (int i = 0; i < PARTS; i++) {
                    long s = i * chunk;
                    if (s >= total) continue;
                    long e = Math.min(total - 1, s + chunk - 1);
                    if (haveOf(partFile(i)) == (e - s + 1)) continue;
                    all = false;
                    fetchPart(url, i, s, e, live, total);
                }
                boolean complete = true;
                for (int i = 0; i < PARTS; i++) {
                    long s = i * chunk;
                    if (s >= total) continue;
                    long e = Math.min(total - 1, s + chunk - 1);
                    if (haveOf(partFile(i)) != (e - s + 1)) { complete = false; break; }
                }
                if (complete) break;
                if (all) { setState("error", 0, 0, 0, "net"); return; }
                round++;
                if (stop || round > MAX_ROUNDS) { setState("error", 0, 0, 0, "net"); return; }
                setState("paused", (int) (sumOf(total, chunk) * 100 / total), sumOf(total, chunk), total, "retry");
                sleep(Math.min(30000, 1500L * round));
            }
            // الجمع بالترتيب
            File out = apkFile();
            if (out.exists()) out.delete();
            FileOutputStream fo = new FileOutputStream(out);
            byte[] buf = new byte[65536];
            for (int i = 0; i < PARTS; i++) {
                long s = i * chunk;
                if (s >= total) continue;
                File pf = partFile(i);
                FileInputStream in = new FileInputStream(pf);
                int k;
                while ((k = in.read(buf)) > 0) fo.write(buf, 0, k);
                in.close();
            }
            fo.flush();
            fo.close();
            if (out.length() != total) { setState("error", 0, 0, 0, "incomplete"); return; }
            if (sha != null && sha.length() == 64) {
                String got = sha256Of(out);
                if (!got.equalsIgnoreCase(sha)) { setState("error", 0, 0, 0, "sha-mismatch"); return; }
            }
            for (int i = 0; i < PARTS; i++) { try { partFile(i).delete(); } catch (Exception e) { } }
            setState("ready", 100, total, total, "");
            notify("التحديث جاهز للتثبيت", 100, true);
        } catch (Exception e) {
            setState("error", 0, 0, 0, "net");
        } finally {
            try { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_DETACH); else stopForeground(false); } catch (Exception e) { }
            stopSelf();
        }
    }

    private long sumOf(long total, long chunk) {
        long sum = 0;
        for (int i = 0; i < PARTS; i++) {
            long s = i * chunk;
            if (s >= total) continue;
            long e = Math.min(total - 1, s + chunk - 1);
            long h = haveOf(partFile(i));
            sum += Math.min(h, e - s + 1);
        }
        return sum;
    }

    @Override
    public void onDestroy() {
        stop = true;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
