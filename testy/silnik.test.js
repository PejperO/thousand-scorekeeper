// Uruchomienie: node --test
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../silnik.js');

const A = 0, B = 1, C = 2, D = 3;

function gra(n, rozdania, zasady = {}) {
  return {
    gracze: ['Ania', 'Bartek', 'Celina', 'Darek'].slice(0, n),
    pierwszyRozdaje: 0,
    zasady: { ...S.domyslneZasady(), ...zasady },
    rozdania,
  };
}

/** Rozdanie dla 2–3 osób. karty: null = wylicz resztę. */
function r(grajacy, stawka, karty, meldunki = {}, zasady = {}) {
  const n = karty.length;
  const szkic = { ...S.pustySzkic(n), rozdaje: 0, grajacy, stawka, karty, meldunki };
  return S.naRozdanie(szkic, { ...S.domyslneZasady(), ...zasady }, n);
}

/** Rozdanie we czworo. */
function r4(pauza, grajacy, stawka, karty, meldunki = {}, asy = 0, meldunekWMusiku = null) {
  const szkic = {
    ...S.pustySzkic(4), rozdaje: pauza, pauza, grajacy, stawka, karty, meldunki,
    musik: { asy, meldunek: meldunekWMusiku },
  };
  return S.naRozdanie(szkic, S.domyslneZasady(), 4);
}

const bomba = (grajacy, pauza = null) => ({ typ: 'bomba', rozdaje: 0, pauza, grajacy });
const korekta = (...punkty) => ({ typ: 'korekta', punkty });
const sumy = (g) => S.przelicz(g).sumy;
const zmiany = (g, nr = 0) => S.przelicz(g).wiersze[nr].pozycje.map((p) => p.zmiana);

describe('grający', () => {
  test('ugrana: dostaje stawkę, a nie to, co naprawdę wziął', () => {
    // Przykład z opisu zasad: 85 w kartach + pik 40 = 125 na 120; obrońcy 22 i 13
    assert.deepEqual(sumy(gra(3, [r(A, 120, [null, 22, 13], { pik: A })])), [120, 20, 10]);
  });
  test('nieugrana: traci całą stawkę', () => {
    assert.deepEqual(sumy(gra(3, [r(A, 120, [null, 30, 15], { pik: A })])), [-120, 30, 20]);
  });
  test('równo ze stawką to ugrana, punkt mniej to nieugrana', () => {
    assert.equal(sumy(gra(3, [r(A, 100, [100, 20, null])]))[A], 100);
    assert.equal(sumy(gra(3, [r(A, 100, [99, 21, null])]))[A], -100);
  });
  test('jego punktów się nie zaokrągla: 147 na 150 przegrywa', () => {
    assert.equal(sumy(gra(3, [r(A, 150, [47, null, 40], { kier: A })]))[A], -150);
  });
  test('kilka meldunków się sumuje', () => {
    assert.equal(sumy(gra(3, [r(B, 300, [0, null, 0], { kier: B, karo: B })]))[B], 300);
    assert.equal(sumy(gra(3, [r(B, 310, [0, null, 0], { kier: B, karo: B })]))[B], -310);
  });
  test('cudzy meldunek mu nie pomaga', () => {
    assert.deepEqual(sumy(gra(3, [r(A, 120, [null, 20, 10], { kier: B })])), [-120, 120, 10]);
  });
});

describe('obrońcy i zaokrąglanie', () => {
  const przypadki = {
    gora: { 0: 0, 4: 0, 5: 10, 14: 10, 15: 20, 24: 20, 25: 30, 26: 30 },
    dol: { 0: 0, 4: 0, 5: 0, 6: 10, 15: 10, 24: 20, 25: 20, 26: 30 },
    piatki: { 0: 0, 2: 0, 3: 5, 7: 5, 8: 10, 42: 40, 43: 45, 47: 45, 48: 50 },
    brak: { 0: 0, 13: 13, 27: 27 },
  };
  for (const [sposob, pary] of Object.entries(przypadki)) {
    test(`zaokrąglanie "${sposob}"`, () => {
      for (const [ile, wynik] of Object.entries(pary)) {
        assert.equal(sumy(gra(3, [r(A, 100, [null, +ile, 0])], { zaokraglanie: sposob }))[B], wynik, `${ile}`);
      }
    });
  }
  test('zaokrągla się sumę kart i meldunków', () => {
    assert.equal(sumy(gra(3, [r(A, 100, [null, 25, 0], { pik: B })]))[B], 70);
  });
});

