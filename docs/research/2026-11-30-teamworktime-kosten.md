# 16 Issues haben 25,71 USD gekostet, im Mittel 1,61 USD pro Issue

| | |
|---|---|
| Datum | 2026-11-30 |
| Projekt | [derlarsschneider/TeamWorkTime](https://github.com/derlarsschneider/TeamWorkTime) |
| Workflow-Version | v1, für #40 v2 (mit Security-Phase) |
| Zeitraum / Umfang | 22.–30.11.2026: 16 Issues, 75 Agent-Läufe |
| Datenbasis | 75 Workflow-Artefakte `claude-output-<phase>-<run>` mit `claude-output.json` (`total_cost_usd`, `duration_ms`, `duration_api_ms`, `num_turns`, `usage`); Zuordnung zu Issue und Rolle über `gh run list`; Runner-Zeit über `GET actions/runs/<id>/timing` |
| Bezug | [Agenten-Retrospektive](2026-11-30-teamworktime-agenten-retrospektive.md) vom selben Tag |

> **Schreibweise:** Issue-Nummern ohne Repository (#40) beziehen sich auf TeamWorkTime, außer sie sind ausdrücklich als Issue dieses Repositorys gekennzeichnet.

## Kernaussage

Der Developer verursacht mehr als die Hälfte der Kosten, und nur seine Kosten wachsen mit der Größe des Issues. Requirements Engineer, Tester und Reviewer kosten zusammen rund 0,65 USD pro Issue, fast unabhängig vom Umfang. Der teuerste Einzelposten war vermeidbar: Der am Turn-Limit abgebrochene Developer-Lauf bei #39 kostete 2,30 USD ohne Ergebnis.

**Wichtig:** Alle Beträge sind **API-Listenpreise** (`costBasis: list`), wie Claude Code sie meldet. Der Workflow nutzt einen Abo-Token (`CLAUDE_CODE_OAUTH_TOKEN`). Tatsächlich bezahlt wird das Abo, die Läufe belasten dessen Nutzungslimits. Die Zahlen zeigen, was derselbe Ablauf mit einem API-Key kosten würde.

## Kennzahlen

| Kennzahl | Wert |
|---|---|
| Gesamtkosten | **25,71 USD** |
| Pro Issue | Mittel **1,61 USD**, Median 1,34 USD, Spanne 0,73–4,42 USD |
| Pro Issue ohne Störung (je ein Lauf pro Rolle) | 0,73–1,90 USD, typisch 1,30 USD |
| Pro Agent-Lauf | 0,34 USD |
| Pro Turn | 0,016 USD (1.650 Turns) |
| Agent-Laufzeit | 3,35 h, davon 1,65 h Wartezeit auf die API |
| Pro Stunde Agent-Laufzeit | **7,68 USD** |
| Pro Kalendertag / aktivem Tag | 2,86 USD / 4,29 USD (6 aktive von 9 Tagen) |
| Hochrechnung auf 30 Tage bei gleichem Tempo | ≈ 85 USD |
| Pro 1.000 gemergte Zeilen (Code + Tests) | 2,50 USD (10.301 Zeilen) |
| Pro Test im Bestand | ≈ 0,05 USD (134 Flutter + 351 pgTAP vor #40) |
| GitHub Actions | 382 Runner-Minuten, „billable 0“ (privates Repo, Inklusivkontingent) |
| Modell | alle Rollen `claude-sonnet-5-5` |
| Tokens | 47,2 Mio. Eingabe, davon 94 % Cache-Lesezugriffe, 2,9 Mio. Cache-Schreiben; 0,97 Mio. Ausgabe |

## Kosten je Rolle

| Rolle | Läufe | Kosten | Anteil | Ø pro Lauf | Median | Spanne | Laufzeit | Turns | USD pro Stunde |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Requirements Engineer | 17 | 3,32 $ | 12,9 % | 0,20 $ | 0,19 $ | 0,11–0,27 $ | 15,2 min | 203 | 13,09 |
| Developer | 21 | 14,04 $ | 54,6 % | 0,67 $ | 0,56 $ | 0,12–2,30 $ | 114,8 min | 835 | 7,34 |
| Tester | 18 | 4,39 $ | 17,1 % | 0,24 $ | 0,25 $ | 0,13–0,32 $ | 39,3 min | 317 | 6,72 |
| Reviewer | 17 | 3,56 $ | 13,9 % | 0,21 $ | 0,21 $ | 0,11–0,30 $ | 28,1 min | 272 | 7,61 |
| Security Reviewer | 2 | 0,39 $ | 1,5 % | 0,19 $ | 0,19 $ | 0,19–0,20 $ | 3,4 min | 23 | 6,84 |
| **Gesamt** | **75** | **25,71 $** | 100 % | 0,34 $ | | | 200,8 min | 1.650 | 7,68 |

- **Developer = variable Kosten.** Seine Kosten pro erfolgreichem Lauf reichen von 0,26 bis 1,58 USD, je nach Umfang.
- **RE, Tester, Reviewer = Fixkosten.** Die Spannen sind eng, zusammen ≈ 0,65 USD pro Issue, egal ob es 70 oder 1.900 Zeilen hat.
- **Der Requirements Engineer hat den höchsten Stundensatz** (13 USD/h): Er liest viel Kontext in kurzer Zeit.

## Kosten je Issue

In Bearbeitungsreihenfolge. Beträge in USD.

| Issue | Thema | Läufe | Laufzeit | RE | Dev | Test | Review | Security | **Summe** | $ / 1k Zeilen |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| #1 | Projektgerüst | 4 | 4,6 min | 0,13 | 0,28 | 0,19 | 0,14 | – | **0,73** | 2,40 |
| #3 | Timer-Logik | 4 | 5,1 min | 0,17 | 0,35 | 0,24 | 0,16 | – | **0,92** | 1,85 |
| #5 | Timer-Oberfläche | 4 | 8,2 min | 0,21 | 0,56 | 0,21 | 0,21 | – | **1,19** | 2,08 |
| #8 | Neues Design | 5 | 5,4 min | 0,24 | 0,28 | 0,13 | 0,11 | – | **0,76** | 2,33 |
| #10 | Lokale Speicherung | 4 | 9,9 min | 0,19 | 0,56 | 0,25 | 0,20 | – | **1,21** | 2,67 |
| #11 | Mandanten, Rollen, RLS | 4 | 13,0 min | 0,18 | 0,65 | 0,32 | 0,14 | – | **1,29** | 2,54 |
| #28 | DB-Rollout-Workflow | 4 | 10,5 min | 0,19 | 0,26 | 0,21 | 0,20 | – | **0,86** | 12,29 |
| #29 | Supabase-Anbindung | 4 | 11,5 min | 0,18 | 0,37 | 0,29 | 0,18 | – | **1,02** | 3,20 |
| #30 | Login, Passwort-Reset | 4 | 10,2 min | 0,22 | 0,76 | 0,20 | 0,22 | – | **1,40** | 1,63 |
| #14 | Kunden, Projekte | 4 | 11,1 min | 0,27 | 0,78 | 0,23 | 0,23 | – | **1,51** | 2,73 |
| #16 | Spike E-Rechnung | 6 | 11,0 min | 0,18 | 0,77 | 0,25 | 0,21 | – | **1,41** | 5,28 |
| #39 | Zeitabschnitte Backend | 5 | 38,7 min | 0,27 | 2,92 | 0,25 | 0,27 | – | **3,71** | 6,72 |
| #51 | Upload offline-first | 4 | 10,6 min | 0,21 | 1,09 | 0,23 | 0,27 | – | **1,80** | 1,32 |
| #52 | Download, Projektliste | 4 | 12,1 min | 0,23 | 1,14 | 0,25 | 0,28 | – | **1,90** | 2,06 |
| #15 | Änderungsanträge | 4 | 9,6 min | 0,21 | 0,78 | 0,31 | 0,28 | – | **1,58** | 2,00 |
| #40 | Manipulationsschutz | 11 | 29,0 min | 0,25 | 2,48 | 0,83 | 0,46 | 0,39 | **4,41** | 2,27 |
| | **Summe** | **75** | **200,8 min** | **3,32** | **14,04** | **4,39** | **3,56** | **0,39** | **25,71** | **2,50** |

Rundungsdifferenzen von ±0,01 USD gegenüber den Einzelläufen sind möglich.

- 13 von 16 Issues lagen unter 2 USD.
- Ausreißer: #39 (Abbruch am Turn-Limit) und #40 (zwei Nacharbeitsrunden nach Tester-Rückläufer und Security-Finding).
- #28 hat den höchsten Preis pro Zeile, weil die Fixkosten der Prüfrollen auf nur 70 Zeilen fallen.

## Kosten über die Zeit

| Tag | 22.11. | 23.11. | 24.–25.11. | 26.11. | 27.11. | 28.11. | 29.11. | 30.11. |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Kosten | 2,84 $ | 1,97 $ | 0 | 1,29 $ | 0 | 8,76 $ | 4,85 $ | 5,99 $ |
| kumuliert | 2,84 $ | 4,81 $ | 4,81 $ | 6,10 $ | 6,10 $ | 14,86 $ | 19,71 $ | 25,71 $ |

- Der teuerste Tag war der 28.11. mit fünf Issues, darunter der Abbruch bei #39.
- Die Kosten pro Issue steigen: Die ersten fünf Issues kosteten im Mittel 0,96 USD, die letzten fünf 2,68 USD. Treiber ist der Developer, weil Codebasis und Issues wachsen und #39 und #40 Störungen hatten.

## Vermeidbare Kosten und Nacharbeit

| Posten | Issue | Kosten | Bewertung |
|---|---|---:|---|
| Developer-Lauf am Turn-Limit abgebrochen (`error_max_turns`), 30 min, kein Ergebnis | #39 | 2,30 $ | vermeidbar: Issue zu groß, erst danach geteilt |
| Developer zweimal blockiert (kein Netz, Shell-Variablen gesperrt) | #16 | 0,26 $ | vermeidbar durch vorab bereitgestellte Werkzeuge |
| **Ohne Ergebnis** | | **2,56 $** | **10 % der Gesamtkosten** |
| Nacharbeit nach Tester-Rückläufer und Security-Finding (Developer 0,90, Tester 0,53, Reviewer 0,17, Security 0,19) | #40 | 1,79 $ | gut angelegt: zwei Fehler vor dem Merge gefunden |
| Tester ohne gefundenen Fehler und meist ohne neue Tests | alle bis #52 | 3,56 $ | fraglich, siehe Retrospektive. Bei #40 fand der Tester erstmals einen Fehler |

Ein Setup-Fehlschlag bei #39 startete keinen Agenten und kostete nichts.

## Fragen und Antworten

**Was hat welches Issue gekostet?**
Zwischen 0,73 USD (#1) und 4,41 USD (#40), siehe Tabelle „Kosten je Issue“.

**Was hat welche Rolle gekostet?**
Developer 14,04 USD (54,6 %), Tester 4,39 USD (17,1 %), Reviewer 3,56 USD (13,9 %), Requirements Engineer 3,32 USD (12,9 %), Security Reviewer 0,39 USD (1,5 %).

**Was kostet es im Schnitt?**
1,61 USD pro Issue (Median 1,34 USD), 0,34 USD pro Lauf, 0,016 USD pro Turn.

**Wie hoch sind die Kosten pro Zeit?**
7,68 USD pro Stunde Agent-Laufzeit; 2,86 USD pro Kalendertag, 4,29 USD pro aktivem Tag; hochgerechnet ≈ 85 USD pro Monat bei gleichem Tempo.

**Was kostet das wirklich?**
Bezahlt wird das Abo, die Beträge oben sind API-Äquivalente. GitHub Actions blieb im Inklusivkontingent (382 Runner-Minuten, „billable 0“). Läuft der Workflow künftig mit API-Key oder in einem Repository ohne Inklusivminuten, werden die Zahlen zu echten Kosten.

**Was kostet eine Zeile, ein Test?**
2,50 USD pro 1.000 gemergte Zeilen, grob 5 Cent pro Test im Bestand.

**Was wird der Rest des Backlogs kosten?**
26 offene Issues (17 Features, 9 aus der Retrospektive) × 1,34–1,61 USD = **35–42 USD**. Die Security-Phase aus v2 kostet etwa 0,19 USD pro Issue zusätzlich. Mit Nacharbeitsrunden wie bei #40 eher 50 USD. Die Rechnungsstrecke (#17–#27) ist fachlich anspruchsvoll und dürfte über dem Schnitt liegen.

**Was treibt die Kosten technisch?**
Vor allem das Cache-Schreiben (45 %) und die Ausgabe (38 %). Die Cache-Lesezugriffe machen 94 % der Eingabe-Tokens aus, aber nur 17 % der Kosten. Siehe „Kostenzusammensetzung“.

**Wo liegt das Sparpotenzial?**
1. Prompt-Cache mit 5-Minuten-TTL statt 1 Stunde: etwa −4,30 USD (−17 %) ohne Qualitätsverlust (Issue #15 in diesem Repository).
2. Zu große Issues vor dem Developer-Lauf teilen. Allein #39 kostete so viel wie zwei normale Issues (Issue #12 in diesem Repository).
3. Die Tester-Rolle wirksamer machen (Issue #9 in diesem Repository). 17 % der Kosten bei bisher geringer Wirkung.

**Lohnt sich Nacharbeit?**
Bei #40 ja. 1,79 USD für zwei vor dem Merge gefundene Fehler sind günstiger als Fehler nach dem Merge. Die drei Produktionsfehler aus PR 32 kosteten keine Agent-Kosten, aber drei Fix-PRs von Hand.

## Kostenzusammensetzung

Gerechnet mit den Listenpreisen von `claude-sonnet-5-5`: Eingabe 2 $, Ausgabe 10 $, Cache lesen 0,10 $, Cache schreiben mit 1-Stunden-TTL 4 $ (2× Eingabe) pro Mio. Tokens. Die Summe reproduziert die gemeldeten 25,71 USD exakt. Alle Cache-Schreibvorgänge liefen mit 1-Stunden-TTL (`cacheCreationEphemeral1hInputTokens`).

| Posten | Tokens | Kosten | Anteil |
|---|---:|---:|---:|
| Cache schreiben (1 h) | 2,9 Mio. | 11,55 $ | 45 % |
| Ausgabe | 0,97 Mio. | 9,72 $ | 38 % |
| Cache lesen | 44,3 Mio. | 4,43 $ | 17 % |
| Eingabe ohne Cache | 2 Tsd. | 0,00 $ | 0 % |

| Rolle | Turns pro Lauf | Cache lesen pro Turn | Cache schreiben pro Lauf | Ausgabe pro Lauf |
|---|---:|---:|---:|---:|
| Requirements Engineer | 12 | 20 Tsd. | 23 Tsd. | 7,9 Tsd. |
| Developer | 40 | 34 Tsd. | 65 Tsd. | 27,6 Tsd. |
| Tester | 18 | 20 Tsd. | 32 Tsd. | 8,1 Tsd. |
| Reviewer | 16 | 20 Tsd. | 29 Tsd. | 6,3 Tsd. |
| Security Reviewer | 12 | 22 Tsd. | 34 Tsd. | 3,5 Tsd. |

- **Cache lesen ist kein Problem.** Ohne Cache kosteten dieselben 44 Mio. Tokens zum Eingabepreis rund 89 USD statt 4,43 USD.
- **Cache schreiben ist der größte Posten.** Claude Code fordert bei Abo-Nutzung automatisch die 1-Stunden-TTL an. Innerhalb eines Laufs liegen die Turns aber Sekunden auseinander, und jede Rolle startet in einer frischen VM. Die 5-Minuten-TTL (1,25× Eingabe) reicht. Etwa 20 Tsd. Tokens pro Lauf sind Grundkontext (System-Prompt und Werkzeuge von Claude Code), der in jeder neuen VM neu geschrieben wird.
- **Cache lesen wächst mit den Turns.** Jeder Turn liest den bisherigen Kontext erneut. Weniger Turns pro Lauf senken die Lesekosten proportional.

### Entscheidungen zu den Kostenhebeln (30.11.2026)

| Hebel | Erwartete Wirkung | Entscheidung |
|---|---|---|
| 5-Minuten- statt 1-Stunden-TTL für den Prompt-Cache | −4,30 $ (−17 %), kein Qualitätsverlust | **umsetzen** (Issue #15 in diesem Repository) |
| Weniger Turns (Kontext vorab sammeln, parallele Lesezugriffe, Befehlsregeln lockern) | unsicher, grob −1 bis −2 $ bei Lese- und Ausgabekosten | abgelehnt: geringe Wirkung, widerspricht bewusst gesetzten Befehlsregeln |
| Ausgabe der Prüfrollen über Effort senken | gering; riskiert die Qualität der Prüfrollen | abgelehnt |
| Kleineres Modell (Haiku 5.5) für einzelne Rollen | groß; Qualitätsrisiko | abgelehnt |

## Empfehlungen

- Kosten in jeder künftigen Auswertung mit denselben Kennzahlen erheben (siehe [README](README.md)), um v1 und v2 und die Änderungen aus Issue #7 bis #13 in diesem Repository vergleichen zu können.
- Die Usage-Tabelle im Issue kann verloren gehen (bei #51 fehlt sie). Für Auswertungen sind die Workflow-Artefakte die verlässliche Quelle. Deren Aufbewahrungsfrist muss länger sein als der Abstand zwischen zwei Auswertungen.
- Ein Budget pro Issue (z. B. Warnung ab 3 USD API-Äquivalent) würde Ausreißer wie #39 früh sichtbar machen.

## Grenzen der Auswertung

- Ein Projekt, 16 Issues, eine Woche; nur #40 lief mit Security-Phase.
- API-Äquivalent, nicht tatsächlich gezahlte Beträge.
- Die Zeilenzahlen sind hinzugefügte Zeilen ohne Lockfiles und Plattform-Gerüst, gelöschte Zeilen sind nicht berücksichtigt.
- Die menschliche Arbeitszeit (Freigaben, Merges, Fix-PRs, Issue-Splits) ist nicht enthalten.
- Laufzeiten sind Agent-Laufzeiten; die Runner-Zeit des ganzen Workflows (382 min) enthält Setup und Router-Läufe ohne Agent.
