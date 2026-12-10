// إعلان افتراضي مدمج في التطبيق نفسه (جوه أصول الـAPK): بيشتغل من الجهاز من غير نت
// ومن غير أي تحميل أول مرة، وبيحل محله أول إعلان حقيقي لما يكتمل تنزيله.
// الإعلان فيديو بس — Lottie اتشال خلاص.
import adDefaultVideo from './assets/ad-default.mp4';

export const BUNDLED_AD = {
  id: 'bundled-ad',
  name: 'إعلان افتراضي',
  asset: 'video',
  status: 'live',
  bannerH: 220,
  aspect: '16:9',
  fit: 'cover',
  bg: { type: 'solid', color: '#0B0F14' },
  overlay: { enabled: false, title: '', subtitle: '', badge: '', bubble: '', color: '#FFFFFF', align: 'right', x: 96, y: 38 },
  placement: { surface: 'home-hero', order: 1 },
  source: { author: '', license: 'ملك المتجر', url: '' },
  video: {
    src: adDefaultVideo,
    fallbackSrc: '',
    publicId: '',
    fallbackPublicId: '',
    bytes: 35460,
    w: 480,
    h: 480,
    durationMs: 3000,
    loop: true,
    muted: true,
    transparent: false,
  },
};