describe('uzupełnianie do 120', () => {
  const z = S.domyslneZasady();
  const u = (karty, zasady = z) => S.uzupelnij({ ...S.pustySzkic(karty.length), karty }, zasady, karty.length);
  test('wylicza trzecią osobę, kimkolwiek jest', () => {
    assert.deepEqual(u([null, 34, 21]), { karty: [65, 34, 21], auto: 0, suma: 120, brakuje: 0 });
    assert.deepEqual(u([65, 34, null]).karty, [65, 34, 21]);
  });
  test('zero to też wynik, a nie puste pole', () => {
    assert.deepEqual(u([null, 0, 0]).karty, [120, 0, 0]);
  });
  test('dwie puste osoby: nic nie zgaduje', () => {
    assert.equal(u([null, 34, null]).brakuje, 2);
  });
  test('ponad 120: nie wylicza liczby ujemnej', () => {
    const w = u([null, 80, 60]);
    assert.equal(w.auto, null);
    assert.equal(w.brakuje, 1);
  });
  test('we dwoje bez liczenia musików nie da się wyliczyć reszty', () => {
    assert.equal(u([null, 40]).karty[0], 80);
    assert.equal(u([null, 40], { ...z, musiki: 'nikt' }).brakuje, 1);
  });
});

describe('próg 800', () => {
  test('od 800 obrońca nic nie dostaje, przy 790 jeszcze tak', () => {
    const g = (start) => gra(3, [korekta(0, start, 0), r(A, 100, [null, 40, 0], { kier: A })]);
    assert.equal(sumy(g(800))[B], 800);
    assert.equal(sumy(g(790))[B], 830);
  });
  test('grający punktuje dalej normalnie', () => {
    assert.equal(sumy(gra(3, [korekta(850, 0, 0), r(A, 100, [100, 10, null])]))[A], 950);
  });
  test('po nieugranej spada poniżej progu i znów punktuje w obronie', () => {
    const g = gra(3, [korekta(820, 0, 0), r(A, 120, [50, 40, null]), r(B, 100, [30, null, 0], { kier: B })]);
    assert.deepEqual(S.przelicz(g).wiersze.map((w) => w.sumy[A]), [820, 700, 730]);
  });
  test('inne progi i gra bez progu', () => {
    const g = (prog) => sumy(gra(3, [korekta(0, 850, 0), r(A, 100, [null, 40, 0], { kier: A })], { prog }))[B];
    assert.equal(g(800), 850);
    assert.equal(g(880), 890);
    assert.equal(g(900), 890);
    assert.equal(g(0), 890);
  });
});

describe('bomba', () => {
  test('grający nic nie traci, pozostali po 60', () => {
    assert.deepEqual(sumy(gra(3, [bomba(A)])), [0, 60, 60]);
    assert.deepEqual(sumy(gra(2, [bomba(B)])), [60, 0]);
  });
  test('we czworo po 40, także dla siedzącego na musiku', () => {
    assert.deepEqual(sumy(gra(4, [bomba(B, A)])), [40, 0, 40, 40]);
  });
  test('własna wartość bomby', () => {
    assert.deepEqual(sumy(gra(4, [bomba(B, A)], { bomba: 60 })), [60, 0, 60, 60]);
  });
  test('kto ma 800, nie dostaje punktów za bombę', () => {
    assert.deepEqual(sumy(gra(3, [korekta(0, 800, 100), bomba(A)])), [0, 800, 160]);
  });
  test('pierwsza bez kary liczy się osobno dla każdego gracza', () => {
    const g = gra(3, [bomba(A), bomba(B), bomba(A)], { pierwszaBombaGratis: true });
    assert.deepEqual(S.przelicz(g).wiersze.map((w) => w.sumy), [[0, 0, 0], [0, 0, 0], [0, 60, 60]]);
    assert.deepEqual(S.przelicz(g).bomby, [2, 1, 0]);
  });
});

