package app.vercel.ahmed_pulse.twa;

import android.app.ActivityManager;
import android.app.AppOpsManager;
import android.app.usage.NetworkStats;
import android.app.usage.NetworkStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Process;
import android.os.StatFs;
import android.os.Environment;
import android.provider.Settings;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// فحص الجهاز: بطارية، رام، تخزين، شبكة، واستهلاك النت لكل تطبيق (آخر أيام).
// كله قراءة بس وبدون روت. استهلاك التطبيقات محتاج إذن "الوصول لبيانات الاستخدام" مرة واحدة من إعدادات أندرويد.
@CapacitorPlugin(name = "DeviceCheck")
public class DeviceCheckPlugin extends Plugin {

    private Context ctx() { return getContext(); }

    private boolean hasUsageAccess() {
        try {
            AppOpsManager ops = (AppOpsManager) ctx().getSystemService(Context.APP_OPS_SERVICE);
            int mode = Build.VERSION.SDK_INT >= 29
                    ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx().getPackageName())
                    : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx().getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) { return false; }
    }

    @PluginMethod
    public void info(PluginCall call) {
        JSObject out = new JSObject();
        try {
            // بطارية
            Intent b = ctx().registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            JSObject bat = new JSObject();
            if (b != null) {
                int level = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                bat.put("level", scale > 0 && level >= 0 ? Math.round(level * 100f / scale) : -1);
                bat.put("tempC", b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1) / 10.0);
                bat.put("health", b.getIntExtra(BatteryManager.EXTRA_HEALTH, 1));
                bat.put("plugged", b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0);
                bat.put("voltage", b.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1));
            }
            out.put("battery", bat);

            // رام
            ActivityManager am = (ActivityManager) ctx().getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            JSObject ram = new JSObject();
            ram.put("total", (double) mi.totalMem);
            ram.put("avail", (double) mi.availMem);
            out.put("ram", ram);

            // تخزين
            StatFs fs = new StatFs(Environment.getDataDirectory().getPath());
            JSObject sto = new JSObject();
            sto.put("total", (double) fs.getTotalBytes());
            sto.put("free", (double) fs.getAvailableBytes());
            out.put("storage", sto);

            // شبكة
            JSObject net = new JSObject();
            net.put("type", "none");
            net.put("signal", -1);
            try {
                ConnectivityManager cm = (ConnectivityManager) ctx().getSystemService(Context.CONNECTIVITY_SERVICE);
                Network n = cm.getActiveNetwork();
                NetworkCapabilities caps = n == null ? null : cm.getNetworkCapabilities(n);
                if (caps != null) {
                    if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                        net.put("type", "wifi");
                        try {
                            WifiManager wm = (WifiManager) ctx().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                            int rssi = wm.getConnectionInfo().getRssi();
                            net.put("signal", WifiManager.calculateSignalLevel(rssi, 5));
                        } catch (Exception ignored) { }
                    } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                        net.put("type", "mobile");
                    } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) {
                        net.put("type", "ethernet");
                    }
                }
            } catch (Exception ignored) { }
            out.put("network", net);

            JSObject dev = new JSObject();
            dev.put("model", Build.MANUFACTURER + " " + Build.MODEL);
            dev.put("android", Build.VERSION.RELEASE);
            out.put("device", dev);
            out.put("usageAccess", hasUsageAccess());
            call.resolve(out);
        } catch (Exception e) {
            call.reject("info failed");
        }
    }

    @PluginMethod
    public void usageAccess(PluginCall call) {
        JSObject o = new JSObject();
        o.put("granted", hasUsageAccess());
        call.resolve(o);
    }

    @PluginMethod
    public void openUsageAccess(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            i.setData(Uri.parse("package:" + ctx().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { ctx().startActivity(i); }
            catch (Exception e1) {
                Intent j = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
                j.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx().startActivity(j);
            }
            call.resolve();
        } catch (Exception e) { call.reject("open failed"); }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        String pkg = call.getString("pkg", "");
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            i.setData(Uri.parse("package:" + pkg));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject("open failed"); }
    }

    private static class Row {
        String pkg = ""; String label = "";
        long fg = 0, bg = 0, all = 0;
        long total() { return fg + bg + all; }
    }

    // تجميع الاستهلاك لكل تطبيق من NetworkStatsManager
    private Map<Integer, Row> collect(NetworkStatsManager nsm, int type, long from, long to) {
        Map<Integer, Row> map = new HashMap<>();
        NetworkStats stats = null;
        try {
            stats = nsm.querySummary(type, null, from, to);
            NetworkStats.Bucket bucket = new NetworkStats.Bucket();
            while (stats.hasNextBucket()) {
                stats.getNextBucket(bucket);
                int uid = bucket.getUid();
                if (uid == NetworkStats.Bucket.UID_REMOVED || uid == NetworkStats.Bucket.UID_TETHERING) continue;
                long bytes = bucket.getRxBytes() + bucket.getTxBytes();
                Row r = map.get(uid);
                if (r == null) { r = new Row(); map.put(uid, r); }
                int st = bucket.getState();
                if (st == NetworkStats.Bucket.STATE_FOREGROUND) r.fg += bytes;
                else if (st == NetworkStats.Bucket.STATE_DEFAULT) r.bg += bytes;
                else r.all += bytes;
            }
        } catch (Exception ignored) {
        } finally {
            try { if (stats != null) stats.close(); } catch (Exception ignored) { }
        }
        return map;
    }

    private String iconB64(Drawable d) {
        try {
            int s = 56;
            Bitmap bm = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(bm);
            d.setBounds(0, 0, s, s);
            d.draw(c);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            bm.compress(Bitmap.CompressFormat.PNG, 90, bo);
            return Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
        } catch (Throwable t) { return ""; }
    }

    private JSArray toRows(Map<Integer, Row> map, int max) {
        PackageManager pm = ctx().getPackageManager();
        // دمج الـ uid في تطبيقات (أكتر من uid ممكن يكون لنفس الحزمة نادرًا)
        Map<String, Row> byPkg = new HashMap<>();
        for (Map.Entry<Integer, Row> e : map.entrySet()) {
            Row r = e.getValue();
            if (r.total() <= 0) continue;
            int uid = e.getKey();
            String pkg = "";
            String label = "";
            try {
                String[] pk = pm.getPackagesForUid(uid);
                if (pk != null && pk.length > 0) {
                    pkg = pk[0];
                    ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                    label = String.valueOf(pm.getApplicationLabel(ai));
                }
            } catch (Exception ignored) { }
            if (pkg.isEmpty()) {
                if (uid == 1000) { pkg = "android"; label = "خدمات النظام"; }
                else { pkg = "uid" + uid; label = "خدمات أخرى"; }
            }
            Row m = byPkg.get(pkg);
            if (m == null) { m = new Row(); m.pkg = pkg; m.label = label; byPkg.put(pkg, m); }
            m.fg += r.fg; m.bg += r.bg; m.all += r.all;
        }
        List<Row> list = new ArrayList<>(byPkg.values());
        Collections.sort(list, new Comparator<Row>() {
            @Override public int compare(Row a, Row b) { return Long.compare(b.total(), a.total()); }
        });
        JSArray arr = new JSArray();
        int n = 0;
        for (Row r : list) {
            if (n >= max) break;
            JSObject o = new JSObject();
            o.put("pkg", r.pkg);
            o.put("label", r.label);
            o.put("total", (double) r.total());
            o.put("fg", (double) r.fg);
            o.put("bg", (double) r.bg);
            o.put("hasSplit", (r.fg + r.bg) > 0);
            if (n < 10) {
                try { o.put("icon", iconB64(ctx().getPackageManager().getApplicationIcon(r.pkg))); } catch (Exception ignored) { o.put("icon", ""); }
            }
            arr.put(o);
            n++;
        }
        return arr;
    }

    @PluginMethod
    public void usage(PluginCall call) {
        final int days = Math.max(1, Math.min(30, call.getInt("days", 7)));
        getBridge().execute(new Runnable() {
            @Override public void run() {
                JSObject out = new JSObject();
                if (!hasUsageAccess()) { out.put("granted", false); call.resolve(out); return; }
                try {
                    NetworkStatsManager nsm = (NetworkStatsManager) ctx().getSystemService(Context.NETWORK_STATS_SERVICE);
                    long to = System.currentTimeMillis();
                    long from = to - days * 86400000L;
                    Map<Integer, Row> mob = collect(nsm, ConnectivityManager.TYPE_MOBILE, from, to);
                    Map<Integer, Row> wifi = collect(nsm, ConnectivityManager.TYPE_WIFI, from, to);
                    long tm = 0, tw = 0;
                    for (Row r : mob.values()) tm += r.total();
                    for (Row r : wifi.values()) tw += r.total();
                    out.put("granted", true);
                    out.put("days", days);
                    out.put("mobile", toRows(mob, 12));
                    out.put("wifi", toRows(wifi, 12));
                    out.put("totalMobile", (double) tm);
                    out.put("totalWifi", (double) tw);
                    call.resolve(out);
                } catch (Exception e) {
                    call.reject("usage failed");
                }
            }
        });
    }
}
