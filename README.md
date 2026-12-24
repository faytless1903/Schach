# Schachcoach

Schach lernen im Browser: Gegner mit einstellbarem Rating, Live-Bewertung, Zug-Einstufungen, Musterzüge, Analyse und Training aus eigenen Fehlern. Alles rechnet auf dem Gerät, ohne KI-Dienst.

- Start: `index.html` über GitHub Pages, kein Build nötig
- Speicher: Supabase, Tabelle aus `supabase/setup.sql`, Zugangsdaten in `config.js`
- Neue Version: in `sw.js` die Nummer `V` erhöhen

## Lizenzen

Dieses Projekt steht unter der GPL v3 (siehe `LICENSE`). Enthalten sind Stockfish.js (GPL v3, https://github.com/niklasf/stockfish.js; `engine/stockfish-wasm.js` enthält zusätzlich die eingebettete WASM-Datei), chess.js (BSD-2), Taktikaufgaben und Eröffnungsliste von Lichess (CC0, Auszug über github.com/jupiutrera/open-chess) und Figurensätze: mpchess von Maxime Chupin (GPL v3), Celtic von Maurizio Monge (MIT), Cburnett von Colin M.L. Burnett (GPL v2+), Merida von Armando Hernandez Marroquin (GPL v2+), RhosGFX (CC0). Modern, Staunton, Holz und Rund sind umgefärbt.
