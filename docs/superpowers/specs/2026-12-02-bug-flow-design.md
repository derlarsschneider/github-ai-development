# Bug-Ablauf (#11)

Status: freigegeben am 2026-12-02.

## Warum

Bugs laufen heute wie Features oder als Hand-PR am Ablauf vorbei. Ein behobener Bug soll nicht unbemerkt zurückkommen, und Fixes sollen durch Test und Review laufen und in der Auswertung sichtbar sein.

## Ansätze

1. **Zusatzprompts je Rolle, angehängt bei Label `bug`** (gewählt): Feature-Läufe bleiben unverändert.
2. Bedingungen in den Rollenprompts: verlängern jeden Feature-Lauf.
3. Eigene Bug-Rollen: duplizieren die Prompts.

## Design

- **Erkennung:** `bug` wird aus den Labels des auslösenden Events gelesen, also vor dem Agentenlauf. Ein Agent kann den Ablauf nicht selbst umschalten. Das Label gilt pro Lauf.
- **Requirements Engineer:** Reproduktion, erwartetes Verhalten, tatsächliches Verhalten und Version/Umgebung ersetzen die vier Mindestkriterien. Fehlendes wird mit Vorschlägen erfragt. Das Kriterium „Regressionstest vorhanden, der ohne Fix fehlschlägt“ ist immer dabei.
- **Developer:** Regressionstest zuerst, rot gesehen (außer ein Teil des Fixes liegt schon auf dem Branch), nötigenfalls mit Stubs, als `test: reproduce …` committet und gepusht, dann der Fix. Schlägt der Test ohne Fix nicht fehl oder ist kein Test möglich: `needs_clarification`.
- **Tester:** Der Nachweis (rot auf Basis oder Test-Commit wegen des gemeldeten Fehlers, grün mit Fix) ist Pflicht, sonst `tests_failed`. Ausnahme: Ein Mensch hat entschieden, dass kein automatisierter Test nötig ist (sonst Endlosschleife).
- **Freigabe:** Input `skip_bug_approval` an `run` (Standard `false`). Sie entfällt nur bei `bug`, eingeschaltetem Input und `reproductionComplete: true` (echtes Boolean) vom Requirements Engineer. Er meldet das nur ohne Annahmen, ohne Split-Vorschlag und ohne Feedback. Nach Feedback (`revised` im Zustand) oder wenn `bug` inzwischen entfernt wurde, verweigert auch der Workflow das Überspringen.
- **Vorlage:** `templates/ISSUE_TEMPLATE/bug.yml`, setzt nur `bug`. `ai-development` setzt weiterhin ein Mensch.

## Nicht-Ziele

Keine neue Phase, keine Änderung an Reviewer und Security Reviewer, keine Konfigurationsdatei im Projekt.
