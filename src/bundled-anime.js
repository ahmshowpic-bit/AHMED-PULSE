// أنمي مدمج جوه التطبيق (مش من الشبكة): بيظهر من أول فتحة حتى لو مفيش إنترنت.
// الملف مرسوم للمتخصص نفسه (ملك المتجر) — مفيش ترخيص خارجي عليه.
import data from './assets/anime-default.json';
import { lottieMeta } from './anim-renderer';

const meta = lottieMeta(data);
const bytes = (() => { try { return new TextEncoder().encode(JSON.stringify(data)).length; } catch (e) { return 16384; } })();

const base = {
  status: 'live',
  aspect: '3:2',
  fit: 'contain',
  bannerH: 240,
  bg: { type: 'solid', color: '#0B0F14', from: '#241A12', to: '#0F1419', angle: 160 },
  lottie: { src: '', bytes, w: meta.w, h: meta.h, fps: meta.fps, durationMs: meta.durationMs, loop: true, speed: 1, transparent: true, assetsEmbedded: true, data },
  sequence: [],
  lottieBox: { x: 6, y: 8, w: 44, h: 86, anchor: 'center' },
  overlay: { enabled: true, title: 'المتخصص', subtitle: 'كل جديد في مكان واحد', badge: '', bubble: '', color: '#FFFFFF', align: 'right', x: 96, y: 38 },
  placement: { surface: 'home-hero', order: 1 },
  source: { author: 'المتخصص', license: 'ملك المتجر', url: '' },
};

// فيديو مدمج في التطبيق (mp4 حقيقي جوه الأصول) — بيشتغل من غير نت، وبيبان في المسا
const VIDEO = {
  ...base,
  id: 'bundled-video-evening',
  name: 'فيديو المتخصص (مسا)',
  role: 'idle',
  asset: 'video',
  timeSlot: 'evening',
  lottie: { src: '', bytes: 0, w: 0, h: 0, fps: 30, durationMs: 0, loop: true, speed: 1, transparent: true, assetsEmbedded: true, data: null },
  video: { src: 'anime/default.mp4', fallbackSrc: '', bytes: 35460, w: 480, h: 480, durationMs: 3000, loop: true, muted: true, transparent: false },
  lottieBox: { x: 6, y: 6, w: 44, h: 88, anchor: 'center' },
  overlay: { ...base.overlay, title: 'المتخصص', subtitle: 'كل جديد في مكان واحد' },
  placement: { surface: 'home-hero', order: 3 },
  source: { author: 'المتخصص', license: 'ملك المتجر', url: '' },
};

export const BUNDLED_ANIMES = [
  { ...base, id: 'bundled-greeting', name: 'ترحيب المتخصص', role: 'greeting', placement: { surface: 'home-hero', order: 1 }, lottie: { ...base.lottie, loop: false }, overlay: { ...base.overlay, bubble: 'أهلًا بيك' } },
  { ...base, id: 'bundled-idle', name: 'شخصية المتخصص', role: 'idle', placement: { surface: 'home-hero', order: 2 } },
  VIDEO,
];
