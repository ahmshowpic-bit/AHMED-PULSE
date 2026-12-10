package app.vercel.ahmed_pulse.twa;

// الوجهة اللي جاية مع الإشعار اللي فتح التطبيق وهو مقفول.
// أندرويد بيسلّم بيانات الإشعار كـextras في الـlaunch intent، والبلجن بيقرا الـintents
// الجديدة بس — فبنحتفظ بالوجهة هنا لحد ما الجافاسكربت يسأل عليها بعد ما يحمّل.
public final class LaunchDest {
    private static volatile String pending = "";

    private LaunchDest() {}

    public static void set(String dest) {
        pending = dest == null ? "" : dest;
    }

    public static String take() {
        String d = pending;
        pending = "";
        return d;
    }
}
