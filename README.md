# FC Career Tracker

Śledzenie wyników i zawodników w trybie kariery EA FC / FIFA. Działa w przeglądarce, offline, bez instalacji.

## Start

1. Wpisz swoich zawodników w **`players.js`** (format i lista pozycji są w komentarzu na górze pliku) – albo pomiń ten krok i dodawaj ich w zakładce **Kadra**.
2. Otwórz **`index.html`** dwuklikiem (najlepiej w Chrome lub Edge).
3. Kadra wczyta się sama przy pierwszym uruchomieniu. Jeśli dopiszesz kogoś do `players.js` później, kliknij **Kadra → Wczytaj z players.js** (doda tylko nowych).

## Po każdym meczu – zakładka „Dodaj mecz”

1. Sezon, rywal, rozgrywki (Liga / Liga Mistrzów / Puchar / Towarzyski), dom/wyjazd, wynik, ewentualnie dogrywka.
2. Statystyki drużyny (opcjonalne): posiadanie, xG obu drużyn, strzały.
3. Kliknij 11 zawodników wyjściowego składu (albo **Skład z ostatniego meczu**).
4. Zmiany: kto schodzi, kto wchodzi, minuta (Enter dodaje zmianę). Minuty na boisku liczą się same, także po czerwonej kartce (zaznacz CK i wpisz minutę).
5. Dla każdego, kto grał: gole, asysty, kartki, xG (domyślnie 0) i ocena z gry, np. `7,3` (przecinek albo kropka).
6. **Zapisz mecz**. Formularz zapisuje się na bieżąco – zamknięcie karty niczego nie gubi.

Każdy mecz otworzysz, poprawisz albo usuniesz w zakładce **Historia**.

## Co liczy aplikacja

Wszystko filtrujesz sezonem i rozgrywkami (np. „Oficjalne” = bez towarzyskich).

- **Pulpit** – punkty na mecz, bilans Z-R-P, bramki, czyste konta, posiadanie, xG; serie; wykres formy (średnia punktów z 5 meczów), średnia ocena zespołu, gole a xG (narastająco) w ataku i obronie; podział na rozgrywki oraz dom/wyjazd; liderzy; „Jedenastka sezonu” 4-3-3; kto jest w formie, a kto bez formy; rekordy; bilans z każdym rywalem.
- **Zawodnicy** – tabela z sortowaniem: mecze, minuty, % możliwych minut, gole, asysty, G/90, G+A/90, xG, gole − xG, średnia ocena, forma (wykresik ostatnich 10 ocen), czyste konta, MVP, kartki. Nad tabelą **mapa kadry**: % minut a średnia ocena – widać, kto jest filarem, a kto zasługuje na więcej gry. Kliknięcie zawodnika otwiera jego kartę z wykresami ocen, minut, goli i xG oraz wpływem na wyniki (punkty, gdy zaczyna mecz i gdy nie zaczyna).

Jak liczone są mniej oczywiste wskaźniki:

- **Wartość dla klubu (0–100)**: 55% średnia ocena (5,0 → 0, 9,0 → 100), 25% odsetek minut, 20% „liczby” względem pozycji (G+A/90; obrońcy i bramkarze także za czyste konta). Pojawia się od 90 minut.
- **% minut**: minuty zawodnika / minuty możliwe od jego pierwszego występu w wybranym zakresie.
- **Forma**: średnia z 5 ostatnich ocen; strzałka pokazuje różnicę względem średniej zawodnika.
- **MVP**: najwyższa ocena w meczu. **Czyste konto**: zero straconych i co najmniej 60 minut na boisku.
- **Czas gry a rola**: minuty w ostatnich 10 meczach o punkty względem roli (Kluczowy ok. 70%+, Ważny 50%+, Rotacyjny 30%+, Sporadyczny i Perspektywiczny 10%+). Progi są szacunkowe – gra ich nie podaje; zmienisz je w `logic.js` (`ROLE_MIN`).

## Gdzie są dane

W pamięci przeglądarki (localStorage) na tym komputerze. Wyczyszczenie danych przeglądarki, zmiana przeglądarki albo (w części przeglądarek) przeniesienie folderu oznacza start od zera, dlatego:

- **Kadra → Eksportuj kopię** zapisuje plik `.json`; **Importuj kopię** go wczytuje (np. w innej przeglądarce lub na innym komputerze).
- Gdy uzbiera się 5 meczów bez kopii, aplikacja przypomina o eksporcie.

## Pliki

| Plik | Co zawiera |
|------|------------|
| `index.html` | strona aplikacji |
| `players.js` | Twoja kadra startowa |
| `logic.js` | obliczenia: minuty, statystyki, wartość, forma |
| `app.js` | interfejs, formularz, wykresy |
| `style.css` | wygląd |
| `test.js` | test obliczeń: `node test.js` |
