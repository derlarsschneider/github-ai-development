# Auswertungen und Forschungsergebnisse

Hier liegen Auswertungen darüber, wie gut der KI-Entwicklungsablauf in echten Projekten funktioniert. Sie sind die **Entscheidungsgrundlage für Änderungen am Workflow**: Wer eine Rolle, eine Phase oder eine Regel ändert, verweist im PR auf die Auswertung, die die Änderung begründet. Nach der Änderung zeigt eine spätere Auswertung, ob sie gewirkt hat.

## Index

| Datum | Auswertung | Projekt | Workflow-Version | Zeitraum | Folge-Issues |
|---|---|---|---|---|---|
| 2026-11-30 | [Agenten-Retrospektive TeamWorkTime](2026-11-30-teamworktime-agenten-retrospektive.md) | TeamWorkTime | v1 (ohne Security-Phase) | 22.–30.11.2026, 15 KI-PRs | #7–#13, TeamWorkTime#59–#67 |

## Regeln

- **Eine Datei pro Auswertung**: `JJJJ-MM-TT-<projekt>-<thema>.md`. Neue Zeile oben im Index.
- **Belege statt Eindruck**: Jede Aussage nennt ihre Quelle, also PR- oder Issue-Nummer, Workflow-Lauf oder Datei auf `main`. Zahlen geben an, wie sie ermittelt wurden. Was nur Einschätzung ist (z. B. Noten), ist als solche markiert.
- **Unveränderlich nach dem Merge**: Eine Auswertung wird nicht nachträglich umgeschrieben. Korrekturen kommen als Nachtrag am Ende mit Datum. Der Stand der Folge-Issues wird in der nächsten Auswertung erhoben, nicht in der alten.
- **Vergleichbar bleiben**: Die Kennzahlen unten werden in jeder Auswertung erhoben, damit sich Workflow-Versionen vergleichen lassen.
- **Vom Befund zur Änderung**: Jede Empfehlung endet als Issue in diesem Repository (Workflow) oder im ausgewerteten Projekt (Code). Die Auswertung verlinkt die Issues.

## Standard-Kennzahlen

| Kennzahl | Erhebung |
|---|---|
| KI-PRs, gemergt | `gh pr list --state all`, Branches `ai/issue-*` |
| Agenten-Läufe je Rolle, Dauer | `gh run list --workflow ai-development.yml`, Rolle aus `run-name` |
| Fehlgeschlagene Läufe (`ai:failed`) und Ursache | Issue-Kommentare „AI Development stopped“ |
| Rückläufer an den Developer (Tester / Reviewer / Security) | Status `tests_failed` / `changes_requested` im AI-Block bzw. Iterationszähler |
| Required / optional (/ follow-up) Findings je Review | Review-Kommentare |
| PRs, in denen der Tester eigene Tests ergänzt hat | Commits `test:` des Testers |
| Anteil Testcode | Zeilen in Testverzeichnissen / Zeilen ohne Lockfiles und Gerüst |
| Fehler nach dem Merge und wer sie fand | Fix-PRs und -Commits auf `main` nach KI-Merges |
| Review-Hinweise, die auf `main` noch offen sind | Stichprobe im Code |
| Freigaben ohne Änderung (`/approve` ohne Feedback) | Issue-Kommentare |
| Zeit von PR-Eröffnung bis Merge (Median) | `createdAt` / `mergedAt` |

## Vorlage

```markdown
# <Titel, der den Hauptbefund nennt>

| | |
|---|---|
| Datum | JJJJ-MM-TT |
| Projekt | <Repository> |
| Workflow-Version | <Tag der Actions, z. B. v2> |
| Zeitraum / Umfang | <von–bis, Anzahl Issues/PRs> |
| Datenbasis | <Befehle, Läufe, Code-Stand> |
| Bezug | <frühere Auswertung, die geprüfte Änderung> |

## Kernaussage
## Kennzahlen
## Befunde je Rolle
## Fehler und wer sie gefunden hat
## Offene Hinweise
## Fragen und Antworten
## Empfehlungen und Folge-Issues
## Grenzen der Auswertung
```
