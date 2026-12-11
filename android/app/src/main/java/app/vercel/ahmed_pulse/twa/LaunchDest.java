package app.vercel.ahmed_pulse.twa;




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
