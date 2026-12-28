/* Wykres przebiegu gry: jedna kratka w pionie to 100 punktów. */
(function () {
  'use strict';

  const KRATKA = 22;
  const GORA = 12;
  const LEWO = 38;
  const NS = 'http://www.w3.org/2000/svg';

  let svg = null;
  let odczyt = null; // wiersz tekstu nad wykresem
  let dane = null; // { gracze, sumy: [[..] po każdym wpisie], podpisy, prog }
  let uklad = null;
  let wskazany = null;

  function element(nazwa, atrybuty, rodzic, tekst) {
    const e = document.createElementNS(NS, nazwa);
    for (const k of Object.keys(atrybuty)) e.setAttribute(k, atrybuty[k]);
    if (tekst != null) e.textContent = tekst;
    rodzic.append(e);
    return e;
  }

  /** Rozsuwa podpisy linii w pionie, żeby na siebie nie nachodziły. */
  function rozsun(podpisy, odstep, dol) {
    podpisy.sort((a, b) => a.y - b.y);
    for (let i = 1; i < podpisy.length; i++) podpisy[i].ty = Math.max(podpisy[i].ty, podpisy[i - 1].ty + odstep);
    let granica = dol;
    for (let i = podpisy.length - 1; i >= 0; i--) {
      podpisy[i].ty = Math.min(podpisy[i].ty, granica);
      granica = podpisy[i].ty - odstep;
    }
  }

  function rysuj() {
    const szer = svg.clientWidth;
    if (!szer) return;
    const { gracze, sumy, podpisy, prog } = dane;
    const punkty = [gracze.map(() => 0), ...sumy];
    const wszystkie = punkty.flat();
    const max = Math.ceil(Math.max(1000, ...wszystkie) / 100) * 100;
    const min = Math.floor(Math.min(0, ...wszystkie) / 100) * 100;
    const dol = GORA + ((max - min) / 100) * KRATKA;
    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${szer} ${dol + 24}`);
    svg.style.height = `${dol + 24}px`;

    // Miejsce na imiona po prawej mierzymy naprawdę, bo „Małgorzata” to nie „Ola”
    const miara = element('text', {}, svg);
    const najszersze = Math.max(...gracze.map((g) => { miara.textContent = g; return miara.getComputedTextLength(); }));
    miara.remove();
    const prawo = szer - Math.min(najszersze + 26, szer * 0.4);

    const ostatni = punkty.length - 1;
    const x = (i) => LEWO + ((prawo - LEWO) * i) / ostatni;
    const y = (s) => GORA + ((max - s) / 100) * KRATKA;
    uklad = { x, y, dol, ostatni, punkty };

    // Przy krótkiej grze podpisane jest każde rozdanie, przy dłuższej co piąte, przy bardzo długiej co dziesiąte
    const co = ostatni <= 8 ? 1 : ostatni <= 40 ? 5 : 10;
    for (let i = 1; i <= ostatni; i++) {
      const nr = podpisy[i - 1];
      if (co > 1 && (nr === '±' || nr % co)) continue;
      element('path', { d: `M${x(i)} ${GORA}V${dol}`, stroke: 'var(--kratka)', 'stroke-width': 1 }, svg);
      element('text', { x: x(i), y: dol + 17, 'text-anchor': 'middle', class: 'os' }, svg, nr);
    }
    for (let s = min; s <= max; s += 100) {
      element('path', { d: `M${LEWO} ${y(s)}H${prawo}`, stroke: s === 0 ? 'var(--szary)' : 'var(--kratka)', 'stroke-width': 1 }, svg);
      if (s % 500 === 0) element('text', { x: LEWO - 6, y: y(s) + 4, 'text-anchor': 'end', class: 'os' }, svg, s < 0 ? `−${-s}` : s);
    }
    if (prog) {
      element('path', { d: `M${LEWO} ${y(prog)}H${prawo}`, stroke: 'var(--szary)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }, svg);
      element('text', { x: LEWO + 6, y: y(prog) - 5, class: 'os' }, svg, `próg ${prog}`);
    }

    const konce = gracze.map((g, k) => ({ g, k, y: y(punkty[ostatni][k]), ty: y(punkty[ostatni][k]) }));
    rozsun(konce, 17, dol);
    for (const { g, k, y: ky, ty } of konce) {
      element('path', {
        d: 'M' + punkty.map((p, i) => `${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join('L'),
        fill: 'none', stroke: `var(--s${k})`, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
      }, svg);
      // Kreska w kolorze linii przy samym imieniu: przy równych wynikach kropki się zasłaniają
      element('path', { d: `M${prawo + 5} ${ky}L${prawo + 10} ${ty}h8`, stroke: `var(--s${k})`, 'stroke-width': 2, fill: 'none', 'stroke-linejoin': 'round' }, svg);
      const t = element('text', { x: prawo + 23, y: ty + 4.5 }, svg, g);
      let skrot = g;
      while (skrot.length > 2 && prawo + 23 + t.getComputedTextLength() > szer) { skrot = skrot.slice(0, -1).trim(); t.textContent = skrot + '…'; }
    }
    for (const { k, y: ky } of konce) element('circle', { cx: prawo, cy: ky, r: 5, fill: `var(--s${k})`, stroke: 'var(--papier)', 'stroke-width': 2 }, svg);

    element('g', { id: 'wskaznik' }, svg);

    // Miejsce na najdłuższy odczyt od razu, żeby wykres nie skakał pod palcem
    const teraz = wskazany != null && wskazany <= ostatni ? wskazany : null;
    odczyt.style.minHeight = '';
    pokaz(ostatni);
    const wysoki = odczyt.offsetHeight;
    pokaz(null);
    odczyt.style.minHeight = `${Math.max(wysoki, odczyt.offsetHeight)}px`;
    if (teraz != null) pokaz(teraz);
  }

  /** Pionowa kreska i wyniki wszystkich po wskazanym wpisie. */
  function pokaz(i) {
    wskazany = i;
    const g = svg.querySelector('#wskaznik');
    if (!g) return;
    g.replaceChildren();
    odczyt.replaceChildren();
    if (i == null) {
      odczyt.textContent = 'Dotknij wykresu, żeby zobaczyć wyniki po każdym rozdaniu.';
      return;
    }
    const { x, y, dol, punkty } = uklad;
    element('path', { d: `M${x(i)} ${GORA}V${dol}`, stroke: 'var(--tusz)', 'stroke-width': 1 }, g);
    punkty[i].forEach((s, k) => element('circle', { cx: x(i), cy: y(s), r: 5, fill: `var(--s${k})`, stroke: 'var(--papier)', 'stroke-width': 2 }, g));
    const podpis = i === 0 ? 'Na początku' : dane.podpisy[i - 1] === '±' ? 'Po korekcie' : `Po rozdaniu ${dane.podpisy[i - 1]}`;
    odczyt.append(podpis + ': ');
    dane.gracze.forEach((imie, k) => {
      const kreska = document.createElement('i');
      kreska.style.background = `var(--s${k})`;
      const wynik = document.createElement('b');
      wynik.textContent = punkty[i][k] < 0 ? `−${-punkty[i][k]}` : punkty[i][k];
      const osoba = document.createElement('span');
      osoba.append(kreska, wynik, ' ' + imie);
      odczyt.append(osoba);
    });
  }

  function najblizszy(e) {
    const p = svg.getBoundingClientRect();
    const ile = ((e.clientX - p.left - LEWO) / (uklad.x(uklad.ostatni) - LEWO)) * uklad.ostatni;
    return Math.max(0, Math.min(uklad.ostatni, Math.round(ile)));
  }

  const obserwator = 'ResizeObserver' in window ? new ResizeObserver(() => { if (svg && svg.isConnected) rysuj(); }) : null;

  function podlacz(nowySvg, nowyOdczyt) {
    if (obserwator && svg) obserwator.unobserve(svg);
    svg = nowySvg;
    odczyt = nowyOdczyt;
    wskazany = null;
    svg.addEventListener('pointerdown', (e) => pokaz(najblizszy(e)));
    svg.addEventListener('pointermove', (e) => pokaz(najblizszy(e)));
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') pokaz(null); });
    svg.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const start = wskazany == null ? uklad.ostatni + 1 : wskazany;
      pokaz(Math.max(0, Math.min(uklad.ostatni, start + (e.key === 'ArrowLeft' ? -1 : 1))));
    });
    if (obserwator) obserwator.observe(svg);
  }

  window.Wykres = {
    pokaz(nowySvg, nowyOdczyt, noweDane) {
      dane = noweDane;
      if (nowySvg !== svg) podlacz(nowySvg, nowyOdczyt);
      rysuj();
    },
  };
})();
