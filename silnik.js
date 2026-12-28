/*
 * Silnik liczenia punktów do tysiąca.
 * Same czyste funkcje, bez dostępu do strony, dzięki czemu da się je testować w Node.
 *
 * Rozdanie:
 *   { typ: 'gra',     rozdaje, pauza, grajacy, stawka, karty: [..], auto, meldunki: {kier: 0}, musik: {asy, meldunek} }
 *   { typ: 'bomba',   rozdaje, pauza, grajacy }
 *   { typ: 'korekta', punkty: [..] }
 * Gracze to indeksy w tablicy gra.gracze (kolejność przy stole, zgodnie z ruchem wskazówek zegara).
 * pauza = kto siedzi na musiku; używane tylko we czworo, inaczej null.
 * auto  = czyje karty wyliczyła aplikacja jako resztę ze 120 (null, gdy wpisano wszystkie).
 */
(function (globalne, fabryka) {
  if (typeof module === 'object' && module.exports) module.exports = fabryka();
  else globalne.Silnik = fabryka();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CEL = 1000;
  const SUFIT = 990; // najwyżej tyle uzbiera ktoś, kto nie gra (gdy tysiąc przekracza tylko grający)
  const TALIA = 120; // tyle punktów jest w kartach w każdym rozdaniu
  const AS_W_MUSIKU = 50;
  const STAWKA_MIN = 100;
  const STAWKA_MAX = 400; // 120 z kart + wszystkie cztery meldunki
  const MELDUNKI = { pik: 40, trefl: 60, karo: 80, kier: 100 };
  const PROGI = [800, 880, 900, 0];
  const ZAOKRAGLANIA = ['gora', 'dol', 'piatki', 'brak'];

  function domyslneZasady() {
    return {
      prog: 800, // od tylu punktów punktuje już tylko grający; 0 = bez progu
      zaokraglanie: 'gora', // punkty obrońców: 'gora' (25→30), 'dol' (25→20), 'piatki' (do 5), 'brak'
      bomba: null, // ile dostaje każdy z pozostałych; null = 60, a we czworo 40
      pierwszaBombaGratis: false, // pierwsza bomba danego gracza nic nie daje pozostałym
      final: 'grajacy', // kto może przekroczyć 1000: 'grajacy' albo 'kazdy'
      musiki: 'lewa', // we dwoje: 4 karty z musików bierze ostatnia 'lewa' albo 'nikt'
    };
  }

  function wartoscBomby(zasady, n) {
    return zasady.bomba == null ? (n === 4 ? 40 : 60) : zasady.bomba;
  }

  function zaokraglij(punkty, sposob) {
    if (sposob === 'brak') return punkty;
    if (sposob === 'piatki') return Math.round(punkty / 5) * 5;
    return Math.floor((punkty + (sposob === 'dol' ? 4 : 5)) / 10) * 10;
  }

  /** Kto bierze udział w rozgrywce: wszyscy oprócz siedzącego na musiku. */
  function aktywni(r, n) {
    const lista = [];
    for (let i = 0; i < n; i++) if (n !== 4 || i !== r.pauza) lista.push(i);
    return lista;
  }

  /** Czy karty w tym rozdaniu muszą się sumować do 120. */
  function pelnaTalia(zasady, n) {
    return !(n === 2 && zasady.musiki === 'nikt');
  }

  /**
   * Jeśli brakuje kart dokładnie jednej osoby, wylicza je jako resztę ze 120.
   * Zwraca { karty, auto, suma, brakuje } i nie zmienia rozdania.
   */
  function uzupelnij(r, zasady, n) {
    const karty = r.karty.slice();
    const gracze = aktywni(r, n);
    const puste = gracze.filter((i) => karty[i] == null);
    let suma = gracze.reduce((s, i) => s + (karty[i] || 0), 0);
    let auto = null;
    if (puste.length === 1 && suma <= TALIA && pelnaTalia(zasady, n)) {
      auto = puste[0];
      karty[auto] = TALIA - suma;
      suma = TALIA;
    }
    return { karty, auto, suma, brakuje: auto === null ? puste.length : 0 };
  }

  function sumaMeldunkow(r, gracz) {
    return Object.keys(MELDUNKI).reduce((s, k) => s + (r.meldunki[k] === gracz ? MELDUNKI[k] : 0), 0);
  }

  function punktyZMusiku(musik) {
    return musik.asy * AS_W_MUSIKU + (musik.meldunek ? MELDUNKI[musik.meldunek] : 0);
  }

  /** Zysk kogoś, kto nie gra: próg 800 i zakaz przekroczenia 1000. */
  function dlaNiegrajacego(przed, zysk, zasady) {
    if (zasady.prog && przed >= zasady.prog) return { zmiana: 0, powod: 'prog' };
    if (zasady.final === 'grajacy' && przed + zysk > SUFIT) {
      return { zmiana: Math.max(0, SUFIT - przed), powod: 'sufit' };
    }
    return { zmiana: zysk, powod: null };
  }

  /**
   * Liczy jedno rozdanie. przed = sumy przed rozdaniem, bomby = ile bomb rzucił już każdy gracz.
   * Zwraca po jednej pozycji na gracza; zmiana jest null, gdy nie ma jeszcze danych.
   */
  function policz(r, przed, bomby, zasady) {
    const n = przed.length;
    return przed.map((suma, i) => {
      if (r.typ === 'korekta') {
        return { rola: 'korekta', zmiana: r.punkty[i] || 0, powod: null };
      }

      if (r.typ === 'bomba') {
        if (r.grajacy == null) return { rola: 'obronca', zmiana: null, powod: null };
        if (i === r.grajacy) return { rola: 'bomba', zmiana: 0, powod: null };
        if (zasady.pierwszaBombaGratis && bomby[r.grajacy] === 0) {
          return { rola: 'obronca', zmiana: 0, powod: 'gratis' };
        }
        return { rola: 'obronca', ...dlaNiegrajacego(suma, wartoscBomby(zasady, n), zasady) };
      }

      if (n === 4 && i === r.pauza) {
        const razem = punktyZMusiku(r.musik);
        return { rola: 'musik', karty: null, meldunki: null, razem, ...dlaNiegrajacego(suma, razem, zasady) };
      }

      const karty = r.karty[i];
      const meldunki = sumaMeldunkow(r, i);
      const rola = i === r.grajacy ? 'grajacy' : 'obronca';
      if (karty == null) return { rola, karty: null, meldunki, razem: null, zmiana: null, powod: null };
      const razem = karty + meldunki;
      if (rola === 'grajacy') {
        // Grającemu nic się nie zaokrągla: 147 na 150 to gra nieugrana.
        const ugrane = razem >= r.stawka;
        return { rola, karty, meldunki, razem, ugrane, zmiana: ugrane ? r.stawka : -r.stawka, powod: null };
      }
      const zysk = zaokraglij(razem, zasady.zaokraglanie);
      return { rola, karty, meldunki, razem, ...dlaNiegrajacego(suma, zysk, zasady) };
    });
  }

  /** Kto wygrał przy takich sumach: null, jeden indeks w tablicy albo kilka przy remisie. */
  function zwyciezcy(sumy, grajacy) {
    const nad = sumy.map((s, i) => i).filter((i) => sumy[i] >= CEL);
    if (!nad.length) return null;
    if (grajacy != null && nad.includes(grajacy)) return [grajacy];
    const najwiecej = Math.max(...nad.map((i) => sumy[i]));
    return nad.filter((i) => sumy[i] === najwiecej);
  }

  /** Przelicza całą grę od początku. Rozdania wpisane po czyimś zwycięstwie nie liczą się. */
  function przelicz(gra) {
    const n = gra.gracze.length;
    let sumy = Array(n).fill(0);
    let bomby = Array(n).fill(0);
    let koniec = null;

    const wiersze = gra.rozdania.map((r, nr) => {
      const przed = sumy;
      const bombyPrzed = bomby;
      if (koniec) return { przed, bombyPrzed, pozycje: null, sumy, poKoncu: true };

      const pozycje = policz(r, przed, bombyPrzed, gra.zasady);
      sumy = przed.map((s, i) => s + (pozycje[i].zmiana || 0));
      if (r.typ === 'bomba') bomby = bomby.map((b, i) => b + (i === r.grajacy ? 1 : 0));
      const wygrani = zwyciezcy(sumy, r.typ === 'gra' ? r.grajacy : null);
      if (wygrani) koniec = { nr, wygrani };
      return { przed, bombyPrzed, pozycje, sumy, poKoncu: false };
    });

    return { wiersze, sumy, bomby, koniec };
  }

  function poLewej(i, n) {
    return (i + 1) % n;
  }

  /** Kto ma obowiązkowe 100: pierwszy grający po lewej stronie rozdającego. */
  function zaczyna(rozdaje, pauza, n) {
    let i = poLewej(rozdaje, n);
    if (n === 4 && i === pauza) i = poLewej(i, n);
    return i;
  }

  /** Rozdający i siedzący na musiku w następnym rozdaniu. */
  function nastepni(gra) {
    const n = gra.gracze.length;
    for (let i = gra.rozdania.length - 1; i >= 0; i--) {
      const r = gra.rozdania[i];
      if (r.typ === 'korekta') continue; // korekta to nie rozdanie, kolejka stoi
      return { rozdaje: poLewej(r.rozdaje, n), pauza: n === 4 ? poLewej(r.pauza, n) : null };
    }
    return { rozdaje: gra.pierwszyRozdaje, pauza: n === 4 ? gra.pierwszyRozdaje : null };
  }

  function pustySzkic(n) {
    return {
      typ: 'gra',
      rozdaje: null, // null = zgodnie z kolejką
      pauza: null,
      grajacy: null,
      stawka: STAWKA_MIN,
      karty: Array(n).fill(null),
      meldunki: {},
      musik: { asy: 0, meldunek: null },
      punkty: Array(n).fill(null),
    };
  }

  /** Dopisuje do szkicu rozdającego i musik, jeśli nikt ich ręcznie nie zmienił. */
  function zKolejka(szkic, kolejka, n) {
    const rozdaje = szkic.rozdaje == null ? kolejka.rozdaje : szkic.rozdaje;
    if (n !== 4) return { ...szkic, rozdaje, pauza: null };

    // Zmiana rozdającego przesuwa też musik, chyba że musik wskazano osobno.
    const przesuniecie = (kolejka.pauza - kolejka.rozdaje + n) % n;
    const pauza = szkic.pauza == null ? (rozdaje + przesuniecie) % n : szkic.pauza;
    // Kto siedzi na musiku, nie gra: nie może mieć stawki, kart ani własnych meldunków.
    const meldunki = {};
    for (const k of Object.keys(szkic.meldunki)) if (szkic.meldunki[k] !== pauza) meldunki[k] = szkic.meldunki[k];
    return {
      ...szkic,
      rozdaje,
      pauza,
      grajacy: szkic.grajacy === pauza ? null : szkic.grajacy,
      karty: szkic.karty.map((k, i) => (i === pauza ? null : k)),
      meldunki,
    };
  }

  /**
   * Czy szkic (po zKolejka) da się zapisać.
   * brak: 'grajacy' | 'karty' | 'korekta' | null; zaDuzo: czyjeś karty ponad 120; zgodne: suma kart to 120.
   */
  function ocen(szkic, zasady, n) {
    if (szkic.typ === 'korekta') {
      return { brak: szkic.punkty.some((p) => p) ? null : 'korekta', zaDuzo: [], zgodne: true, suma: 0 };
    }
    if (szkic.typ === 'bomba') {
      return { brak: szkic.grajacy == null ? 'grajacy' : null, zaDuzo: [], zgodne: true, suma: 0 };
    }
    const u = uzupelnij(szkic, zasady, n);
    const zaDuzo = aktywni(szkic, n).filter((i) => szkic.karty[i] > TALIA);
    const zgodne = u.brakuje
      ? u.suma <= TALIA
      : pelnaTalia(zasady, n) ? u.suma === TALIA : u.suma <= TALIA;
    const brak = szkic.grajacy == null ? 'grajacy' : u.brakuje || zaDuzo.length ? 'karty' : null;
    return { brak, zaDuzo, zgodne, suma: u.suma };
  }

  /** Zamienia szkic (po zKolejka) na rozdanie do zapisania: tylko potrzebne pola, komplet liczb. */
  function naRozdanie(szkic, zasady, n) {
    if (szkic.typ === 'korekta') return { typ: 'korekta', punkty: szkic.punkty.map((p) => p || 0) };
    const wspolne = { typ: szkic.typ, rozdaje: szkic.rozdaje, pauza: szkic.pauza, grajacy: szkic.grajacy };
    if (szkic.typ === 'bomba') return wspolne;
    const { karty, auto } = uzupelnij(szkic, zasady, n);
    const r = { ...wspolne, stawka: szkic.stawka, karty, auto, meldunki: { ...szkic.meldunki } };
    if (n === 4) r.musik = { ...szkic.musik };
    return r;
  }

  /** Odwrotnie: zapisane rozdanie jako szkic do poprawienia. */
  function naSzkic(r, zasady, n) {
    const szkic = { ...pustySzkic(n), ...JSON.parse(JSON.stringify(r)) };
    if (r.typ === 'gra' && r.auto != null && pelnaTalia(zasady, n)) szkic.karty[r.auto] = null;
    delete szkic.auto;
    return szkic;
  }

  /** Najniższa stawka, która grającemu da 1000. */
  function stawkaDoWygranej(suma) {
    return Math.max(STAWKA_MIN, Math.ceil((CEL - suma) / 10) * 10);
  }

  /** Czy zapis ma sens; chroni ekran przed uszkodzonymi danymi. */
  function poprawnaGra(gra) {
    if (!gra || typeof gra !== 'object' || !Array.isArray(gra.gracze) || !Array.isArray(gra.rozdania)) return false;
    const n = gra.gracze.length;
    if (n < 2 || n > 4 || !gra.gracze.every((g) => typeof g === 'string')) return false;
    const z = gra.zasady;
    if (!z || !PROGI.includes(z.prog) || !ZAOKRAGLANIA.includes(z.zaokraglanie) || !(z.bomba == null || Number.isInteger(z.bomba))) return false;
    const gracz = (i) => Number.isInteger(i) && i >= 0 && i < n;
    if (!gracz(gra.pierwszyRozdaje)) return false;
    return gra.rozdania.every((r) => {
      if (!r) return false;
      if (r.typ === 'korekta') return Array.isArray(r.punkty) && r.punkty.length === n && r.punkty.every(Number.isInteger);
      if (!gracz(r.rozdaje) || !gracz(r.grajacy) || (n === 4 ? !gracz(r.pauza) || r.pauza === r.grajacy : r.pauza !== null)) return false;
      if (r.typ === 'bomba') return true;
      if (r.typ !== 'gra' || !Number.isInteger(r.stawka) || !Array.isArray(r.karty) || r.karty.length !== n) return false;
      if (!aktywni(r, n).every((i) => Number.isInteger(r.karty[i]) && r.karty[i] >= 0 && r.karty[i] <= TALIA)) return false;
      if (!r.meldunki || !Object.keys(r.meldunki).every((k) => k in MELDUNKI && gracz(r.meldunki[k]))) return false;
      return n !== 4 || (!!r.musik && Number.isInteger(r.musik.asy) && (r.musik.meldunek === null || r.musik.meldunek in MELDUNKI));
    });
  }

  /** To samo dla rozdania w trakcie wpisywania. */
  function poprawnySzkic(s, n) {
    if (!s || !['gra', 'bomba', 'korekta'].includes(s.typ) || !Number.isInteger(s.stawka) || !s.meldunki || !s.musik) return false;
    const gracz = (i) => i == null || (Number.isInteger(i) && i >= 0 && i < n);
    const liczby = (t) => Array.isArray(t) && t.length === n && t.every((x) => x == null || Number.isInteger(x));
    return [s.rozdaje, s.pauza, s.grajacy].every(gracz) && liczby(s.karty) && liczby(s.punkty) &&
      Object.keys(s.meldunki).every((k) => k in MELDUNKI && gracz(s.meldunki[k])) &&
      Number.isInteger(s.musik.asy) && (s.musik.meldunek == null || s.musik.meldunek in MELDUNKI);
  }

  return {
    CEL, TALIA, AS_W_MUSIKU, STAWKA_MIN, STAWKA_MAX, MELDUNKI, PROGI, ZAOKRAGLANIA,
    domyslneZasady, wartoscBomby, zaokraglij, aktywni, pelnaTalia, uzupelnij, policz, zwyciezcy, przelicz,
    zaczyna, nastepni, pustySzkic, zKolejka, ocen, naRozdanie, naSzkic, stawkaDoWygranej, poprawnaGra, poprawnySzkic,
  };
});
