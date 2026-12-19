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

## Import z zapisu gry (FC 24 na PC)

Zamiast przepisywać mecz: zapisz karierę w grze, kliknij **Wczytaj z zapisu gry** (zakładka „Dodaj mecz” albo „Kadra”) i wskaż najnowszy plik `ManagerCareer…` z folderu `Dokumenty\FC 24\settings`. Gra nie jest modyfikowana, plik jest tylko czytany w przeglądarce.

- **Wczyta się samo:** data, rywal, wynik, rozgrywki, skład, zmiany, minuty, gole i oceny. Mecze, które już masz, nie zdublują się ani nie zostaną nadpisane.
- **Asysty i kartki** gra trzyma tylko jako sumy sezonu. Import przypisze je do meczu, gdy wynika to z różnicy względem poprzedniego importu; w pozostałych przypadkach powie, które mecze uzupełnić.
- **Posiadanie, strzały i xG** – nie ma ich w zapisie, wpisujesz je przez „Edytuj”.
- Składy i oceny są w zapisie tylko dla **5 ostatnich meczów w każdych rozgrywkach**, więc importuj regularnie, najlepiej po każdym meczu.
- Okno importu pokazuje też różnice między Twoimi wpisami a grą.

## Czytnik statystyk z ekranu (FC 24 na PC, polska wersja)

Wszystkie statystyki meczu i zawodników bez przepisywania:

1. Przed wejściem w statystyki uruchom **`czytnik.cmd`** (dwuklik) i wróć do gry.
2. Po meczu przejdź przez zakładki **statystyk meczu** i **Analizy występu** swoich zawodników. Nie przewijaj list w dół. Działają dwa sposoby naraz:
   - **sam** – zatrzymaj się na ekranie około sekundy; krótki dźwięk oznacza odczytany ekran,
   - **na klawisz F9** – zrzut robi się od razu, z wyższym dźwiękiem, i możesz iść dalej. Niski, długi dźwięk: na zrzucie nie widać statystyk. Inny klawisz: `czytnik.cmd -Klawisz F8`.
3. **Zapisz karierę** w grze.
4. Otwórz `index.html`. Na górze pojawi się odczytany mecz i lista zawodników z brakującymi zakładkami. Kliknij **Zapisz mecz**.

Aplikacja sama pobierze z zapisu gry skład, minuty i gole, dopisze statystyki z ekranów, a potem **skasuje zrzuty**. Kasowany jest tylko folder `zrzuty`. Komuś brakuje zakładki? Wróć w grze na ten ekran, także po zapisaniu meczu, i kliknij „Zapisz mecz” jeszcze raz – brakujące dane się dopiszą. Ekran, którego liczby się nie zgadzają, zostaje i jest wypisany do powtórki. Gdy zamkniesz czytnik przed zapisaniem meczu, zrzuty wrócą po ponownym uruchomieniu.

- **Przy pierwszym zczytaniu** zawodnika zapisuje się też jego twarz z gry i OVR, a przy nieznanym rywalu jego herb.
- **Zakładka Wydarzenia** daje oś czasu meczu oraz dokładne pary i minuty zmian.
- **W oknie meczu:** pełne statystyki obu drużyn, mapy posiadania, strzałów i odbiorów; przycisk **Szczegóły** przy zawodniku.
- **W karcie zawodnika:** sumy i skuteczność z wielu meczów oraz wspólna mapa ustawiania się.
- Mapki są przybliżone: przy kilku strzałach z tego samego miejsca punktów bywa mniej niż strzałów. Liczby w tabelach są dokładne.
- Gotowe zrzuty (np. ze Steama) wczytasz poleceniem `powershell -ExecutionPolicy Bypass -File czytnik.ps1 -Zrodlo "folder ze zrzutami"`; oryginały zostają.

Czytnik tylko patrzy na ekran: niczego nie klika i nie zagląda do pamięci gry. Rozmawia wyłącznie z aplikacją na tym komputerze.

## Herby i czcionki

Herby leżą w folderze `herby/` (tylko lokalnie, git go pomija, bo to znaki zastrzeżone). Brakujący herb dodasz sam: wrzuć PNG do folderu i dopisz wiersz w `herby/herby.js`. Czcionki Rajdhani i Barlow są w `fonts/` na licencji OFL.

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
