# Learn Scale

Aplikacja webowa do nauki dźwięków na gryfie gitary i na innych instrumentach. Strona gra dźwięk, Ty grasz go na instrumencie, a aplikacja nasłuchuje przez mikrofon. Podpowiada strzałką, czy zagrać wyżej, czy niżej, a kolor strzałki pokazuje odległość: czerwony to daleko, żółty średnio, zielony blisko. Gdy trafisz, pole podświetla się na zielono i aplikacja przechodzi do następnego dźwięku.

## Tryby losowania

Losowanie odbywa się bez powtórzeń: każda pozycja wypada raz, potem pula się resetuje.

1. 12 dźwięków
2. Tonacje durowe (15)
3. Tonacje molowe (15)
4. Durowe i molowe (30)
5. Dur + moll harmoniczny + moll melodyczny (45)
6. Własny wybór tonacji

Gdy wypadnie tonacja, aplikacja podaje jej 7 dźwięków w losowej kolejności, każdy raz.

## Ustawienia

- **Instrument:** gitara akustyczna, klasyczna, elektryczna, basowa, pianino, skrzypce, wiolonczela, flet.
- **Notacja:** polska (B, H) albo angielska (B♭, B).
- **Pisownia znaków chromatycznych:** mieszana, same krzyżyki albo same bemole.
- **Oktawa:** dokładna wysokość albo dowolna oktawa.
- **Struny** (gitary, bas, skrzypce, wiolonczela): możesz ćwiczyć tylko na wybranych strunach, jednej lub kilku. Dźwięki są losowane od pustej struny do 12. progu. Przy niepełnym wyborze aplikacja podpowiada, na której strunie szukać.
- **Pomiń:** przycisk obok play (albo klawisz N lub →) przechodzi do następnego dźwięku, np. gdy mikrofon nie łapie dźwięku. Pominięcie liczy się jako próba bez trafienia.
- **Limit czasu:** dowolna liczba sekund na znalezienie dźwięku. Po upływie czasu aplikacja przechodzi do następnego dźwięku, a wynik liczy się jako trafienia/próby (np. 1/2). Czas nie płynie w trakcie odtwarzania wzorca.

Wysokości podawane są jako dźwięki brzmiące w notacji naukowej (C4 to środkowe C). Gitara i bas brzmią o oktawę niżej, niż się je zapisuje w nutach.

## Uruchomienie

Projekt to statyczne pliki, bez kroku budowania. Mikrofon działa tylko przez HTTPS albo na `localhost`.

```bash
python3 -m http.server 8000   # potem http://localhost:8000
```

**GitHub Pages:** wejdź w Settings → Pages → Source: *Deploy from a branch*, wybierz `main` i `/ (root)`.

Najlepiej grać na słuchawkach albo przy cichszym głośniku. W trakcie odtwarzania wzorca aplikacja nie nasłuchuje.

## Credits

- Sample instrumentów: [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments), autor Nicholaus P. Brosowsky. Sample na licencji [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), kod na licencji MIT. Sample są ładowane z hostingu projektu (nbrosowsky.github.io).
- Silnik audio: [Tone.js](https://tonejs.github.io/) (MIT).
- Detekcja wysokości: algorytm YIN (de Cheveigné & Kawahara, 2002), własna implementacja w `js/pitch.js`.
