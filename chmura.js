/*
 * Kopia gier w bazie artefaktu Claude: przeżywa wyczyszczenie przeglądarki i jest na wszystkich
 * urządzeniach właściciela. Poza claude.ai nie ma window.claude i ten plik nic nie robi.
 *
 * Każda gra to osobny dokument w prywatnym folderze użytkownika. gra.slad to lista wersji (czasów zmiany),
 * z których ta gra powstała. Po niej widać, czy cudza wersja jest nowsza od naszej, czy powstała obok niej.
 */
(function () {
  'use strict';

  // Przy tych błędach ponawianie nic nie da
  const TRWALE = ['invalid_argument', 'quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error'];
  const DLUGOSC_SLADU = 80;

  const doWyslania = new Map(); // id gry -> null (wyślij) albo czas usunięcia
  let wDrodze = null; // id gry właśnie wysyłanej
  let zbior = null;
  let odebranoCalosc = false; // przed pierwszą odpowiedzią bazy nic nie wysyłamy
  let aplikacja = null;
  let zegar = null;

  function dopiszSlad(gra, wersje) {
    gra.slad = [...new Set([...gra.slad, ...wersje])].slice(-DLUGOSC_SLADU);
  }

  function zaplanuj(ms) {
    if (!zbior || !odebranoCalosc) return;
    clearTimeout(zegar);
    zegar = setTimeout(wyslij, ms);
  }

  async function wyslij() {
    if (wDrodze) return;
    while (zbior && doWyslania.size) {
      const [id, usunieta] = doWyslania.entries().next().value;
      doWyslania.delete(id);
      const gra = aplikacja.gry()[id];
      if (gra) dopiszSlad(gra, [gra.zmieniona]);
      const dokument = gra ? { zmieniona: gra.zmieniona, dane: JSON.stringify(gra) }
        : usunieta ? { zmieniona: usunieta, usunieta: true } : null;
      if (!dokument) continue;
      wDrodze = id;
      try {
        await zbior.doc(id).set(dokument);
      } catch (e) {
        if (e && TRWALE.includes(e.code)) { zbior = null; return; } // np. brak prawa zapisu; zostaje pamięć przeglądarki
        if (!doWyslania.has(id)) doWyslania.set(id, usunieta);
        zaplanuj(8000);
        return;
      } finally {
        wDrodze = null;
      }
    }
    aplikacja.zapiszSlady();
  }

  /** Przy zmianach zrobionych niezależnie na dwóch urządzeniach oba muszą wybrać to samo: grę, w której jest więcej rozdań. */
  function lepsza(a, b) {
    return (a.rozdania.length - b.rozdania.length || a.zmieniona - b.zmieniona) > 0;
  }

  function odebrano(migawka) {
    const lokalne = aplikacja.gry();
    const przyjete = [];
    const usuniete = [];
    const wBazie = new Set();
    for (const d of migawka.docs) {
      const id = d.id;
      const { zmieniona, dane, usunieta } = d.data();
      const moja = lokalne[id];
      const czeka = doWyslania.has(id) || wDrodze === id;
      wBazie.add(id);

      if (usunieta) {
        if (!moja) continue;
        if (czeka || !moja.slad.includes(moja.zmieniona)) doWyslania.set(id, null); // tu ją jeszcze zmieniano, więc zostaje
        else usuniete.push(id);
        continue;
      }
      if (moja && moja.zmieniona === zmieniona) { dopiszSlad(moja, [zmieniona]); continue; }
      if (moja && moja.slad.includes(zmieniona)) { // baza ma starszą wersję naszej gry
        if (wDrodze !== id) doWyslania.set(id, null);
        continue;
      }
      const gra = aplikacja.wczytajGre(dane);
      if (!gra) continue;
      if (!moja) {
        if (!czeka) przyjete.push(gra); // czeka = właśnie ją tu usunięto
      } else if (gra.slad.includes(moja.zmieniona) || lepsza(gra, moja)) {
        doWyslania.delete(id);
        przyjete.push(gra);
      } else {
        dopiszSlad(moja, gra.slad);
        doWyslania.set(id, null);
      }
    }
    if (!migawka.metadata.fromCache) {
      odebranoCalosc = true;
      for (const id of Object.keys(lokalne)) if (!wBazie.has(id)) doWyslania.set(id, null);
    }
    if (przyjete.length || usuniete.length) aplikacja.przyjmij(przyjete, usuniete);
    if (doWyslania.size) zaplanuj(500);
  }

  window.Chmura = {
    async polacz(app) {
      aplikacja = app;
      if (!window.claude || !window.claude.use) return;
      try {
        const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
        const id = db && user && (await user.id());
        if (!id) return;
        zbior = db.collection('data/users/' + id);
        zbior.onSnapshot(odebrano, () => { zbior = null; });
      } catch (e) {
        zbior = null; // zostaje zapis w przeglądarce
      }
    },
    dziala: () => !!zbior,
    zmiana(id) { doWyslania.set(id, null); zaplanuj(900); },
    usun(id) { doWyslania.set(id, Date.now()); zaplanuj(200); },
  };
})();
