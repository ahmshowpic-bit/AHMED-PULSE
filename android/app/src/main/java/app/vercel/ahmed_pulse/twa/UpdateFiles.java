package app.vercel.ahmed_pulse.twa;

import java.io.File;

public final class UpdateFiles {

    public static final int PARTS = 4;

    private UpdateFiles() { }

    public static void clearDownloads(File d) {
        if (d == null) return;
        for (int i = 0; i < PARTS; i++) {
            try { new File(d, "update.apk.p" + i).delete(); } catch (Exception e) { }
        }
        try { new File(d, "update.apk").delete(); } catch (Exception e) { }
        try { new File(d, "update.apatch").delete(); } catch (Exception e) { }
        try { new File(d, "update.apatch.part").delete(); } catch (Exception e) { }
    }
}
