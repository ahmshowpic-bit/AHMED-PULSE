package app.vercel.ahmed_pulse.twa;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.InputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.security.MessageDigest;
import java.util.zip.DataFormatException;
import java.util.zip.Inflater;

/**
 * تطبيق باتش APD1 على APK مثبّت.
 *
 * الباتش بيوصف الناتج كسلسلة «انقل مدى من الملف القديم» و«حط بايتات جديدة»،
 * فالناتج لازم يطلع نفس ملف الـAPK الجديد بايت ببايت. بعد الكتابة بنتحقق من:
 *   1) الطول   2) sha256 اللي متخزن في آخر الباتش.
 * لو أي حاجة مش مطابقة الملف الناتج بيتمسح وبيرجع خطأ — والمستدعي بيرجع للـAPK الكامل.
 *
 * كلاس جافا خالص (مفيش أي API بتاع أندرويد) عشان يختبر على الكمبيوتر بنفس الكود.
 */
public final class PatchApplier {

    private static final byte[] MAGIC = {'A', 'P', 'D', '1'};
    private static final int FORMAT = 1;

    private PatchApplier() {}

    public static String sha256Hex(File f) throws IOException {
        MessageDigest md;
        try {
            md = MessageDigest.getInstance("SHA-256");
        } catch (Exception e) {
            throw new IOException("sha256: " + e.getMessage());
        }
        try (InputStream in = new BufferedInputStream(new FileInputStream(f))) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        }
        return hex(md.digest());
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder(b.length * 2);
        for (byte x : b) sb.append(Character.forDigit((x >> 4) & 0xF, 16)).append(Character.forDigit(x & 0xF, 16));
        return sb.toString();
    }

    private static long readLongLE(DataInputStream in) throws IOException {
        long b0 = in.readUnsignedByte();
        long b1 = in.readUnsignedByte();
        long b2 = in.readUnsignedByte();
        long b3 = in.readUnsignedByte();
        long b4 = in.readUnsignedByte();
        long b5 = in.readUnsignedByte();
        long b6 = in.readUnsignedByte();
        long b7 = in.readUnsignedByte();
        return b0 | (b1 << 8) | (b2 << 16) | (b3 << 24) | (b4 << 32) | (b5 << 40) | (b6 << 48) | (b7 << 56);
    }

    private static int readIntLE(DataInputStream in) throws IOException {
        int b0 = in.readUnsignedByte();
        int b1 = in.readUnsignedByte();
        int b2 = in.readUnsignedByte();
        int b3 = in.readUnsignedByte();
        return b0 | (b1 << 8) | (b2 << 16) | (b3 << 24);
    }

    private static void readFully(InputStream in, byte[] buf, int off, int len) throws IOException {
        int done = 0;
        while (done < len) {
            int n = in.read(buf, off + done, len - done);
            if (n < 0) throw new EOFException("short read");
            done += n;
        }
    }

    /**
     * @return sha256 للناتج (مطابق للمتوقع)
     * @throws IOException لو الباتش مش صالح أو الناتج مش مطابق
     */
    public static String apply(File oldApk, File patch, File out) throws IOException {
        if (out.exists() && !out.delete()) throw new IOException("cannot replace " + out);
        long oldLen = oldApk.length();
        try (RandomAccessFile raf = new RandomAccessFile(oldApk, "r");
             DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(patch), 128 * 1024));
             OutputStream os = new FileOutputStream(out)) {

            byte[] magic = new byte[4];
            readFully(in, magic, 0, 4);
            for (int i = 0; i < 4; i++) if (magic[i] != MAGIC[i]) throw new IOException("not an APD1 patch");
            int format = readIntLE(in);
            if (format != FORMAT) throw new IOException("patch format " + format);
            readIntLE(in); // محجوز
            long patchOldSize = readLongLE(in);
            long newSize = readLongLE(in);
            int opCount = readIntLE(in);
            if (patchOldSize != oldLen) throw new IOException("old apk size " + oldLen + " != " + patchOldSize);

            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] copyBuf = new byte[128 * 1024];
            byte[] litBuf = new byte[64 * 1024];
            byte[] packed = new byte[64 * 1024];
            long written = 0;

            for (int i = 0; i < opCount; i++) {
                int type = in.readUnsignedByte();
                if (type == 0) {
                    long off = readLongLE(in);
                    long len = readLongLE(in);
                    if (off < 0 || len < 0 || off + len > oldLen) throw new IOException("bad copy range");
                    raf.seek(off);
                    long left = len;
                    while (left > 0) {
                        int want = (int) Math.min(copyBuf.length, left);
                        int got = raf.read(copyBuf, 0, want);
                        if (got <= 0) throw new EOFException("old apk short");
                        os.write(copyBuf, 0, got);
                        md.update(copyBuf, 0, got);
                        left -= got;
                        written += got;
                    }
                } else if (type == 1) {
                    long len = readLongLE(in);
                    long packedLen = readLongLE(in);
                    if (len < 0 || packedLen < 0) throw new IOException("bad literal");
                    Inflater inf = new Inflater(true);
                    long remainingOut = len;
                    long remainingIn = packedLen;
                    try {
                        while (remainingOut > 0) {
                            if (inf.needsInput()) {
                                if (remainingIn <= 0) throw new IOException("literal truncated");
                                int want = (int) Math.min(packed.length, remainingIn);
                                readFully(in, packed, 0, want);
                                remainingIn -= want;
                                inf.setInput(packed, 0, want);
                            }
                            int n = inf.inflate(litBuf);
                            if (n == 0) {
                                if (inf.finished() || inf.needsDictionary()) throw new IOException("literal corrupt");
                                continue;
                            }
                            if (n > remainingOut) throw new IOException("literal overflow");
                            os.write(litBuf, 0, n);
                            md.update(litBuf, 0, n);
                            remainingOut -= n;
                            written += n;
                        }
                        while (remainingIn > 0) {
                            int want = (int) Math.min(packed.length, remainingIn);
                            readFully(in, packed, 0, want);
                            remainingIn -= want;
                        }
                    } catch (DataFormatException e) {
                        throw new IOException("literal inflate: " + e.getMessage());
                    } finally {
                        inf.end();
                    }
                } else {
                    throw new IOException("bad op " + type);
                }
            }

            byte[] want = new byte[32];
            readFully(in, want, 0, 32);
            os.flush();
            if (written != newSize) {
                throw new IOException("size " + written + " != " + newSize);
            }
            String got = hex(md.digest());
            if (!got.equals(hex(want))) throw new IOException("sha256 mismatch");
            return got;
        } catch (IOException e) {
            try { out.delete(); } catch (Exception ignore) { }
            throw e;
        } catch (Exception e) {
            try { out.delete(); } catch (Exception ignore) { }
            throw new IOException(e.getMessage() == null ? e.toString() : e.getMessage());
        }
    }
}
