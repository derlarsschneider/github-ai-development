# Requirements Engineer splittet große Issues selbst (Schalter `allow_split`)

## Ziel und Warum

Heute schlägt der Requirements Engineer (RE) über der Größenschwelle (mehr als 10 Akzeptanzkriterien oder mehr als 2 Schichten mit neuer Logik) nur einen Split vor; die Teile legt der Mensch von Hand an. Mit dem neuen Schalter splittet der RE selbst, ohne Rückfrage, und die Teile laufen nacheinander von allein. Das spart Kopierarbeit und vermeidet Developer-Läufe, die am Turn-Limit abbrechen (Issue 39 in TeamWorkTime).

- **Ziele:** Split ohne Rückfrage, Teile werden angelegt und nach dem Merge des Vorgängers automatisch gestartet.
- **Nicht-Ziele:** Parallele oder verzweigte Teile; GitHub-Abhängigkeiten („blocked by“, Sub-Issues).
- **Anti-Ziele:** Doppelt angelegte Issues bei einem erneuten Lauf; ein Teil startet, bevor sein Vorgänger gemerged ist; der Split umgeht die Freigabe der Anforderungen.

## Ansätze

- **A. Jeder Teil kennt seinen Nachfolger** (gewählt): Verweis auf den nächsten Teil im Issue; beim Schließen mit `completed` startet der Orchestrator den Nachfolger. Wenig Code, Zustand bleibt im Issue wie bisher.
- B. Nur das Ursprungsissue hält die Liste: beim Schließen eines Teils muss erst der Ursprung gesucht werden; mehr Fehlerquellen ohne Gewinn.
- C. GitHub-Abhängigkeiten: in der Oberfläche sichtbar, erlaubt Verzweigungen, aber neuere API, mehr Aufrufe; die bisherigen Splits waren linear.

Vom Menschen entschieden: Split ohne Rückfrage (statt Vorschlag mit Freigabe), Start der Teile als Kette (statt von Hand oder sofort parallel), Ansatz A.

## Design

**Schalter:** Input `allow_split` an `run` (Standard `'false'`), als `AI_ALLOW_SPLIT` an `prompt` und `finish`. Ohne Schalter bleibt alles wie heute (Vorschlag in der Freigabe-Anfrage).

**Prompt (nur `requirements`, nur mit Schalter):** Ein Zusatz ersetzt in Schritt 4 den Vorschlag: Über der Schwelle kürzt der RE die Anforderungen dieses Issues auf Teil 1 und meldet die weiteren Teile in `.ai-result.json` als `"split": [{ "title": "...", "body": "..." }]`, in Bauordnung. Der `body` enthält Umfang, Abhängigkeiten und den Verweis auf das Ursprungsissue, in der Issue-Sprache. Er legt keine Issues selbst an. Die Freigabe-Anfrage nennt den Split als erledigt (Teile mit Titel) statt als Vorschlag. Kein Split, wenn das Issue schon gesplittet wurde (Zustand hat `next` oder `splitDone`).

**Ergebnis (`result.mjs`):** `split` nur bei Phase `requirements` und Status `done` übernehmen; jedes Element braucht nicht-leere Strings `title` und `body`, sonst wird `split` verworfen (Log-Warnung).

**Anlegen (`finish`):** Bei `split` und eingeschaltetem Schalter legt der Orchestrator die Teile in umgekehrter Reihenfolge an, damit jeder den schon bekannten Nachfolger eintragen kann: Teil n zuerst ohne Nachfolger, Teil n−1 mit `<!-- ai-split next=<Nummer von n> -->` usw. Hatte das Issue schon einen Nachfolger (ein Teil wird erneut gesplittet), bekommt der letzte neue Teil diesen alten Nachfolger: die Kette wird eingefügt, nicht ersetzt. Das Ursprungsissue speichert `next` (erster neuer Teil) und `splitDone: true` im Zustand. Nach jedem angelegten Issue wird der Zustand gespeichert (`splitCreated`), damit ein abgebrochener Lauf beim nächsten Mal nichts doppelt anlegt. Danach ein Kommentar (Marker, Englisch wie andere Orchestrator-Kommentare) mit der Liste der neuen Issues und der Reihenfolge. Die neuen Issues bekommen kein Label.

**Initialisierung:** `init` übernimmt einen `ai-split next=`-Vermerk aus dem Issue-Text in den Zustand (`next`), damit Agenten-Edits am Text ihn nicht verlieren.

**Kette (`route`):** Neues Ereignis `issues.closed`. Nur bei `state_reason == 'completed'` und vorhandenem `next` (Zustand, sonst Vermerk im Text) wird `ai-development` am Nachfolger gesetzt, wenn er offen ist und das Label noch nicht hat. Kein Agentenlauf (`run=false`). Bei `not_planned` passiert nichts (Log).

**Bug-Flow:** Wer splittet, bekommt nie die übersprungene Freigabe (`skip_bug_approval`); sobald der Bug-Flow (PR #20) gemerged ist, gilt „you propose no split“ sinngemäß auch für „you split“.

**Workflow:** In `templates/workflows/ai-development.yml` und in TeamWorkTime `issues.types: [labeled, closed]` und `allow_split: 'true'`; `run-name` bekommt einen Fall für `closed` („Chain“). README: Abschnitt zum Schalter.

**Tests:** prompt (Zusatz nur mit Schalter), result (Validierung von `split`), finish (Reihenfolge, Einfügen in bestehende Kette, kein doppeltes Anlegen nach Abbruch), route (`closed` mit `completed`/`not_planned`, ohne `next`), actions (Input durchgereicht).

## Dem Builder überlassen

Genaue Formulierung des Prompt-Zusatzes, Namen der Hilfsfunktionen, ob `closed` im `route`-Schritt oder in `run` behandelt wird (es läuft kein Agent, also eher `route`).

## Meine Entscheidungen (zum Prüfen)

- Freigabe von Teil 1 per `/approve` bleibt; jeder spätere Teil durchläuft den normalen Zyklus mit eigener Freigabe.
- Der Orchestrator legt die Issues an, nicht der Agent.
- Neue Teile starten automatisch nacheinander: Teil 2 nach dem Merge des Ursprungsissues, jeder weitere nach dem Merge seines Vorgängers. Bis dahin tragen sie kein Label. Ein erneut zu großer Teil darf wieder splitten (Kette wird eingefügt).
- Basis ist `main`, nicht der offene Bug-Flow-Branch.