describe('we czworo: musik', () => {
  test('50 za asa i wartość meldunku', () => {
    assert.deepEqual(sumy(gra(4, [r4(A, B, 100, [null, null, 10, 10], {}, 2)])), [100, 100, 10, 10]);
    assert.deepEqual(sumy(gra(4, [r4(A, B, 100, [null, null, 10, 10], {}, 1, 'kier')])), [150, 100, 10, 10]);
  });
  test('ten sam meldunek może policzyć i musik, i grający, który go potem wziął', () => {
    assert.deepEqual(sumy(gra(4, [r4(A, B, 200, [null, 100, 10, null], { kier: B }, 0, 'kier')])), [100, 200, 10, 10]);
  });
  test('od 800 punkty z musiku też się nie liczą', () => {
    assert.equal(sumy(gra(4, [korekta(800, 0, 0, 0), r4(A, B, 100, [null, null, 10, 10], {}, 3)]))[A], 800);
  });
  test('120 dzieli się tylko między grającą trójkę', () => {
    assert.deepEqual(r4(C, A, 100, [null, 30, null, 20]).karty, [70, 30, null, 20]);
  });
});

describe('koniec gry', () => {
  test('grający przekracza 1000 i wygrywa', () => {
    const w = S.przelicz(gra(3, [korekta(900, 0, 0), r(A, 100, [100, 10, null])]));
    assert.deepEqual(w.koniec, { nr: 1, wygrani: [A] });
  });
  test('bez zaokrąglania obrońca też staje równo na 990, ile by nie ugrał', () => {
    for (const ugral of [5, 6, 14, 15, 20]) {
      const w = S.przelicz(gra(3, [korekta(0, 985, 0), r(A, 100, [null, ugral, 0])], { prog: 0, zaokraglanie: 'brak' }));
      assert.equal(w.sumy[B], 990, `ugrał ${ugral}`);
    }
    assert.equal(S.przelicz(gra(3, [korekta(0, 985, 0), r(A, 100, [null, 4, 0])], { prog: 0, zaokraglanie: 'brak' })).sumy[B], 989);
  });

  test('obrońca zatrzymuje się na 990, gdy tysiąc przekracza tylko grający', () => {
    const w = S.przelicz(gra(3, [korekta(0, 790, 0), r(A, 100, [null, 30, 0], { kier: B, karo: B })]));
    assert.equal(w.sumy[B], 990);
    assert.equal(w.koniec, null);
  });
  test('z regułą "każdy" obrońca wygrywa', () => {
    const w = S.przelicz(gra(3, [korekta(0, 790, 0), r(A, 100, [null, 30, 0], { kier: B, karo: B })], { final: 'kazdy' }));
    assert.equal(w.sumy[B], 1000);
    assert.deepEqual(w.koniec.wygrani, [B]);
  });
  test('gdy 1000 przekracza kilka osób, wygrywa grający, choćby miał mniej', () => {
    const w = S.przelicz(gra(3, [korekta(900, 990, 0), r(A, 100, [100, 20, null])], { final: 'kazdy', prog: 0 }));
    assert.deepEqual(w.sumy, [1000, 1010, 0]);
    assert.deepEqual(w.koniec.wygrani, [A]);
  });
  test('bez grającego wygrywa wyższy wynik, a przy równym jest remis', () => {
    const g = (b, c) => S.przelicz(gra(3, [korekta(0, b, c), r(A, 100, [80, 20, null])], { final: 'kazdy', prog: 0 })).koniec.wygrani;
    assert.deepEqual(g(990, 980), [B]);
    assert.deepEqual(g(980, 980), [B, C]);
  });
  test('rozdania po końcu gry się nie liczą, a po poprawce wracają', () => {
    const g = gra(3, [korekta(900, 0, 0), r(A, 100, [100, 10, null]), r(B, 100, [0, null, 0])]);
    const w = S.przelicz(g);
    assert.deepEqual(w.sumy, [1000, 10, 10]);
    assert.equal(w.wiersze[2].poKoncu, true);
    g.rozdania[0] = korekta(500, 0, 0);
    assert.deepEqual(sumy(g), [600, 110, 10]);
  });
  test('najniższa stawka dająca wygraną', () => {
    const pary = { 840: 160, 900: 100, 990: 100, 805: 200, '-100': 1100 };
    for (const [suma, ile] of Object.entries(pary)) assert.equal(S.stawkaDoWygranej(+suma), ile);
  });
});

