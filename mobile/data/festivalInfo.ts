// Practical festival info for the News tab, paraphrased from the official sites (fetched 12 Dec 2026).
// Beach, Please! 2027 (7–11 July 2027, NIBIRU Costinești). Facts change before the festival: re-check the
// source pages before each release. Fields the sites do not publish are left out, never guessed.
import type { ImageSourcePropType } from 'react-native';

export const INFO_SOURCES = {
  faq: 'https://beach-please.ro/faq',
  buses: 'https://beach-please.ro/buses',
  camping: 'https://beach-please.ro/camping',
  campingBooking: 'https://camping.beach-please.ro/',
  nibiruFaq: 'https://nibiru.net/faq',
  nibiruTransport: 'https://nibiru.net/cum-ajungi',
};
export const INFO_EDITION = 'Beach, Please! 2027 · 7–11 July · NIBIRU, Costinești';

export const FAQ: { q: string; a: string }[] = [
  { q: 'When and where is the festival?', a: 'Wednesday 7 to Sunday 11 July 2027, five days and nights at NIBIRU in Costinești on the Black Sea. About 3 hours from Bucharest and 45 minutes from Constanța airport.' },
  { q: 'Is there an age limit?', a: '14+. At 14 you enter with a parent or guardian who also has a ticket. At 15–17 you can come alone with the original signed parental consent form. From 18 you only need ID and your ticket.' },
  { q: 'What do I need at the entrance?', a: 'Your ticket and an original ID card, passport or driving licence. The name on the ID must match the name on the ticket.' },
  { q: 'Are tickets personal?', a: 'Yes. Add your full name in your account within 7 days of buying, free; after that, naming the ticket costs €15. Tickets and wristbands cannot be transferred.' },
  { q: 'Can I pay in installments?', a: 'Yes, every pass can be split into up to 8 interest-free monthly payments from your Beach, Please! account.' },
  { q: 'How do I pay inside?', a: 'The festival is cashless: top up your wristband online or on site. Unused balance can be refunded.' },
  { q: 'Where can I buy tickets safely?', a: 'Only on the official ticket site. No nameless invitations were issued for 2027, so anyone selling one is a scam.' },
  { q: 'Where can I stay?', a: 'In the official camping 200 m from the gates, or in hotels along the coast: the official buses link the resorts from Constanța to Olimp.' },
  { q: 'Coming from abroad?', a: 'Fly into Bucharest Otopeni (OTP) and take the festival shuttle, or fly to Constanța (CND), about 45 minutes away by taxi.' },
  { q: 'How do I spot the festival buses?', a: 'They carry the Beach, Please! logo in the windscreen and stop only at the official stops. Expect delays at peak times.' },
];

export const BUS = {
  intro: 'More than 100 shuttle buses and minibuses run during the festival. All arrive at, and leave from, the Beach, Please! bus station at the festival.',
  lines: [
    { name: 'Constanța railway station → festival', times: 'Every hour, 12:00–21:00' },
    { name: 'Mangalia railway station → festival', times: 'Every hour, 14:00–20:00' },
    { name: 'Festival → coast (return)', times: '00:00–06:00 · hourly until 03:00, then as often as needed' },
    { name: 'Bucharest Otopeni airport (OTP) → festival', times: '00:30 · 02:00 · 04:00 · 07:30 · 10:00 · 12:00 · 14:00 · 15:00 · 17:00 · 19:00 · 22:00' },
  ],
  stops: [
    'Constanța · Metropolitan platform', 'Agigea · Lis Cafe & Flower Lis', 'Eforie Nord · centre station', 'Eforie Sud · centre station',
    'Tuzla · centre station', '23 August · centre station', 'Mangalia · railway station', 'Saturn · Saturn station', 'Venus · Hotel Calipso',
    'Cap Aurora · Hotel Mera Onyx', 'Jupiter · Jupiter station', 'Neptun 1 · Mediteraneo station', 'Neptun 2 · Hotel Doina',
    'Olimp 1 · Hotel Cocor', 'Olimp 2 · Hotel Majestic',
  ],
  note: 'Fares and booking are not published on the official bus page yet.',
};

export const CAMPING = {
  intro: 'On the field next to the main entrance, about 200 m from the gates and across from the car park. Secure parking and 24/7 security. Everyone staying needs a 5-day festival ticket plus a camping option.',
  options: [
    { name: 'Camping Pass · own tent', price: '€49', detail: 'Marked 3×3 m plot for up to 4 people, shared showers and flush toilets. No electricity in the tent.' },
    { name: 'Pre-pitched tent for 2', price: '€49', detail: 'Tent already set up, 2 inflatable mattresses and a light. Bring a sleeping bag; no power outlet.' },
    { name: 'Glamping for 2', price: '€299', detail: 'Real beds with bedding, rug, clothes rack and light. Shared showers.' },
    { name: 'Glamping for 4', price: '€349', detail: 'Real beds for four, bedding, a safe and priority showers.' },
    { name: 'Campervan Pass', price: '€359', detail: '4×8 m pitch with power, water and waste discharge. Each person also needs a Camping Pass.' },
    { name: 'Tiny House for 2–4', price: '€1,200', detail: 'Real beds, air conditioning, private toilet and shower.' },
    { name: 'Expandable container home for 4–6', price: '€1,500', detail: 'Real beds and air conditioning.' },
  ],
  soldOut: 'Squad Cabin, container homes and the Premium Studio were sold out on 12 Dec 2026.',
  note: 'Check-in hours are not published yet.',
};

/** Instagram posts from @nibiru.universe shared by the organizer, bundled so they show offline. */
export const INSTAGRAM_POSTS: {
  id: string; kind: 'artist_announcement' | 'photo'; artist_name: string | null; caption: string; published_at: string;
  image: ImageSourcePropType; aspect: number;
}[] = [
  {
    id: 'ig_galaxia_becky_g', kind: 'artist_announcement', artist_name: 'Becky G', published_at: '2026-12-10T18:00:00Z',
    caption: 'Official artist announcement: Becky G at Galaxia Festival, 15–18 July 2027 at NIBIRU. Tickets on nibiru.net/galaxia.',
    image: require('../assets/news/galaxia-becky-g.webp'), aspect: 881 / 1164,
  },
  {
    id: 'ig_rock_days_2027', kind: 'artist_announcement', artist_name: 'Europe · Phoenix · IRIS · Alternosfera · Cargo · Vița de Vie · Bosquito',
    published_at: '2026-12-08T18:00:00Z',
    caption: 'Rock Days 2027, 31 July – 1 August: international headliner Europe, plus Alternosfera, Bosquito, Cargo, IRIS, Phoenix and Vița de Vie. Tickets on nibiru.net/rockdays.',
    image: require('../assets/news/rock-days-2027.webp'), aspect: 883 / 1164,
  },
  {
    id: 'ig_galaxia_pov', kind: 'photo', artist_name: null, published_at: '2026-12-06T18:00:00Z',
    caption: 'POV: you are heading to Galaxia with extra money in your pocket. Galaxia Festival, 15–18 July 2027 · nibiru.net/galaxia.',
    image: require('../assets/news/galaxia-pov.webp'), aspect: 869 / 1164,
  },
];
export const INSTAGRAM_PROFILE = 'https://www.instagram.com/nibiru.universe/';
