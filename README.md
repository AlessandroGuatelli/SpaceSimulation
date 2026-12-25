# SpaceSimulation

Simulatore spaziale che gira nel browser.

**Per usarlo:** scarica `dist/simulatore-spaziale.html` e aprilo con un doppio clic. Non serve internet né installare nulla.

## Cosa c'è

- **Vola**: pilota un'astronave nel Sistema Solare (scala compressa), con autopilota e atterraggio sui mondi solidi.
- **Esplora**: genera un pianeta o scegline uno vero, scendi e cammina in 3D tra piante e animali; avvicinati per scoprire le specie.
- **Osserva**: Sistema Solare dal 1800 al 2050, gravità a N corpi, collisioni, limite di Roche, buchi neri, creazione di corpi (sotto "Strumenti avanzati").
- **Razzi** (in 2D) e **Galassie**.

Le mappe dei pianeti sono immagini reali: vedi [CREDITS.md](CREDITS.md).

## Pubblicazione

Ogni modifica che arriva su `main` viene provata e pubblicata su GitHub Pages da `.github/workflows/pages.yml`.
Va attivato una volta sola in Settings → Pages → Source: **GitHub Actions**.

## Limiti

- Le dimensioni dei corpi sono ingrandite per renderli visibili (cursore "Ingrandimento").
- Le posizioni dei pianeti usano gli elementi orbitali medi del JPL; le lune di Giove e Saturno hanno fasi inventate; ISS e Voyager sono approssimate.
- La galassia è generata a caso e la collisione ignora l'attrazione tra le singole stelle.
- Andando indietro nel tempo le collisioni non si ricompongono.
- Il modello di razzi e rientro è semplificato e in 2D.
- Terreni, piante e animali sono costruiti dal computer: non sono fotorealistici.
- Nel volo le distanze e le dimensioni sono compresse.

## Sviluppo

```sh
npm install
npm test       # verifica la fisica
npm run build  # rigenera dist/
```