describe('poprawianie wstecz', () => {
  test('zmiana starego rozdania przelicza próg w późniejszych', () => {
    const g = gra(3, [korekta(0, 790, 0), r(A, 100, [null, 40, 0], { kier: A })]);
    assert.equal(sumy(g)[B], 830);
    g.rozdania[0] = korekta(0, 800, 0);
    assert.equal(sumy(g)[B], 800);
  });
  test('zapis i powrót do szkicu nic nie gubi', () => {
    const z = S.domyslneZasady();
    const rozdanie = r(B, 130, [34, null, 21], { kier: B, pik: A });
    const szkic = S.naSzkic(rozdanie, z, 3);
    assert.deepEqual(szkic.karty, [34, null, 21]);
    assert.deepEqual(S.naRozdanie(szkic, z, 3), rozdanie);
  });
});

describe('kolejka rozdających', () => {
  test('rozdaje następny po lewej, 100 ma osoba za rozdającym', () => {
    for (const n of [2, 3]) {
      const g = gra(n, []);
      for (let i = 0; i < 7; i++) {
        const k = S.nastepni(g);
        assert.deepEqual(k, { rozdaje: i % n, pauza: null });
        assert.equal(S.zaczyna(k.rozdaje, k.pauza, n), (i + 1) % n);
        g.rozdania.push({ ...bomba((i + 1) % n), rozdaje: k.rozdaje });
      }
    }
  });
  test('we czworo rozdający siedzi na musiku', () => {
    const g = gra(4, [{ typ: 'bomba', rozdaje: 3, pauza: 3, grajacy: 1 }]);
    assert.deepEqual(S.nastepni(g), { rozdaje: 0, pauza: 0 });
    assert.equal(S.zaczyna(0, 0, 4), 1);
  });
  test('we czworo można siedzieć na musiku inaczej i kolejka to pamięta', () => {
    const g = gra(4, [{ typ: 'bomba', rozdaje: 0, pauza: 1, grajacy: 2 }]);
    assert.deepEqual(S.nastepni(g), { rozdaje: 1, pauza: 2 });
    assert.equal(S.zaczyna(1, 2, 4), 3);
  });
  test('korekta nie przesuwa kolejki', () => {
    const g = gra(3, [bomba(A), korekta(10, 0, 0)]);
    assert.equal(S.nastepni(g).rozdaje, 1);
  });
  test('ręczna zmiana rozdającego przesuwa też musik i czyści grającego, który tam trafił', () => {
    const szkic = { ...S.pustySzkic(4), rozdaje: 2, grajacy: 2, karty: [1, 2, 3, null], meldunki: { kier: 2, pik: 0 } };
    const w = S.zKolejka(szkic, { rozdaje: 0, pauza: 0 }, 4);
    assert.equal(w.pauza, 2);
    assert.equal(w.grajacy, null);
    assert.deepEqual(w.karty, [1, 2, null, null]);
    assert.deepEqual(w.meldunki, { pik: 0 });
  });
});

