package app.vercel.ahmed_pulse.twa;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.content.Intent;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // قناة الإشعارات بتتعمل هنا (مش من الجافاسكربت) عشان تبقى موجودة بأهمية عالية
    // من أول فتحة للتطبيق: الإشعار بيظهر على شاشة القفل ويطلع في النص (heads-up)
    // حتى لو العميل لسه مضغطش على الجرس وعمل تسجيل.
    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(
                "offers_v3",
                "العروض",
                NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("عروض وإشعارات المتخصص");
        ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        ch.enableVibration(true);
        ch.enableLights(true);
        ch.setShowBadge(true);
        int soundId = getResources().getIdentifier("store_ding", "raw", getPackageName());
        if (soundId != 0) {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            ch.setSound(Uri.parse("android.resource://" + getPackageName() + "/" + soundId), attrs);
        }
        nm.createNotificationChannel(ch);
    }

    // التطبيق كان مقفول والعميل دوس على إشعار: الوجهة بتتحفظ هنا والجافاسكربت بياخدها بعد التحميل
    private void captureLaunchDest() {
        try {
            Intent it = getIntent();
            if (it == null) return;
            Bundle b = it.getExtras();
            if (b == null) return;
            // extras الإشعار بتيجي من FCM؛ أي فتحة عادية ملهاش الوجهة دي
            String dest = b.getString("dest");
            if (dest == null || dest.isEmpty()) return;
            if (!b.containsKey("google.message_id")) return;
            LaunchDest.set(dest);
        } catch (Exception e) {
            // أي فشل هنا مش هيوقف فتح التطبيق
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        captureLaunchDest();
        registerPlugin(UpdaterPlugin.class);
        registerPlugin(DeviceCheckPlugin.class);
        super.onCreate(savedInstanceState);
        try {
            ensureNotificationChannel();
        } catch (Exception e) {
            // أي فشل هنا مش هيوقف فتح التطبيق
        }
    }
}
