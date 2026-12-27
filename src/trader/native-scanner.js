// مسح باركود السيريال أصلًا داخل تطبيق أندرويد (Capacitor + ML Kit).
// في المتصفح بيرجع null فتشتغل واجهة المسح الويب الحالية كبديل.
import { Capacitor } from '@capacitor/core';
import { extractSerial } from './barcode-core.js';

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

// بيرجع { value, kind } عند النجاح، و{ cancelled: true } لو المستخدم قفل،
// و{ error: '...' } برسالة عربية عند الفشل. null لو مش تطبيق أصلي.
export async function scanSerialNative() {
  if (!isNativeApp()) return null;
  let BarcodeScanner;
  let BarcodeFormat;
  try {
    ({ BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning'));
  } catch {
    return { error: 'مكوّن المسح الأصلي مش متاح. اكتب السيريال أو الصقه يدويًا.' };
  }
  try {
    // واجهة Google Barcode Scanner الجاهزة (ML Kit): من غير إذن كاميرا
    // للتطبيق نفسه، بس محتاجة موديول جوجل على الجهاز.
    const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
    if (!available) {
      await BarcodeScanner.installGoogleBarcodeScannerModule();
      return { error: 'بنجهّز مكوّن المسح على الجهاز لأول مرة — جرّب تاني بعد ثواني، أو اكتب السيريال يدويًا.' };
    }
    const { barcodes } = await BarcodeScanner.scan({
      formats: [
        BarcodeFormat.Code128, BarcodeFormat.Code39, BarcodeFormat.Code93,
        BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA,
        BarcodeFormat.UpcE, BarcodeFormat.Itf, BarcodeFormat.QrCode,
        BarcodeFormat.DataMatrix, BarcodeFormat.Codabar,
      ],
    });
    if (!barcodes || !barcodes.length) return { cancelled: true };
    const raw = barcodes[0].rawValue || barcodes[0].displayValue || '';
    const found = extractSerial(raw);
    if (!found) {
      return { error: 'اتقرأ كود بس مش سيريال واضح — قرّب من باركود السيريال على العلبة وجرّب تاني.' };
    }
    try { navigator.vibrate && navigator.vibrate(120); } catch { /* لا اهتزاز */ }
    return found;
  } catch (e) {
    const msg = String((e && e.message) || e || '');
    if (/cancel/i.test(msg)) return { cancelled: true };
    return { error: 'المسح ما اشتغلش على الجهاز ده. اكتب السيريال أو الصقه يدويًا.' };
  }
}
