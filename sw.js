/*
 * Praca bez internetu. Strona otwiera się od razu z pamięci telefonu, a po otwarciu sprawdza w tle,
 * czy na serwerze są nowsze pliki; pokażą się przy następnym otwarciu.
 */
'use strict';

const PAMIEC = 'tysiac';
const CZCIONKI = 'tysiac-czcionki';
const PLIKI = ['./', 'styl.css', 'silnik.js', 'wykres.js', 'chmura.js', 'app.js', 'manifest.webmanifest',
  'ikony/ikona.svg', 'ikony/ikona-180.png', 'ikony/ikona-192.png', 'ikony/ikona-512.png'];

/** Pobiera wszystko naraz i dopiero cały komplet zapisuje: stary app.js nie trafi na nowy silnik.js. */
async function pobierzKomplet() {
  const komplet = await Promise.all(PLIKI.map(async (plik) => {
    const o = await fetch(plik, { cache: 'no-cache' });
    if (!o.ok) throw new Error(`${plik}: ${o.status}`);
    return [plik, new Response(await o.blob(), { headers: { 'Content-Type': o.headers.get('Content-Type') || '' } })];
  }));
  const pamiec = await caches.open(PAMIEC);
  await Promise.all(komplet.map(([plik, o]) => pamiec.put(plik, o)));
}

async function zPamieci(zadanie, nazwa, zapisuj) {
  const pamiec = await caches.open(nazwa);
  const mam = await pamiec.match(zadanie, { ignoreSearch: !zapisuj });
  if (mam) return mam;
  const o = await fetch(zadanie);
  if (zapisuj && o.ok) await pamiec.put(zadanie, o.clone());
  return o;
}

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(pobierzKomplet()); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Strona daje znać, gdy cała się wczytała; wcześniej podmiana plików mogłaby je pomieszać.
self.addEventListener('message', (e) => { if (e.data === 'sprawdz-nowsze') e.waitUntil(pobierzKomplet().catch(() => {})); });

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const adres = new URL(e.request.url);
  if (adres.hostname === 'fonts.googleapis.com' || adres.hostname === 'fonts.gstatic.com') {
    e.respondWith(zPamieci(e.request, CZCIONKI, true));
  } else if (adres.origin === self.location.origin) {
    const korzen = new URL('./', self.registration.scope).pathname;
    const strona = adres.pathname === korzen || adres.pathname === korzen + 'index.html';
    e.respondWith(zPamieci(strona ? new Request(korzen) : e.request, PAMIEC, false));
  }
});
