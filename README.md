# Thousand scorekeeper

Score keeper for **Tysiąc** (Thousand, 1000), the card game, played with real cards by 2, 3 or 4 people.
The interface is in Polish.

![Entering a round, the score table and the end of a game](obrazki/ekrany.png)

After each round, pick who played and for how much, type in the card points and tap the marriages. The last player's
points fill in by themselves, because the whole deck is always worth 120. The app does the rest: it settles the
declarer's bid, rounds the defenders' points, watches the 800 threshold, bombs and the end of the game, and tracks whose
deal it is. Any past round can be corrected and the whole game is recalculated.

## Running it

- **On a computer:** open `index.html`. There is nothing to install or build.
- **On a phone:** host the folder anywhere, for example on GitHub Pages (Settings → Pages → Deploy from a branch →
  `main`), open the address and add it to the home screen. From then on it works offline too.

Games are saved in the browser of that one device. On an iPhone, add the page to the home screen before the first game:
Safari may delete the data of a site you have not used for a week, while the home screen app keeps its own.

## House rules

Every family plays a little differently, so these can be changed, even in the middle of a game:

| Rule | Default | Other options |
| --- | --- | --- |
| Only the declarer scores from | 800 points | 880, 900, never |
| Rounding defenders' points | to 10, a 5 goes up | a 5 goes down, to the nearest 5, none |
| Bomb: each of the others gets | 60, or 40 with four players | 20 to 120, first bomb free |
| Who may cross 1000 | only the declarer, others stop at 990 | everyone |
| Four leftover cards with two players | go to the last trick | count for nobody |

## Code

Plain HTML, CSS and JavaScript with no dependencies. Names and comments in the code are in Polish.

| File | What it does |
| --- | --- |
| `silnik.js` | all the scoring, no access to the page |
| `app.js` | screens, saving, touch and keyboard |
| `wykres.js` | the chart of the game |
| `chmura.js` | syncs games between devices when the page runs as a claude.ai artifact, does nothing elsewhere |
| `sw.js` | offline support |
| `testy/` | scoring tests |

Run the tests with Node 20 or newer:

```bash
node --test
```

## License

[MIT](LICENSE)
