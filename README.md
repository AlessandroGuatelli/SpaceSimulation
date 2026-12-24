# SpaceSimulation

Simulatore spaziale che gira nel browser.

**Per usarlo:** scarica `dist/simulatore-spaziale.html` e aprilo con un doppio clic. Non serve internet né installare nulla.

## Cosa c'è

- **Spazio**: Sistema Solare in 3D dal 1800 al 2050, gravità a N corpi, collisioni, limite di Roche, comete, cinture di asteroidi, sonde Voyager e ISS.
- **Scenari**: Giove stella, due soli, buco nero con lente gravitazionale, nascita dei pianeti, spazio vuoto.
- **Sandbox**: crea pianeti, stelle, stelle di neutroni e buchi neri; cambia massa e velocità; fai invecchiare le stelle fino alla supernova.
- **Astronave**: manovre orbitali con previsione della rotta e sette missioni.
- **Galassie**: spirale esplorabile con sistemi planetari generati, e collisione tra due galassie.
- **Razzi**: costruzione a stadi, decollo, orbita, rientro e allunaggio.
- **Pianeti**: generatore con gravità, clima, atmosfera e acqua; flora e fauna ipotetiche che si adattano alle condizioni.

## Pubblicazione

Ogni modifica che arriva su `main` viene provata e pubblicata su GitHub Pages da `.github/workflows/pages.yml`.
Va attivato una volta sola in Settings → Pages → Source: **GitHub Actions**.

## Limiti

- Le dimensioni dei corpi sono ingrandite per renderli visibili (cursore "Ingrandimento").
- Le posizioni dei pianeti usano gli elementi orbitali medi del JPL; le lune di Giove e Saturno hanno fasi inventate; ISS e Voyager sono approssimate.
- La galassia è generata a caso e la collisione ignora l'attrazione tra le singole stelle.
- Andando indietro nel tempo le collisioni non si ricompongono.
- Il modello di razzi e rientro è semplificato e in 2D.

## Sviluppo

```sh
npm install
npm test       # verifica la fisica
npm run build  # rigenera dist/
```
