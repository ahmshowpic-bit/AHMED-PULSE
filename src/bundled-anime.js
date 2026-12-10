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

export const BUNDLED_ANIMES = [
  { ...base, id: 'bundled-greeting', name: 'ترحيب المتخصص', role: 'greeting', placement: { surface: 'home-hero', order: 1 }, lottie: { ...base.lottie, loop: false }, overlay: { ...base.overlay, bubble: 'أهلًا بيك' } },
  { ...base, id: 'bundled-idle', name: 'شخصية المتخصص', role: 'idle', placement: { surface: 'home-hero', order: 2 } },
];
