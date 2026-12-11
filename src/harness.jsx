import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import Home from './components/Home';
const offers = [{
  id: 'o1',
  type: 'image',
  hero: true,
  image: 'https://res.cloudinary.com/daj9zojx4/image/upload/v1796857956/yx2tvzrivldewmn33kln.jpg',
  caption: ''
}, {
  id: 'o2',
  type: 'image',
  hero: true,
  image: 'https://res.cloudinary.com/daj9zojx4/image/upload/v1796858069/cumbeab3i67j2x3ivcme.jpg',
  caption: ''
}];
const settings = {
  storeName: 'المتخصص ستور',
  welcome: 'كل اللي محتاجه في مكان واحد، بأسعار واضحة وخدمة تثق فيها.',
  heroBadge: '',
  heroTitle: '',
  heroText: ''
};
const noop = () => {};
const which = new URLSearchParams(location.search).get('ad') || 'video';
const VIDEO_AD = {
  id: 'vid1',
  name: 'إعلان فيديو',
  asset: 'video',
  status: 'live',
  aspect: '16:9',
  fit: 'cover',
  bannerH: 240,
  bg: {
    type: 'solid',
    color: '#0B0F14'
  },
  overlay: {
    enabled: false,
    title: '',
    subtitle: '',
    badge: '',
    bubble: '',
    color: '#FFFFFF',
    align: 'right',
    x: 96,
    y: 38
  },
  placement: {
    surface: 'home-hero',
    order: 1
  },
  video: {
    src: 'https://res.cloudinary.com/daj9zojx4/video/upload/wzrwankmz95mmuzmehnk.mp4',
    playSrc: '',
    poster: 'https://res.cloudinary.com/daj9zojx4/video/upload/so_1,w_800/wzrwankmz95mmuzmehnk.jpg',
    w: 720,
    h: 720,
    durationMs: 6000,
    loop: true,
    muted: true,
    transparent: false
  }
};
const LOTTIE_AD = {
  id: 'his1',
  name: 'صحوة من السرير',
  asset: 'lottie',
  aspect: '16:9',
  lottie: {
    data: {
      v: '5.7.4',
      layers: [{}]
    }
  },
  video: {
    src: ''
  }
};
let ad = null;
if (which === 'video') ad = VIDEO_AD;
if (which === 'lottie') ad = LOTTIE_AD;
createRoot(document.getElementById('root')).render(<div className="app shell"><main className="scroll" id="scroller">
    <Home settings={settings} products={[]} offers={offers} name="أحمد" visitorId="v1" goTab={noop} openDest={noop} onOrder={noop} onOpen={noop} animCard={ad} animCardPrev={null} animFading={false} animCycle={noop} offersPending={false} offersPlaceholder={false} unread={0} onBell={noop} booting={false} />
  </main></div>);