describe('ocena szkicu', () => {
  const z = S.domyslneZasady();
  const o = (zmiany, n = 3, zasady = z) => S.ocen({ ...S.pustySzkic(n), rozdaje: 0, ...zmiany }, zasady, n);
  test('mówi, czego brakuje', () => {
    assert.equal(o({ karty: [null, 10, 10] }).brak, 'grajacy');
    assert.equal(o({ grajacy: A, karty: [null, 10, null] }).brak, 'karty');
    assert.equal(o({ grajacy: A, karty: [null, 10, 10] }).brak, null);
    assert.equal(o({ typ: 'bomba' }).brak, 'grajacy');
    assert.equal(o({ typ: 'korekta' }).brak, 'korekta');
    assert.equal(o({ typ: 'korekta', punkty: [null, -20, null] }).brak, null);
  });
  test('wyłapuje złą sumę kart', () => {
    assert.deepEqual(o({ grajacy: A, karty: [60, 34, 23] }), { brak: null, zaDuzo: [], zgodne: false, suma: 117 });
    assert.equal(o({ grajacy: A, karty: [60, 34, 26] }).zgodne, true);
    assert.equal(o({ grajacy: A, karty: [null, 80, 60] }).zgodne, false);
  });
  test('ktoś wpisał karty razem z meldunkiem', () => {
    const w = o({ grajacy: A, karty: [165, 0, 0] });
    assert.deepEqual(w.zaDuzo, [A]);
    assert.equal(w.brak, 'karty');
  });
  test('we dwoje bez musików wystarczy nie przekroczyć 120', () => {
    const zz = { ...z, musiki: 'nikt' };
    assert.equal(o({ grajacy: A, karty: [60, 40] }, 2, zz).zgodne, true);
    assert.equal(o({ grajacy: A, karty: [60, 70] }, 2, zz).zgodne, false);
  });
});

describe('kontrola zapisu', () => {
  test('przyjmuje prawdziwe gry, odrzuca uszkodzone', () => {
    const dobra = gra(3, [r(A, 120, [null, 22, 13], { pik: A }), bomba(B), korekta(-10, 0, 5)]);
    assert.equal(S.poprawnaGra(JSON.parse(JSON.stringify(dobra))), true);
    assert.equal(S.poprawnaGra(gra(4, [r4(A, B, 100, [null, null, 10, 10], {}, 1, 'kier')])), true);
    const zepsuj = (f) => { const g = JSON.parse(JSON.stringify(dobra)); f(g); return S.poprawnaGra(g); };
    assert.equal(S.poprawnaGra(null), false);
    assert.equal(zepsuj((g) => { g.gracze = ['Ania']; }), false);
    assert.equal(zepsuj((g) => { g.rozdania[0].grajacy = 7; }), false);
    assert.equal(zepsuj((g) => { g.rozdania[0].karty = [1, 2]; }), false);
    assert.equal(zepsuj((g) => { g.rozdania[2].punkty = ['x', 0, 0]; }), false);
    assert.equal(zepsuj((g) => { delete g.zasady; }), false);
    assert.equal(zepsuj((g) => { g.zasady.bomba = '<b>'; }), false);
  });
  test('przyjmuje prawdziwe szkice, odrzuca uszkodzone', () => {
    for (const n of [2, 3, 4]) assert.equal(S.poprawnySzkic(JSON.parse(JSON.stringify(S.pustySzkic(n))), n), true);
    const pelny = { ...S.pustySzkic(4), rozdaje: A, pauza: A, grajacy: B, stawka: 130, karty: [null, 5, null, 7], meldunki: { kier: B }, musik: { asy: 1, meldunek: 'pik' } };
    assert.equal(S.poprawnySzkic(pelny, 4), true);
    assert.equal(S.poprawnySzkic(pelny, 3), false);
    assert.equal(S.poprawnySzkic(null, 3), false);
    assert.equal(S.poprawnySzkic({ ...pelny, stawka: '<b>' }, 4), false);
    assert.equal(S.poprawnySzkic({ ...pelny, karty: [null, '"', null, 7] }, 4), false);
    assert.equal(S.poprawnySzkic({ ...pelny, meldunki: { dzwonek: B } }, 4), false);
    assert.equal(S.poprawnySzkic({ ...pelny, musik: { asy: 0, meldunek: 'x' } }, 4), false);
  });
});
