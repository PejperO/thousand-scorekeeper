/* Licznik do tysiąca: ekrany, pamięć i obsługa dotyku. Samo liczenie punktów jest w silnik.js. */
(function () {
  'use strict';

  const S = window.Silnik;
  const KLUCZ = 'tysiac';
  const KOLORY = ['pik', 'trefl', 'karo', 'kier'];
  const FIGURY = [['A', 'as', 11], ['10', 'dziesiątka', 10], ['K', 'król', 4], ['D', 'dama', 3], ['W', 'walet', 2]];

  const $ = (selektor, w = document) => w.querySelector(selektor);
  const ZNAKI = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (t) => String(t).replace(/[&<>"']/g, (z) => ZNAKI[z]);
  const liczba = (x) => (x < 0 ? '−' + -x : String(x));
  const zeZnakiem = (x) => (x > 0 ? '+' + x : liczba(x));
  const klasaZmiany = (x) => (x < 0 ? 'minus' : x === 0 ? 'zero' : '');
  const odmien = (n, jeden, kilka, wiele) => {
    const d = n % 10, s = n % 100;
    return n + ' ' + (n === 1 ? jeden : d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele);
  };
  const ikona = (kolor) => `<svg aria-hidden="true"><use href="#${kolor}"/></svg>`;
  const czerwony = (kolor) => (kolor === 'karo' || kolor === 'kier' ? 'czerwony' : '');
  const noweId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---------- Pamięć ---------- */

  let ostatniZapis = null;
  let pamiecDziala = true;

  function pustyStan() {
    return { wersja: 1, aktywna: null, gry: {}, nowa: null, czuwaj: false };
  }

  function naprawGre(g) {
    const n = g.gracze.length;
    if (!S.poprawnySzkic(g.szkic, n)) g.szkic = S.pustySzkic(n);
    if (!Array.isArray(g.slad)) g.slad = [];
    return g;
  }

  function odczytaj(tekst) {
    const s = { ...pustyStan(), ...JSON.parse(tekst) };
    let odrzucone = false;
    for (const id of Object.keys(s.gry)) {
      if (S.poprawnaGra(s.gry[id])) naprawGre(s.gry[id]);
      else { delete s.gry[id]; odrzucone = true; }
    }
    if (!s.gry[s.aktywna]) s.aktywna = null;
    if (odrzucone) { // nic nie ginie po cichu
      try { localStorage.setItem(KLUCZ + '.kopia', tekst); } catch (e) { /* brak miejsca */ }
    }
    return s;
  }

  function wczytaj() {
    let tekst;
    try {
      tekst = localStorage.getItem(KLUCZ);
      localStorage.setItem(KLUCZ + '.proba', '1'); // tryb prywatny bywa tylko do odczytu
      localStorage.removeItem(KLUCZ + '.proba');
    } catch (e) {
      pamiecDziala = false;
    }
    if (!tekst) return pustyStan();
    try {
      const s = odczytaj(tekst);
      ostatniZapis = tekst;
      return s;
    } catch (e) {
      try { localStorage.setItem(KLUCZ + '.kopia', tekst); } catch (e2) { /* nie ma gdzie odłożyć */ }
      return pustyStan();
    }
  }

  function zapisz() {
    const tekst = JSON.stringify(stan);
    if (tekst === ostatniZapis) return;
    try {
      localStorage.setItem(KLUCZ, tekst);
      ostatniZapis = tekst;
      pamiecDziala = true;
    } catch (e) {
      pamiecDziala = false;
    }
  }

  let stan = wczytaj();

  // Czego nie trzeba pamiętać po zamknięciu strony
  const ui = {
    okno: null, // 'menu' | 'edycja' | 'zasady' | 'historia' | 'sciaga' | 'stos'
    edycja: null, // { nr, szkic }
    stos: {}, // ile których kart w liczonym stosie
    stosWEdycji: false, // stos liczony dla poprawianego, a nie bieżącego rozdania
    ruszone: false, // czy ktoś już czegoś dotknął od otwarcia strony
  };

  const gra = () => stan.gry[stan.aktywna] || null;

  function utrwal(g) {
    g.zmieniona = Math.max(Date.now(), g.zmieniona + 1); // każda zmiana ma własny numer, nawet gdy zegar się cofnie
    zapisz();
    window.Chmura.zmiana(g.id);
  }

  /** Migawka gry do przycisku „Cofnij”. */
  function migawka(id) {
    const kopia = JSON.stringify(stan.gry[id]);
    return () => {
      const teraz = stan.gry[id];
      stan.gry[id] = JSON.parse(kopia);
      if (teraz) { stan.gry[id].slad = teraz.slad; stan.gry[id].zmieniona = teraz.zmieniona; } // cofnięcie to też nowa wersja
      stan.aktywna = id;
      ui.okno = null;
      utrwal(stan.gry[id]);
      rysuj();
      pokazStawke('b');
    };
  }

  /* ---------- Nowa gra ---------- */

  const odNajnowszej = (pole) => Object.values(stan.gry).sort((a, b) => b[pole] - a[pole]);

  /** Formularz nowej gry, z imionami i zasadami z poprzedniej. */
  function przygotujNowa() {
    const poprzednia = odNajnowszej('zaczeta')[0];
    const gracze = poprzednia ? poprzednia.gracze.slice() : ['', '', ''];
    const n = gracze.length;
    while (gracze.length < 4) gracze.push('');
    stan.nowa = { n, gracze, rozdaje: 0, zasady: { ...S.domyslneZasady(), ...(poprzednia && poprzednia.zasady) }, rozwiniete: false };
  }

  function utworzGre(gracze, pierwszyRozdaje, zasady) {
    const g = {
      id: noweId(),
      zaczeta: Date.now(),
      zmieniona: 0,
      gracze,
      pierwszyRozdaje,
      zasady: { ...zasady },
      rozdania: [],
      szkic: S.pustySzkic(gracze.length),
      slad: [], // patrz chmura.js
    };
    stan.gry[g.id] = g;
    stan.aktywna = g.id;
    stan.nowa = null;
    ui.okno = null;
    utrwal(g);
  }

  /* ---------- Teksty ---------- */

  function opisZasad(z, n) {
    return [
      z.prog ? `próg ${z.prog}` : 'bez progu',
      { gora: 'piątka w górę', dol: 'piątka w dół', piatki: 'zaokrąglanie do 5', brak: 'bez zaokrąglania' }[z.zaokraglanie],
      `bomba po ${S.wartoscBomby(z, n)}`,
    ].join(', ');
  }

  function dataGry(g) {
    const d = new Date(g.zaczeta);
    const rok = d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
    return d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: rok }) + ', ' +
      d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  }

  /** Numer rozdania do pokazania; korekty nie są rozdaniami. */
  function numery(g) {
    let nr = 0;
    return g.rozdania.map((r) => (r.typ === 'korekta' ? '±' : ++nr));
  }

  /** Miejsca na koniec: najpierw zwycięzcy, potem reszta od najwyższej sumy. */
  function klasyfikacja(w) {
    const wygrani = w.koniec ? w.koniec.wygrani : [];
    return w.sumy.map((s, i) => i).sort((a, b) =>
      wygrani.includes(b) - wygrani.includes(a) || w.sumy[b] - w.sumy[a] || a - b);
  }

  /* ---------- Ekran: nowa gra ---------- */

  function kartaOkladki(litera, x, y, kat, korona) {
    const rog = `<text x="8" y="27" font-weight="800" font-size="27" style="font-family:var(--cyfry)">${litera}</text><use href="#kier" x="8" y="32" width="15" height="15"/>`;
    return `<g transform="translate(${x} ${y}) rotate(${kat})" fill="#b3152a">
      <rect x="-3" y="3" width="98" height="140" rx="10" fill="#5e0713" opacity=".55"/>
      <rect width="98" height="140" rx="10" fill="#fff"/>
      ${rog}<g transform="rotate(180 49 70)">${rog}</g>
      <use href="#kier" x="27" y="62" width="44" height="44"/>${korona}</g>`;
  }
  const OKLADKA = `<svg viewBox="0 0 190 168" aria-hidden="true">
    ${kartaOkladki('K', 12, 32, -9, '<path d="M29 58l-3-22 12 10 11-15 11 15 12-10-3 22z"/><circle cx="26" cy="33" r="3"/><circle cx="49" cy="28" r="3"/><circle cx="72" cy="33" r="3"/>')}
    ${kartaOkladki('D', 86, 20, 8, '<path d="M30 58c-1-6-2-10-4-14 8 5 15 3 23-7 8 10 15 12 23 7-2 4-3 8-4 14z"/><circle cx="25" cy="41" r="3"/><circle cx="49" cy="33" r="3.500"/><circle cx="73" cy="41" r="3"/>')}
  </svg>`;

  function ekranNowej() {
    if (!stan.nowa) przygotujNowa();
    const f = stan.nowa;
    const przerwana = odNajnowszej('zmieniona').find((g) => g.rozdania.length && !S.przelicz(g).koniec);
    const miejsca = f.gracze.slice(0, f.n).map((imie, i) => `
      <li><input type="text" id="imie-${i}" data-z="imie" data-v="${i}" value="${esc(imie)}" placeholder="Gracz ${i + 1}" maxlength="14"
            aria-label="Imię, miejsce ${i + 1}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="${i === f.n - 1 ? 'done' : 'next'}">
        <label><input type="radio" name="pierwszy" id="pierwszy-${i}" data-z="pierwszy" data-v="${i}" ${f.rozdaje === i ? 'checked' : ''}>rozdaje</label></li>`).join('');
    return `
      <header class="pasek start"><div class="okladka"><div><h1>Tysiąc</h1><p>Licznik punktów do gry prawdziwymi kartami</p></div>${OKLADKA}</div></header>
      <div class="strona"><section><div class="waska">
        ${ostrzezeniePamieci()}
        <fieldset style="margin-top:0"><legend>Ilu was gra?</legend><div class="wybor">
          ${[2, 3, 4].map((n) => `<button type="button" data-a="ilu" data-v="${n}" aria-pressed="${f.n === n}">${n}</button>`).join('')}
        </div></fieldset>
        <fieldset><legend>Gracze <small>po kolei przy stole, zgodnie z zegarem</small></legend>
          <ol class="miejsca">${miejsca}</ol></fieldset>
        <details id="zasady-nowej" ${f.rozwiniete ? 'open' : ''}><summary><b>Zasady</b><small>${opisZasad(f.zasady, f.n)}</small></summary>
          ${polaZasad(f.zasady, f.n, 'nowa')}</details>
        <div class="przyciski">
          <button type="button" class="glowny" data-a="start">Zaczynamy</button>
          ${przerwana ? `<button type="button" class="drugi" data-a="otworzGre" data-v="${esc(przerwana.id)}">Wróć do gry: ${S.przelicz(przerwana).sumy.map((x, i) => `${esc(przerwana.gracze[i])} ${liczba(x)}`).join(', ')}</button>` : ''}
          ${Object.keys(stan.gry).length ? '<button type="button" class="odnosnik" data-a="okno" data-v="historia">Poprzednie gry</button>' : ''}
        </div>
      </div></section></div>`;
  }

  function polaZasad(z, n, dla) {
    const lista = (klucz, podpis, opcje, wybrana = z[klucz]) => `<label><span class="etykieta">${podpis}</span>
      <select id="${dla}-${klucz}" data-z="zasada" data-v="${klucz}" data-dla="${dla}">
        ${opcje.map(([w, t]) => `<option value="${w}" ${String(wybrana) === String(w) ? 'selected' : ''}>${t}</option>`).join('')}
      </select></label>`;
    return `<div class="zasady">
      ${lista('prog', 'Od kiedy punktuje tylko grający', [[800, 'od 800 punktów'], [880, 'od 880 punktów'], [900, 'od 900 punktów'], [0, 'nigdy, obrońcy punktują zawsze']])}
      ${lista('zaokraglanie', 'Zaokrąglanie punktów obrońców', [['gora', 'do 10, piątka w górę (25 to 30)'], ['dol', 'do 10, piątka w dół (25 to 20)'], ['piatki', 'do 5 (23 to 25)'], ['brak', 'bez zaokrąglania']])}
      ${lista('bomba', 'Bomba: ile dostaje każdy z pozostałych', [20, 30, 40, 50, 60, 80, 100, 120].map((w) => [w, `po ${w}`]), S.wartoscBomby(z, n))}
      <label class="pole"><input type="checkbox" id="${dla}-gratis" data-z="zasada" data-v="pierwszaBombaGratis" data-dla="${dla}" ${z.pierwszaBombaGratis ? 'checked' : ''}>Pierwsza bomba każdego gracza bez kary</label>
      ${lista('final', 'Kto może przekroczyć 1000', [['grajacy', 'tylko grający, inni stają na 990'], ['kazdy', 'każdy']])}
      ${n === 2 ? lista('musiki', 'Cztery karty z musików', [['lewa', 'bierze ostatnia lewa'], ['nikt', 'nie liczą się nikomu']]) : ''}
    </div>`;
  }

  function ostrzezeniePamieci() {
    return pamiecDziala || window.Chmura.dziala() ? '' : '<p class="uwaga">Ta przeglądarka nie pozwala zapisywać danych. Po zamknięciu strony wyniki znikną, więc nie zamykaj jej w trakcie gry (pomaga wyłączenie trybu prywatnego).</p>';
  }

  /* ---------- Ekran: gra ---------- */

  function ekranGry() {
    const g = gra();
    const n = g.gracze.length;
    const w = S.przelicz(g);
    const szkic = S.zKolejka(g.szkic, S.nastepni(g), n);
    const nr = numery(g).filter((x) => x !== '±').length + 1;
    return `
      ${pasek(g, w, szkic)}
      <div class="strona ${g.rozdania.length ? 'dwie' : 'waska'}">
        <section id="rozdanie">${ostrzezeniePamieci()}${w.koniec ? kartaKonca(g, w) : formularz('b', szkic, w.sumy, w.bomby, `Rozdanie ${nr}`)}</section>
        ${g.rozdania.length ? `<div id="zapis-gry"><section class="kratka" id="tabela">${tabela(g, w)}</section>${przebieg(w)}</div>` : ''}
      </div>`;
  }

  function pasek(g, w, szkic) {
    const n = g.gracze.length;
    const zaczyna = S.zaczyna(szkic.rozdaje, szkic.pauza, n);
    const kafelki = g.gracze.map((imie, i) => {
      const suma = w.sumy[i];
      const naProgu = !!g.zasady.prog && suma >= g.zasady.prog;
      let rola = '', ile;
      if (w.koniec) {
        ile = w.koniec.wygrani.includes(i) ? (w.koniec.wygrani.length > 1 ? 'remis' : 'wygrywa') : '';
      } else {
        ile = naProgu ? `wygra za <span>${S.stawkaDoWygranej(suma)}</span>` : `brakuje <span>${S.CEL - suma}</span>`;
        if (szkic.typ !== 'korekta' && szkic.grajacy === i) rola = `<span class="rola gra">${szkic.typ === 'bomba' ? 'bomba' : 'gra ' + szkic.stawka}</span>`;
        else if (szkic.pauza === i) rola = '<span class="rola">musik</span>';
        else if (szkic.rozdaje === i) rola = '<span class="rola">rozdaje</span>';
        else if (zaczyna === i) rola = '<span class="rola">ma 100</span>';
      }
      const procent = Math.max(0, Math.min(100, (suma / S.CEL) * 100));
      return `<li class="gracz ${naProgu ? 'naProgu' : ''}">
        <span class="imie">${esc(imie)}</span><span class="suma">${liczba(suma)}</span>
        <span class="tor"><i style="width:${procent}%"></i>${g.zasady.prog ? `<b style="left:${g.zasady.prog / 10}%"></b>` : ''}</span>
        <span class="ile">${ile}</span>${rola}</li>`;
    }).join('');
    return `<header class="pasek">
      <div class="gora"><h1>Tysiąc</h1><button type="button" data-a="okno" data-v="menu">Menu
        <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true"><path d="M0 0h20v2H0zM0 6h20v2H0zM0 12h20v2H0z"/></svg></button></div>
      <ol class="gracze g${n}" style="grid-template-columns:repeat(${n},minmax(0,1fr))">${kafelki}</ol></header>`;
  }

  function kartaKonca(g, w) {
    const kto = w.koniec.wygrani.map((i) => esc(g.gracze[i])).join(' i ');
    return `<div class="koniec">
      <h2>${w.koniec.wygrani.length > 1 ? `Remis: ${kto}` : `Wygrywa ${kto}!`}</h2>
      <ol>${klasyfikacja(w).map((i, m) => `<li><span>${m + 1}.</span><div>${esc(g.gracze[i])}</div><b>${liczba(w.sumy[i])}</b></li>`).join('')}</ol>
      <button type="button" class="glowny" data-a="rewanz">Rewanż</button>
      <div class="przyciski">
        <button type="button" class="drugi" data-a="nowaGra">Nowa gra, inni gracze</button>
        <button type="button" class="odnosnik" data-a="kopiujWynik">Kopiuj wynik</button>
      </div>
      <p class="podpis">Coś się nie zgadza? Dotknij rozdania w tabeli i je popraw, a gra przeliczy się sama.</p></div>`;
  }

  /* ---------- Formularz rozdania ---------- */

  /**
   * id: 'b' = bieżące rozdanie, 'e' = poprawianie w oknie.
   * przed, bomby = stan gry tuż przed tym rozdaniem.
   */
  function formularz(id, szkic, przed, bomby, tytul) {
    const g = gra();
    const n = g.gracze.length;
    const ocena = S.ocen(szkic, g.zasady, n);
    const uz = szkic.typ === 'gra' ? S.uzupelnij(szkic, g.zasady, n) : null;
    const pozycje = S.policz(uz ? { ...szkic, karty: uz.karty } : szkic, przed, bomby, g.zasady);
    const po = przed.map((s, i) => s + (pozycje[i].zmiana || 0));
    const konczy = !ocena.brak && !!S.zwyciezcy(po, szkic.typ === 'gra' ? szkic.grajacy : null);

    const typy = id === 'b' ? [['gra', 'Gra'], ['bomba', 'Bomba'], ['korekta', 'Korekta']]
      : szkic.typ === 'korekta' ? [] : [['gra', 'Gra'], ['bomba', 'Bomba']];
    const przelacznik = typy.length ? `<div class="wybor maly" role="group" aria-label="Rodzaj wpisu">
      ${typy.map(([t, nazwa]) => `<button type="button" data-a="typ" data-v="${t}" aria-pressed="${szkic.typ === t}">${nazwa}</button>`).join('')}</div>` : '';

    // We czworo od musiku zależy, kto gra, więc wybór jest na górze. Inaczej to tylko drobiazg pod spodem.
    const kolejka = szkic.typ === 'korekta' ? '' : polaKolejki(id, szkic);
    const srodek = szkic.typ === 'korekta' ? polaKorekty(id, szkic, przed, po)
      : (n === 4 ? kolejka : '') + polaGrajacego(szkic) +
        (szkic.typ === 'bomba' ? polaBomby(szkic, pozycje, bomby) : polaKart(id, szkic, uz, pozycje, ocena));

    return `<div data-form="${id}">
      <div class="naglowek">${id === 'e' ? '' : `<h2>${tytul}</h2>`}${przelacznik}</div>
      ${srodek}
      <div class="zapis">${przyciskZapisu(id, szkic, ocena, konczy)}</div>
      ${n === 4 ? '' : kolejka}</div>`;
  }

  function przyciskZapisu(id, szkic, ocena, konczy) {
    const powod = { grajacy: szkic.typ === 'bomba' ? 'Wybierz, kto rzuca bombę' : 'Wybierz, kto gra', karty: 'Wpisz punkty z kart', korekta: 'Wpisz, ile dodać lub odjąć' }[ocena.brak];
    if (ocena.brak) return `<button type="button" id="${id}-zapisz" class="glowny" disabled>${powod}</button>`;
    if (!ocena.zgodne) return `<button type="button" id="${id}-zapisz" class="drugi szeroki" data-a="zapisz">Zapisz mimo to</button>`;
    const co = id === 'e' ? 'Zapisz zmiany' : konczy ? 'Zapisz i zakończ grę'
      : { gra: 'Zapisz rozdanie', bomba: 'Zapisz bombę', korekta: 'Zapisz korektę' }[szkic.typ];
    return `<button type="button" id="${id}-zapisz" class="glowny" data-a="zapisz">${co}</button>`;
  }

  function polaKolejki(id, szkic) {
    const g = gra();
    const lista = (pole, wartosc) => `<select id="${id}-${pole}" data-z="${pole}">
      ${g.gracze.map((imie, i) => `<option value="${i}" ${wartosc === i ? 'selected' : ''}>${esc(imie)}</option>`).join('')}</select>`;
    return `<div class="kolejka ${g.gracze.length === 4 ? 'czworo' : ''}"><label>Rozdaje ${lista('rozdaje', szkic.rozdaje)}</label>
      ${g.gracze.length === 4 ? `<label>Na musiku ${lista('pauza', szkic.pauza)}</label>` : ''}</div>`;
  }

  function polaGrajacego(szkic) {
    const g = gra();
    const kto = S.aktywni(szkic, g.gracze.length).map((i) =>
      `<button type="button" data-a="grajacy" data-v="${i}" aria-pressed="${szkic.grajacy === i}">${esc(g.gracze[i])}</button>`).join('');
    const stawki = [];
    for (let s = S.STAWKA_MIN; s <= S.STAWKA_MAX; s += 10) {
      stawki.push(`<button type="button" data-a="stawka" data-v="${s}" aria-pressed="${szkic.stawka === s}">${s}</button>`);
    }
    return `<fieldset><legend>${szkic.typ === 'bomba' ? 'Kto rzuca bombę?' : 'Kto gra?'}</legend><div class="wybor">${kto}</div></fieldset>
      ${szkic.typ === 'bomba' ? '' : `<fieldset><legend>Ile gra?</legend><div class="stawki">${stawki.join('')}</div></fieldset>`}`;
  }

  function wynik(zmiana) {
    return zmiana == null ? '' : `<output class="${klasaZmiany(zmiana)}">${zeZnakiem(zmiana)}</output>`;
  }

  function polaBomby(szkic, pozycje, bomby) {
    const g = gra();
    if (szkic.grajacy == null) return '';
    const kolejna = bomby[szkic.grajacy] + 1;
    return `<div style="margin-top:16px">${g.gracze.map((imie, i) => `<div class="osoba"><div class="kto"><b>${esc(imie)}</b>
      <small>${i === szkic.grajacy ? `${kolejna}. bomba w tej grze` : opisPowodu(pozycje[i].powod)}</small>${wynik(pozycje[i].zmiana)}</div></div>`).join('')}</div>`;
  }

  function opisPowodu(powod) {
    const z = gra().zasady;
    return { prog: `od ${z.prog} punktuje tylko grający`, sufit: 'staje na 990, bo nie gra', gratis: 'pierwsza bomba bez kary' }[powod] || '';
  }

  function polaKart(id, szkic, uz, pozycje, ocena) {
    const g = gra();
    const n = g.gracze.length;
    const wiersze = g.gracze.map((imie, i) => {
      const p = pozycje[i];
      if (n === 4 && i === szkic.pauza) return wierszMusiku(id, szkic, p, imie);
      const auto = uz.auto === i;
      const wpisane = szkic.karty[i];
      const pokazWynik = szkic.grajacy != null;
      return `<div class="osoba">
        <div class="kto"><b>${esc(imie)}</b><small>${opisKart(p, szkic, pokazWynik)}</small>${pokazWynik ? wynik(p.zmiana) : ''}</div>
        <div class="wpis">
          <input type="text" id="${id}-karty-${i}" data-z="karty" data-v="${i}" inputmode="numeric" maxlength="3" autocomplete="off" enterkeyhint="next"
            class="${auto ? 'auto' : ''} ${ocena.zaDuzo.includes(i) ? 'zle' : ''}" value="${wpisane == null ? '' : wpisane}" placeholder="${auto ? uz.karty[i] : ''}"
            aria-label="${esc(imie)}: punkty z kart${auto ? `, wyliczone ${uz.karty[i]}` : ''}">
          ${KOLORY.map((k) => przyciskMeldunku('meldunek', k, i, imie, szkic.meldunki[k] === i, szkic.meldunki[k] != null && szkic.meldunki[k] !== i)).join('')}
        </div></div>`;
    }).join('');
    return `<fieldset aria-label="Punkty z kart i meldunki"><div class="naglowek" style="margin-bottom:2px"><span class="etykieta" style="margin:0">Punkty z kart i meldunki</span>
        <button type="button" class="odnosnik" data-a="policzStos">Policz stos</button></div>
      ${wiersze}${uwagaDoKart(szkic, uz, ocena)}</fieldset>`;
  }

  function przyciskMeldunku(akcja, kolor, gracz, imie, wcisniety, czyjs) {
    return `<button type="button" class="meldunek ${czerwony(kolor)} ${czyjs ? 'czyjs' : ''}" data-a="${akcja}" data-k="${kolor}" data-v="${gracz}"
      aria-pressed="${wcisniety}" aria-label="${esc(imie)}: meldunek ${kolor}, ${S.MELDUNKI[kolor]}">${ikona(kolor)}${S.MELDUNKI[kolor]}</button>`;
  }

  function wierszMusiku(id, szkic, p, imie) {
    const { asy, meldunek } = szkic.musik;
    // W musiku leżą trzy karty: przy meldunku zmieści się najwyżej jeden as.
    const opcje = [0, 1, 2, 3].map((x) => `<option value="${x}" ${asy === x ? 'selected' : ''} ${meldunek && x > 1 ? 'disabled' : ''}>${['0 asów', '1 as', '2 asy', '3 asy'][x]}</option>`).join('');
    return `<div class="osoba">
      <div class="kto"><b>${esc(imie)}</b><small>${opisPowodu(p.powod) || 'co leżało w musiku?'}</small>${wynik(p.zmiana)}</div>
      <div class="wpis musik"><select id="${id}-asy" data-z="asy" aria-label="Asy w musiku">${opcje}</select>
        ${KOLORY.map((k) => przyciskMeldunku('meldunekWMusiku', k, szkic.pauza, 'Musik', meldunek === k, false)).join('')}</div></div>`;
  }

  /** Krótkie „skąd to się wzięło” obok imienia. */
  function opisKart(p, szkic, pokazWynik) {
    if (p.razem == null) return pokazWynik && p.rola === 'grajacy' ? `gra ${szkic.stawka}` : '';
    const suma = p.meldunki ? `${p.karty} + ${p.meldunki} = ${p.razem}` : `${p.razem}`;
    if (!pokazWynik) return p.meldunki ? suma : '';
    if (p.rola === 'grajacy') return `${suma} na ${szkic.stawka}${p.ugrane ? '' : `, brakuje ${szkic.stawka - p.razem}`}`;
    if (p.powod) return opisPowodu(p.powod);
    return p.meldunki ? suma : '';
  }

  function uwagaDoKart(szkic, uz, ocena) {
    if (ocena.zaDuzo.length) return '<p class="uwaga" role="alert">W kartach jest najwyżej 120 punktów. Wpisz same karty, a meldunki zaznacz obok.</p>';
    if (ocena.zgodne) return '';
    const n = gra().gracze.length;
    if (uz.brakuje) return `<p class="uwaga" role="alert">Razem już ${uz.suma}, a w całej talii jest 120. Policzcie stosy jeszcze raz.</p>`;
    return `<p class="uwaga" role="alert">Karty razem: ${uz.suma}, a powinno być ${S.pelnaTalia(gra().zasady, n) ? '120' : 'najwyżej 120'}. Policzcie stosy jeszcze raz.</p>`;
  }

  function polaKorekty(id, szkic, przed, po) {
    return `<p class="podpis" style="margin:10px 0 4px">Dowolne punkty poza rozdaniem: kary, umowy, poprawki.</p>
      ${gra().gracze.map((imie, i) => `<div class="korekta">
        <div><b>${esc(imie)}</b><small>${liczba(przed[i])}${po[i] !== przed[i] ? ` → ${liczba(po[i])}` : ''}</small></div>
        <button type="button" class="znak" data-a="znak" data-v="${i}" aria-label="${esc(imie)}: ${naMinusie(szkic, i) ? 'odejmij, zmień na dodawanie' : 'dodaj, zmień na odejmowanie'}">${naMinusie(szkic, i) ? '−' : '+'}</button>
        <input type="text" id="${id}-korekta-${i}" data-z="korekta" data-v="${i}" inputmode="numeric" maxlength="5" autocomplete="off" enterkeyhint="next"
          value="${szkic.punkty[i] == null ? '' : Math.abs(szkic.punkty[i])}" placeholder="" aria-label="${esc(imie)}: ile punktów"></div>`).join('')}`;
  }

  function naMinusie(szkic, i) {
    const m = szkic.minus && szkic.minus[i];
    return m == null ? szkic.punkty[i] < 0 : m;
  }

  /* ---------- Tabela ---------- */

  function tabela(g, w) {
    const nry = numery(g);
    const wiersze = g.rozdania.map((r, i) => {
      const { pozycje, sumy, poKoncu } = w.wiersze[i];
      const komorki = sumy.map((s, k) => {
        if (poKoncu) return '<td><b>·</b></td>';
        const p = pozycje[k];
        const gral = r.typ === 'gra' && r.grajacy === k;
        const tekst = p.rola === 'bomba' ? 'bomba' : zeZnakiem(p.zmiana);
        return `<td class="${gral || p.rola === 'bomba' ? 'gral' : ''}"><b class="${s < 0 ? 'minus' : ''}">${liczba(s)}</b><span class="${klasaZmiany(p.zmiana)}">${tekst}</span></td>`;
      }).join('');
      return `<tr data-a="edytuj" data-v="${i}" class="${poKoncu ? 'poKoncu' : ''}">
        <th scope="row"><button type="button" aria-label="${r.typ === 'korekta' ? 'Popraw korektę' : `Popraw rozdanie ${nry[i]}`}">${nry[i]}</button></th>${komorki}</tr>`;
    }).reverse().join('');
    return `<div class="naglowek"><h2>Tabela</h2><button type="button" class="odnosnik" data-a="kopiujTabele">Kopiuj do Excela</button></div>
      <table class="tabela ${g.gracze.length === 4 ? 'czworo' : ''}"><thead><tr><th scope="col" aria-label="Numer rozdania"></th>${g.gracze.map((i) => `<th scope="col">${esc(i)}</th>`).join('')}</tr></thead>
      <tbody>${wiersze}</tbody></table>
      <p class="podpis">Zakreślone: kto grał i za ile. Dotknij rozdania, żeby je poprawić.</p>`;
  }

  function przebieg(w) {
    if (w.wiersze.filter((x) => !x.poKoncu).length < 2) return ''; // z jednego punktu nie ma wykresu
    return `<section class="wykres"><h2>Przebieg gry</h2><p class="podpis" id="odczyt" data-wlasny></p>
      <svg id="wykres" data-wlasny tabindex="0" role="img" aria-label="Wykres sum po kolejnych rozdaniach, te same liczby co w tabeli"></svg></section>`;
  }

  /** Tabela rozdzielana tabulatorami: wklejona do Excela sama trafia w kolumny. */
  function tabelaTekst(g) {
    const w = S.przelicz(g);
    const nry = numery(g);
    const naglowek = ['Nr', 'Kto grał', 'Stawka', 'Wynik', ...g.gracze.map((i) => `${i}: zmiana`), ...g.gracze.map((i) => `${i}: razem`)];
    const wiersze = g.rozdania.map((r, i) => {
      const { pozycje, sumy } = w.wiersze[i];
      if (!pozycje) return null;
      const kto = r.typ === 'korekta' ? '' : g.gracze[r.grajacy];
      const jak = r.typ === 'korekta' ? 'korekta' : r.typ === 'bomba' ? 'bomba' : pozycje[r.grajacy].ugrane ? 'ugrane' : 'nieugrane';
      return [r.typ === 'korekta' ? '' : nry[i], kto, r.typ === 'gra' ? r.stawka : '', jak, ...pozycje.map((p) => p.zmiana), ...sumy];
    }).filter(Boolean);
    return [naglowek, ...wiersze].map((wiersz) => wiersz.join('\t')).join('\n');
  }

  function wynikTekst(g) {
    const w = S.przelicz(g);
    const miejsca = klasyfikacja(w).map((i, m) => `${m + 1}. ${g.gracze[i]} ${liczba(w.sumy[i])}`);
    return [`Tysiąc, ${dataGry(g)}`, ...miejsca].join('\n');
  }

  /* ---------- Okna ---------- */

  const TYTULY = { menu: 'Menu', edycja: '', zasady: 'Gracze i zasady', historia: 'Poprzednie gry', sciaga: 'Ściąga', stos: 'Policz stos' };

  function trescOkna() {
    let tytul = TYTULY[ui.okno];
    if (ui.okno === 'edycja') {
      const nr = numery(gra())[ui.edycja.nr];
      tytul = nr === '±' ? 'Popraw korektę' : `Popraw rozdanie ${nr}`;
    }
    return `<div class="okno"><div class="naglowek"><h2 id="okno-tytul" tabindex="-1" autofocus>${tytul}</h2><button type="button" class="odnosnik" data-a="zamknij">Zamknij</button></div>
      ${{ menu: oknoMenu, edycja: oknoEdycji, zasady: oknoZasad, historia: oknoHistorii, sciaga: oknoSciagi, stos: oknoStosu }[ui.okno]()}</div>`;
  }

  function oknoMenu() {
    const mozeCzuwac = 'wakeLock' in navigator;
    return `<ul class="menu">
      <li><button type="button" data-a="nowaGra">Nowa gra</button></li>
      <li><button type="button" data-a="okno" data-v="historia">Poprzednie gry</button></li>
      <li><button type="button" data-a="okno" data-v="zasady">Gracze i zasady</button></li>
      <li><button type="button" data-a="okno" data-v="sciaga">Ściąga z punktami</button></li>
      ${mozeCzuwac ? `<li><label>Nie wygaszaj ekranu<input type="checkbox" id="czuwaj" data-z="czuwaj" ${stan.czuwaj ? 'checked' : ''}></label></li>` : ''}</ul>`;
  }

  function szkicEdycji() {
    const s = ui.edycja.szkic;
    return s.typ === 'korekta' ? s : S.zKolejka(s, s, gra().gracze.length);
  }

  function oknoEdycji() {
    const { przed, bombyPrzed } = S.przelicz(gra()).wiersze[ui.edycja.nr];
    return formularz('e', szkicEdycji(), przed, bombyPrzed, '') +
      '<div class="przyciski"><button type="button" class="odnosnik zly" data-a="usunRozdanie">Usuń ten wpis</button></div>';
  }

  function oknoZasad() {
    const g = gra();
    return `<fieldset><legend>Imiona</legend><ol class="miejsca">${g.gracze.map((imie, i) => `<li style="grid-template-columns:minmax(0,1fr)">
        <input type="text" id="gra-imie-${i}" data-z="imieWGrze" data-v="${i}" value="${esc(imie)}" maxlength="14" aria-label="Imię, miejsce ${i + 1}" autocomplete="off" spellcheck="false"></li>`).join('')}</ol></fieldset>
      <fieldset><legend>Zasady <small>Zmiana przelicza całą tę grę od początku.</small></legend>${polaZasad(g.zasady, g.gracze.length, 'gra')}</fieldset>`;
  }

  function oknoHistorii() {
    const gry = odNajnowszej('zaczeta');
    if (!gry.length) return '<p class="podpis">Tu pojawią się rozegrane gry.</p>';
    const wygrane = {};
    const pozycje = gry.map((g) => {
      const w = S.przelicz(g);
      if (w.koniec) for (const i of w.koniec.wygrani) wygrane[g.gracze[i]] = (wygrane[g.gracze[i]] || 0) + 1;
      const stanGry = w.koniec ? '' : `, ${g.rozdania.length ? 'niedokończona' : 'nierozpoczęta'}`;
      return `<li><small>${dataGry(g)}${g.id === stan.aktywna ? ', otwarta teraz' : stanGry}</small>
        <div class="wynik">${klasyfikacja(w).map((i) => `<span class="${w.koniec && w.koniec.wygrani.includes(i) ? 'naj' : ''}">${esc(g.gracze[i])} ${liczba(w.sumy[i])}</span>`).join('')}</div>
        <div class="akcje"><button type="button" class="odnosnik" data-a="otworzGre" data-v="${esc(g.id)}">Otwórz</button>
          <button type="button" class="odnosnik zly" data-a="usunGre" data-v="${esc(g.id)}">Usuń</button></div></li>`;
    }).join('');
    const ranking = Object.entries(wygrane).sort((a, b) => b[1] - a[1]).map(([imie, ile]) => `${esc(imie)} ${ile}`).join(', ');
    return `${ranking ? `<p style="margin-top:8px"><b>Wygrane:</b> ${ranking}</p>` : ''}<ul class="gry">${pozycje}</ul>`;
  }

  function oknoSciagi() {
    const g = gra();
    const z = g ? g.zasady : stan.nowa.zasady;
    const n = g ? g.gracze.length : stan.nowa.n;
    const bomba = S.wartoscBomby(z, n);
    const zaokr = { gora: 'zaokrąglone do 10 (25 to 30)', dol: 'zaokrąglone do 10 (25 to 20)', piatki: 'zaokrąglone do 5', brak: 'co do punktu' }[z.zaokraglanie];
    const punkty = [
      'Grający dopisuje dokładnie tyle, ile zadeklarował, jeśli karty z meldunkami na to starczą. Jeśli zabraknie choć punktu, tyle samo odejmuje.',
      `Obrońcy dopisują swoje karty i meldunki ${zaokr}.`,
      z.prog ? `Kto ma ${z.prog} lub więcej, punktuje już tylko wtedy, gdy sam gra.` : 'Obrońcy punktują do samego końca.',
      z.final === 'grajacy' ? 'Tysiąc może przekroczyć tylko grający. Obrońca zatrzymuje się na 990.' : 'Wygrywa każdy, kto dojdzie do 1000. Gdy zrobi to kilka osób naraz, pierwszeństwo ma grający.',
      `Bomba: grający oddaje rozdanie i nic nie traci, a pozostali dostają po ${bomba}.${z.pierwszaBombaGratis ? ' Pierwsza bomba każdego gracza jest bez kary.' : ''}`,
      n === 4 ? 'Kto siedzi na musiku, nie gra, ale dostaje 50 za każdego asa w musiku i wartość leżącego tam meldunku.' : '',
      n === 2 ? (z.musiki === 'lewa' ? 'Cztery karty z musików zabiera ten, kto wziął ostatnią lewę.' : 'Cztery karty z musików nie liczą się nikomu.') : '',
    ].filter(Boolean);
    return `<div class="sciaga">
        <div><h3>Karty</h3><dl>${[['As', 11], ['Dziesiątka', 10], ['Król', 4], ['Dama', 3], ['Walet', 2], ['Dziewiątka', 0]].map(([k, p]) => `<div><dt>${k}</dt><dd>${p}</dd></div>`).join('')}</dl></div>
        <div><h3>Meldunki</h3><dl>${KOLORY.slice().reverse().map((k) => `<div><dt><span class="${czerwony(k)}">${ikona(k)}</span>${k}</dt><dd>${S.MELDUNKI[k]}</dd></div>`).join('')}</dl>
          <p class="podpis">Wszystkie karty razem to zawsze 120.</p></div></div>
      <h3 style="margin:0 0 8px;font-size:16px">Jak liczy ta gra</h3><ul class="tresc">${punkty.map((p) => `<li>${p}</li>`).join('')}</ul>`;
  }

  function oknoStosu() {
    const g = gra();
    const szkic = ui.stosWEdycji ? szkicEdycji() : S.zKolejka(g.szkic, S.nastepni(g), g.gracze.length);
    const suma = FIGURY.reduce((s, [k, , p]) => s + (ui.stos[k] || 0) * p, 0);
    return `<p class="podpis" style="margin-top:4px">Dotykaj kart, które ktoś wziął. Dziewiątki są za zero, pomiń je.</p>
      <div class="stos">${FIGURY.map(([k, nazwa, p]) => {
        const ile = ui.stos[k] || 0;
        return `<div><button type="button" class="k ${ile ? 'jest' : ''}" data-a="stosDodaj" data-v="${k}" ${ile === 4 ? 'disabled' : ''} aria-label="Dodaj: ${nazwa}, ${p}"><b>${k}</b><span>${p}</span>${ile ? `<i>${ile}</i>` : ''}</button>
          <button type="button" class="mniej" data-a="stosOdejmij" data-v="${k}" ${ile ? '' : 'disabled'} aria-label="Odejmij: ${nazwa}, jest ${ile}">−</button></div>`;
      }).join('')}</div>
      <div class="razem"><span>Razem</span><b>${suma}</b></div>
      <p class="etykieta">Czyj to stos?</p>
      <div class="wybor">${S.aktywni(szkic, g.gracze.length).map((i) => `<button type="button" data-a="stosWpisz" data-v="${i}" data-suma="${suma}">${esc(g.gracze[i])}</button>`).join('')}</div>`;
  }

  /* ---------- Rysowanie ---------- */

  /**
   * Nakłada nowy HTML na istniejące elementy i zmienia tylko różnice.
   * Dzięki temu pole, w którym ktoś pisze, nie znika i klawiatura telefonu się nie chowa.
   */
  function dopasuj(stary, nowy) {
    if (stary.hasAttribute('data-wlasny')) return; // wykres rysuje się sam
    for (const { name, value } of [...nowy.attributes]) if (stary.getAttribute(name) !== value) stary.setAttribute(name, value);
    for (const { name } of [...stary.attributes]) if (!nowy.hasAttribute(name)) stary.removeAttribute(name);
    if (stary.nodeName === 'INPUT') {
      if (stary.type === 'checkbox' || stary.type === 'radio') stary.checked = nowy.hasAttribute('checked');
      else if (stary.value !== nowy.getAttribute('value')) stary.value = nowy.getAttribute('value') || '';
      return;
    }
    const wybrane = nowy.nodeName === 'SELECT' ? nowy.value : null;
    dopasujDzieci(stary, nowy);
    if (wybrane !== null) stary.value = wybrane;
  }

  function dopasujDzieci(stary, nowy) {
    const nowe = [...nowy.childNodes];
    nowe.forEach((n, i) => {
      const s = stary.childNodes[i];
      if (!s) stary.appendChild(n);
      else if (s.nodeName !== n.nodeName || (s.id || '') !== (n.id || '')) stary.replaceChild(n, s);
      else if (s.nodeType === Node.ELEMENT_NODE) dopasuj(s, n);
      else if (s.data !== n.data) s.data = n.data;
    });
    while (stary.childNodes.length > nowe.length) stary.lastChild.remove();
  }

  function podmien(element, html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    dopasujDzieci(element, t.content);
  }

  function rysuj() {
    podmien($('#ekran'), gra() ? ekranGry() : ekranNowej());
    const okno = $('#okno');
    if (ui.okno) {
      podmien($('#okno-tresc'), trescOkna());
      if (!okno.open) okno.showModal();
    } else if (okno.open) okno.close();
    if ($('#wykres')) {
      const g = gra();
      const liczone = S.przelicz(g).wiersze.filter((x) => !x.poKoncu);
      window.Wykres.pokaz($('#wykres'), $('#odczyt'), { gracze: g.gracze, sumy: liczone.map((x) => x.sumy), podpisy: numery(g), prog: g.zasady.prog });
    }
    const gdzie = okno.open ? okno : document.body;
    if ($('#dymek').parentNode !== gdzie) gdzie.append($('#dymek'));
    czuwanie();
  }

  /** Przewija pasek stawek tak, żeby wybrana była widoczna. */
  function pokazStawke(id) {
    const pas = $(`[data-form="${id}"] .stawki`);
    const wybrana = pas && $('[aria-pressed="true"]', pas);
    if (wybrana) pas.scrollLeft = wybrana.offsetLeft - pas.offsetLeft - (pas.clientWidth - wybrana.offsetWidth) / 2;
  }

  let znikanie = null;
  let cofnij = null;
  function dymek(tekst, jakCofnac) {
    const el = $('#dymek');
    cofnij = jakCofnac || null;
    el.innerHTML = `<span>${esc(tekst)}</span>${cofnij ? '<button type="button" data-a="cofnij">Cofnij</button>' : ''}`;
    el.className = 'widac';
    clearTimeout(znikanie);
    znikanie = setTimeout(schowajDymek, cofnij ? 9000 : 3000);
  }
  function schowajDymek() {
    clearTimeout(znikanie);
    cofnij = null;
    $('#dymek').className = '';
  }

  /* ---------- Akcje ---------- */

  const idFormularza = (el) => el.closest('[data-form]').dataset.form;

  function zmienSzkic(el, zmiana) {
    schowajDymek(); // ktoś wpisuje już co innego, a cofnięcie by to skasowało
    if (idFormularza(el) === 'e') {
      zmiana(ui.edycja.szkic);
    } else {
      zmiana(gra().szkic);
      utrwal(gra());
    }
    rysuj();
  }

  function otworzOkno(nazwa) {
    schowajDymek(); // zasłaniałby przyciski na dole okna
    ui.okno = nazwa;
    rysuj();
    $('#okno').scrollTop = 0;
  }

  const akcje = {
    okno: (v) => otworzOkno(v),
    zamknij() {
      ui.okno = ui.okno === 'stos' && ui.stosWEdycji ? 'edycja' : null;
      if (!ui.okno) ui.edycja = null;
      rysuj();
    },
    cofnij() { const f = cofnij; schowajDymek(); if (f) f(); },

    ilu(v) { stan.nowa.n = +v; if (stan.nowa.rozdaje >= +v) stan.nowa.rozdaje = 0; zapisz(); rysuj(); },
    start() {
      const f = stan.nowa;
      utworzGre(f.gracze.slice(0, f.n).map((imie, i) => imie.trim() || `Gracz ${i + 1}`), f.rozdaje, f.zasady);
      rysuj();
      window.scrollTo(0, 0);
    },
    nowaGra() {
      const g = gra();
      przygotujNowa();
      if (g && !g.rozdania.length) { delete stan.gry[g.id]; window.Chmura.usun(g.id); } // pusta gra nie zaśmieca listy
      stan.aktywna = null;
      ui.okno = null;
      zapisz();
      rysuj();
      window.scrollTo(0, 0);
    },
    rewanz() {
      const g = gra();
      utworzGre(g.gracze.slice(), S.nastepni(g).rozdaje, g.zasady);
      rysuj();
      window.scrollTo(0, 0);
    },

    typ: (v, el) => zmienSzkic(el, (s) => { s.typ = v; }),
    grajacy: (v, el) => zmienSzkic(el, (s) => { s.grajacy = +v; }),
    stawka: (v, el) => zmienSzkic(el, (s) => { s.stawka = +v; }),
    meldunek: (v, el) => zmienSzkic(el, (s) => {
      const k = el.dataset.k;
      if (s.meldunki[k] === +v) delete s.meldunki[k];
      else s.meldunki[k] = +v;
    }),
    meldunekWMusiku: (v, el) => zmienSzkic(el, (s) => {
      const k = el.dataset.k;
      s.musik.meldunek = s.musik.meldunek === k ? null : k;
      if (s.musik.meldunek && s.musik.asy > 1) s.musik.asy = 1;
    }),
    znak: (v, el) => zmienSzkic(el, (s) => {
      const minus = !naMinusie(s, +v);
      s.minus = s.minus || [];
      s.minus[+v] = minus;
      if (s.punkty[+v]) s.punkty[+v] = Math.abs(s.punkty[+v]) * (minus ? -1 : 1);
    }),

    zapisz(v, el) {
      const g = gra();
      const n = g.gracze.length;
      const wroc = migawka(g.id);
      if (idFormularza(el) === 'e') {
        g.rozdania[ui.edycja.nr] = S.naRozdanie(szkicEdycji(), g.zasady, n);
        ui.okno = null;
        ui.edycja = null;
        utrwal(g);
        rysuj();
        dymek('Poprawione, gra przeliczona', wroc);
        return;
      }
      const szkic = S.zKolejka(g.szkic, S.nastepni(g), n);
      if (S.ocen(szkic, g.zasady, n).brak) return;
      g.rozdania.push(S.naRozdanie(szkic, g.zasady, n));
      g.szkic = S.pustySzkic(n);
      const nr = numery(g).pop();
      utrwal(g);
      if (document.activeElement) document.activeElement.blur(); // chowa klawiaturę
      rysuj();
      window.scrollTo(0, 0);
      const pas = $('.stawki');
      if (pas) pas.scrollLeft = 0;
      dymek(nr === '±' ? 'Korekta zapisana' : `Rozdanie ${nr} zapisane`, wroc);
    },
    edytuj(v) {
      const g = gra();
      if (S.przelicz(g).wiersze[+v].poKoncu) return dymek('To rozdanie jest już po końcu gry i się nie liczy');
      ui.edycja = { nr: +v, szkic: S.naSzkic(g.rozdania[+v], g.zasady, g.gracze.length) };
      otworzOkno('edycja');
      pokazStawke('e');
    },
    usunRozdanie() {
      const g = gra();
      const wroc = migawka(g.id);
      g.rozdania.splice(ui.edycja.nr, 1);
      ui.okno = null;
      ui.edycja = null;
      utrwal(g);
      rysuj();
      dymek('Wpis usunięty', wroc);
    },

    otworzGre(v) { stan.aktywna = v; ui.okno = null; zapisz(); rysuj(); pokazStawke('b'); window.scrollTo(0, 0); },
    usunGre(v) {
      const g = stan.gry[v];
      const aktywna = stan.aktywna;
      delete stan.gry[v];
      if (aktywna === v) { stan.aktywna = null; ui.okno = null; }
      zapisz();
      window.Chmura.usun(v);
      rysuj();
      dymek('Gra usunięta', () => {
        stan.gry[v] = g;
        if (aktywna === v) stan.aktywna = v;
        utrwal(g);
        rysuj();
      });
    },

    stosDodaj(v) { ui.stos[v] = Math.min(4, (ui.stos[v] || 0) + 1); rysuj(); },
    stosOdejmij(v) { ui.stos[v] = Math.max(0, (ui.stos[v] || 0) - 1); rysuj(); },
    policzStos(v, el) { ui.stos = {}; ui.stosWEdycji = idFormularza(el) === 'e'; otworzOkno('stos'); },
    stosWpisz(v, el) {
      const g = gra();
      (ui.stosWEdycji ? ui.edycja.szkic : g.szkic).karty[+v] = +el.dataset.suma;
      if (!ui.stosWEdycji) utrwal(g);
      akcje.zamknij();
    },

    async kopiujTabele() { dymek((await kopiuj(tabelaTekst(gra()))) ? 'Skopiowane. Wklej do Excela lub Arkuszy' : 'Przeglądarka nie pozwoliła skopiować'); },
    async kopiujWynik() { dymek((await kopiuj(wynikTekst(gra()))) ? 'Wynik skopiowany' : 'Przeglądarka nie pozwoliła skopiować'); },
  };

  /** Zmiany w polach: z = nazwa pola, v = którego gracza lub której zasady dotyczy. */
  const pola = {
    imie(el) { stan.nowa.gracze[+el.dataset.v] = el.value; zapisz(); },
    pierwszy(el) { stan.nowa.rozdaje = +el.dataset.v; zapisz(); },
    imieWGrze(el) {
      const i = +el.dataset.v;
      gra().gracze[i] = el.value.trim() || `Gracz ${i + 1}`;
      utrwal(gra());
      podmien($('#ekran'), ekranGry()); // okna nie ruszamy, bo ktoś w nim pisze
    },
    zasada(el) {
      const klucz = el.dataset.v;
      const wartosc = el.type === 'checkbox' ? el.checked : klucz === 'prog' || klucz === 'bomba' ? +el.value : el.value;
      if (el.dataset.dla === 'nowa') { stan.nowa.zasady[klucz] = wartosc; zapisz(); }
      else { gra().zasady[klucz] = wartosc; utrwal(gra()); }
      rysuj();
    },
    rozdaje: (el) => zmienSzkic(el, (s) => { s.rozdaje = +el.value; }),
    pauza: (el) => zmienSzkic(el, (s) => { s.pauza = +el.value; }),
    asy: (el) => zmienSzkic(el, (s) => { s.musik.asy = +el.value; }),
    karty: (el) => zmienSzkic(el, (s) => {
      const cyfry = el.value.replace(/\D/g, '').slice(0, 3);
      s.karty[+el.dataset.v] = cyfry === '' ? null : +cyfry;
    }),
    korekta: (el) => zmienSzkic(el, (s) => {
      const i = +el.dataset.v;
      if (/[-−]/.test(el.value)) { s.minus = s.minus || []; s.minus[i] = true; }
      const cyfry = el.value.replace(/\D/g, '').slice(0, 4);
      s.punkty[i] = cyfry === '' ? null : +cyfry * (naMinusie(s, i) ? -1 : 1);
    }),
    czuwaj(el) { stan.czuwaj = el.checked; zapisz(); czuwanie(); },
  };

  async function kopiuj(tekst) {
    try {
      await navigator.clipboard.writeText(tekst);
      return true;
    } catch (e) {
      // Bez https (np. serwer w domowej sieci) działa tylko stara metoda.
      const pole = document.createElement('textarea');
      pole.value = tekst;
      pole.style.cssText = 'position:fixed;opacity:0';
      ($('dialog[open]') || document.body).appendChild(pole);
      pole.select();
      let udalo = false;
      try { udalo = document.execCommand('copy'); } catch (e2) { /* zostaje false */ }
      pole.remove();
      return udalo;
    }
  }

  let blokada = null;
  async function czuwanie() {
    if (!('wakeLock' in navigator)) return;
    const trzeba = stan.czuwaj && !!gra() && document.visibilityState === 'visible';
    try {
      if (trzeba && !blokada) {
        blokada = 'w toku';
        blokada = await navigator.wakeLock.request('screen');
        blokada.addEventListener('release', () => { blokada = null; });
      } else if (!trzeba && blokada && blokada.release) {
        await blokada.release();
      }
    } catch (e) {
      blokada = null; // np. oszczędzanie baterii; ekran po prostu zgaśnie jak zwykle
    }
  }

  /* ---------- Zdarzenia ---------- */

  // Po tych akcjach pod palcem jest już co innego. Drugie z podwójnych stuknięć (nawyk z Excela) wybrałoby tam
  // przypadkowego gracza albo meldunek, więc następne stuknięcie zaraz potem w to samo miejsce jest pomijane.
  const ZMIENIA_EKRAN = ['okno', 'zamknij', 'cofnij', 'start', 'nowaGra', 'rewanz', 'zapisz', 'edytuj', 'usunRozdanie',
    'otworzGre', 'usunGre', 'policzStos', 'stosWpisz'];
  let zmianaEkranu = null; // { czas, x, y }, jeśli zmieniło go ostatnie stuknięcie (klawiatura ma detail = 0)

  document.addEventListener('click', (e) => {
    ui.ruszone = true;
    const z = zmianaEkranu;
    if (z && e.detail && e.timeStamp - z.czas < 500 && Math.hypot(e.clientX - z.x, e.clientY - z.y) < 40) return e.preventDefault();
    zmianaEkranu = null;
    const tlo = e.target === $('#okno'); // dotknięcie obok okna zamyka je
    const el = tlo ? e.target : e.target.closest('[data-a]');
    if (!el || el.disabled) return;
    const akcja = tlo ? 'zamknij' : el.dataset.a;
    if (ZMIENIA_EKRAN.includes(akcja)) zmianaEkranu = { czas: e.timeStamp, x: e.clientX, y: e.clientY };
    akcje[akcja](el.dataset.v, el);
  });

  document.addEventListener('input', (e) => {
    ui.ruszone = true;
    const f = pola[e.target.dataset.z];
    if (f) f(e.target);
  });

  // Enter przeskakuje do następnego pustego pola, a na końcu na przycisk zapisu
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.nodeName !== 'INPUT' || e.target.type !== 'text') return;
    e.preventDefault();
    const formularzEl = e.target.closest('[data-form]');
    const wszystkie = [...document.querySelectorAll(formularzEl ? `[data-form="${formularzEl.dataset.form}"] input[type="text"]` : '.miejsca input[type="text"]')];
    const dalej = wszystkie.slice(wszystkie.indexOf(e.target) + 1);
    const cel = formularzEl
      ? [...dalej, ...wszystkie].find((p) => !p.value && !p.classList.contains('auto')) || $('.zapis button:not(:disabled)', formularzEl)
      : dalej[0];
    if (cel) cel.focus();
    else e.target.blur();
  });

  document.addEventListener('focusin', (e) => {
    if (e.target.nodeName === 'INPUT' && e.target.type === 'text' && e.target.value) e.target.select();
  });

  document.addEventListener('toggle', (e) => {
    if (e.target.id === 'zasady-nowej' && stan.nowa) { stan.nowa.rozwiniete = e.target.open; zapisz(); }
  }, true);

  // Esc albo „wstecz” w Androidzie. Zdarzenie przychodzi z opóźnieniem, więc okno mogło się już otworzyć na nowo.
  $('#okno').addEventListener('close', () => { if (ui.okno && !$('#okno').open) akcje.zamknij(); });

  // Druga karta przeglądarki albo telefon wybudzony po godzinie: weź najnowszy zapis
  function odswiez() {
    let tekst = null;
    try { tekst = localStorage.getItem(KLUCZ); } catch (e) { return; }
    if (!tekst || tekst === ostatniZapis) return;
    try { stan = odczytaj(tekst); } catch (e) { return; }
    ostatniZapis = tekst;
    schowajDymek(); // cofnięcie skasowałoby zmiany z drugiej karty
    ui.okno = null;
    ui.edycja = null;
    rysuj();
  }
  window.addEventListener('storage', (e) => { if (e.key === KLUCZ) odswiez(); });
  window.addEventListener('pageshow', odswiez);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { odswiez(); czuwanie(); }
  });

  /* ---------- Start ---------- */

  rysuj();
  pokazStawke('b');

  window.Chmura.polacz({
    gry: () => stan.gry,
    zapiszSlady: zapisz,
    wczytajGre(tekst) {
      try { const g = JSON.parse(tekst); return S.poprawnaGra(g) ? naprawGre(g) : null; } catch (e) { return null; }
    },
    /** Gry zmienione na innym urządzeniu. */
    przyjmij(nowsze, usuniete) {
      const poprawiany = () => ui.edycja && gra() && JSON.stringify(gra().rozdania[ui.edycja.nr]);
      const przed = poprawiany();
      const otwarta = stan.aktywna;
      if (nowsze.some((g) => g.id === stan.aktywna)) schowajDymek(); // cofnięcie skasowałoby zmiany z drugiego urządzenia
      for (const g of nowsze) stan.gry[g.id] = g;
      for (const id of usuniete) delete stan.gry[id];
      if (!stan.gry[stan.aktywna]) stan.aktywna = null;
      if (!stan.aktywna && !ui.ruszone) {
        const ostatnia = odNajnowszej('zmieniona')[0];
        if (ostatnia && !S.przelicz(ostatnia).koniec) stan.aktywna = ostatnia.id;
      }
      if (stan.aktywna !== otwarta || (ui.edycja && poprawiany() !== przed)) { ui.okno = null; ui.edycja = null; } // okno mówi już o czym innym
      zapisz();
      rysuj();
    },
  });

  // Czcionka cyfr doczytuje się w tle; bez internetu zostaje systemowa.
  const czcionka = document.createElement('link');
  czcionka.rel = 'stylesheet';
  czcionka.crossOrigin = 'anonymous'; // bez tego sw.js nie wie, czy pobranie się udało
  czcionka.href = 'https://fonts.googleapis.com/css2?family=Rokkitt:wght@600..800&display=swap';
  document.head.append(czcionka);

  // Praca bez internetu; na localhost wyłączona, żeby przy zmianach w kodzie nie podsuwała starych plików.
  if (location.protocol === 'https:' && 'serviceWorker' in navigator && !window.claude) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then((r) => r.active.postMessage('sprawdz-nowsze'))
        .catch(() => { /* bez tego też działa, tylko nie offline */ });
    });
  }
})();
