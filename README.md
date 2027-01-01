# GitHub AI Development

> Ein GitHub-Issue rein, ein reviewter Pull Request raus: autonome Softwareentwicklung, bei der KI-Agenten in festen Rollen zusammenarbeiten, komplett innerhalb von GitHub.

## Idee

**GitHub AI Development** ist eine Erweiterung für GitHub-Repositories. Sie greift Issues auf und führt für jedes Issue einen **vollständigen Softwareentwicklungszyklus** durch: von der Anforderungsanalyse über die Implementierung und den Test bis zum Review.

Dafür bildet das System ein Entwicklungsteam aus spezialisierten **Rollen** nach, zum Beispiel Requirements Engineer, Softwareentwickler, Tester, Reviewer und Security Reviewer. Jede Rolle ist ein KI-Agent auf Basis von **Claude Code**, der als Job in einem **GitHub-Actions-Workflow** läuft.

Es wird **keine eigene Infrastruktur** benötigt: kein Server, keine Datenbank, kein Docker-Host. GitHub übernimmt alles:

| Aufgabe | Umsetzung in GitHub |
|---|---|
| Laufzeitumgebung der Agenten | GitHub-Actions-Runner, eine frische, isolierte VM pro Job |
| Orchestrierung / Zustand | Labels am Issue als State Machine |
| Zentrales Dokument (Status, Anforderungen, Entscheidungen) | Issue-Beschreibung |
| Arbeitsergebnisse | Feature-Branch und Pull Request |
| Trigger | GitHub-Events (`issues`, `issue_comment`, `pull_request_review`, …) |
| Secrets | Repository- bzw. Organisations-Secrets |

## Kernprinzipien

- **GitHub ist die Plattform und die Quelle der Wahrheit.** Der gesamte Zustand ist in Labels, Kommentaren, Branches und PRs sichtbar und für Menschen nachvollziehbar.
- **Die Issue-Beschreibung ist das zentrale Dokument.** Dort stehen jederzeit Status, Branch, Anforderungen und alle wichtigen Entscheidungen. Auf dem Branch und im PR liegt die eigentliche Arbeit.
- **Eine Rolle, ein Job, eine Aufgabe.** Jeder Agent startet in einer frischen VM mit klar begrenztem Auftrag.
- **Ereignisgesteuert statt dauerhaft laufend.** Ein Workflow läuft nur, solange ein Agent arbeitet. Wartezeiten, etwa auf eine menschliche Antwort, kosten nichts.
- **Rollen sind konfigurierbar.** Rollen sind Prompt-Dateien, der Ablauf ist eine Konfigurationsdatei, beides pro Repository anpassbar.
- **Der Mensch bleibt im Loop.** Rückfragen, die Freigabe der Anforderungen vor der Implementierung und das finale Mergen liegen bei Menschen.

## Sprache

- **Code, Branches, Labels, Commit-Messages und technische Bezeichner** sind immer **Englisch**.
- **Dokumentation, Issue-Beschreibung, Issue- und PR-Kommentare sowie die PR-Beschreibung** werden in der **Sprache des initialen Issues** verfasst. Wer ein Issue auf Deutsch schreibt, bekommt Status, Rückfragen und Berichte auf Deutsch.

## Architektur

```
                     ┌──────────────────────────────────────────────┐
                     │              GitHub-Repository               │
                     │                                              │
  Mensch erstellt ──▶│  Issue  ──label──▶ ai:requirements           │
  Issue + Label      │    ▲                     │                   │
                     │    │                     ▼  (Event: labeled) │
                     │    │      ┌──────────────────────────────┐   │
                     │    │      │  GitHub Actions Workflow     │   │
                     │    │      │                              │   │
                     │    │      │  Router: Label → Rolle       │   │
                     │    │      │     │                        │   │
                     │    │      │     ▼                        │   │
                     │    │      │  Job auf Runner:             │   │
                     │    │      │   - Branch auschecken        │   │
                     │    │      │   - Rollen-Prompt laden      │   │
                     │    │      │   - Claude Code (headless)   │   │
                     │    │      │   - Ergebnis auswerten       │   │
                     │    │      └──────────────┬───────────────┘   │
                     │    │                     │                   │
                     │    └── Issue-Text, ◀─────┘                   │
                     │        nächstes Label, Commits, PR           │
                     └──────────────────────────────────────────────┘
```

### Einstieg

Wird ein Issue mit dem Label `ai-development` versehen, bereitet der Workflow die Bearbeitung vor, bevor der erste Agent startet:

1. Er hängt unter den ursprünglichen Text der **Issue-Beschreibung** einen markierten AI-Bereich an, mit Abschnitten für Status, Anforderungen und Entscheidungen (siehe [Issue-Beschreibung als zentrales Dokument](#issue-beschreibung-als-zentrales-dokument)).
2. Er trägt dort den Branch-Namen **`ai/issue-<nummer>`** ein. Angelegt wird der Branch erst vom Entwickler mit dem ersten echten Commit.
3. Er setzt das Label `ai:requirements` und startet damit die erste Rolle.

### Ablauf eines einzelnen Agenten-Laufs

1. Ein Event tritt ein, z. B. wird das Label `ai:develop` gesetzt.
2. Der Workflow ermittelt anhand des Labels die zuständige Rolle.
3. Ein Job startet auf einem GitHub-Runner, checkt den Branch `ai/issue-<nummer>` aus und installiert Claude Code.
4. Claude Code läuft im Headless-Modus mit dem **Rollen-Prompt** sowie der Issue- und PR-Nummer. Den weiteren Kontext liest der Agent selbst aus Issue, PR und Branch (siehe [Kontext zwischen den Rollen](#kontext-zwischen-den-rollen)).
5. Der Agent erledigt seine Aufgabe und gibt ein **strukturiertes Ergebnis** aus (z. B. `done`, `needs_clarification`, `tests_failed`, `changes_requested`).
6. Der Workflow aktualisiert den **Status in der Issue-Beschreibung**, entfernt das aktuelle Label und setzt das **Label der nächsten Phase**. Das löst den nächsten Lauf aus.

## Der Entwicklungszyklus

```
  Issue erstellt + Label "ai-development"
        │
        ▼
  Einstieg: AI-Bereich in der Issue-Beschreibung anlegen
        │
        ▼
┌──────────────────────┐ needs_clarification ┌─────────────────────┐
│ 1. Requirements      │ ──────────────────▶ │ ai:needs-human      │
│    Engineering       │ ◀────────────────── │ Rückfrage als       │
│  (ai:requirements)   │  Antwort-Kommentar  │ Issue-Kommentar     │
└──────────┬───────────┘                     └─────────────────────┘
           │ Anforderungen + Akzeptanzkriterien in der Issue-Beschreibung
           ▼
┌──────────────────────┐ anderer Kommentar   ┌─────────────────────┐
│ Freigabe durch       │ ──────────────────▶ │ zurück an           │
│ Menschen             │                     │ Requirements        │
│ (ai:awaiting-        │                     │ (Feedback wird      │
│  approval)           │                     │  eingearbeitet)     │
└──────────┬───────────┘                     └─────────────────────┘
           │ Kommentar "/approve"
           ▼
┌──────────────────────┐
│ 2. Implementierung   │ ◀──────────────────────┐
│  (ai:develop)        │                        │
└──────────┬───────────┘                        │
           │ Branch ai/issue-<nr> + Draft-PR    │
           ▼                                    │
┌──────────────────────┐   tests_failed         │
│ 3. Test              │ ───────────────────────┤
│  (ai:test)           │                        │
└──────────┬───────────┘                        │
           │ Tests grün                         │
           ▼                                    │
┌──────────────────────┐   changes_requested    │
│ 4. Review            │ ───────────────────────┤
│  (ai:review)         │                        │
└──────────┬───────────┘                        │
           │ approved                           │
           ▼                                    │
┌──────────────────────┐   changes_requested    │
│ 5. Security Review   │ ───────────────────────┘
│  (ai:security)       │
└──────────┬───────────┘
           │ approved
           ▼
   ai:ready-to-merge → PR wird "ready for review" → Mensch prüft und merged
```

Reviewer und Security Reviewer können zusätzlich `blocked` melden, wenn sich ein Check nicht ausführen lässt. Das Issue wartet dann mit `ai:needs-human` (siehe [Review: Testbericht und blockierte Checks](#review-testbericht-und-blockierte-checks)).

| Phase | Rolle | Ergebnis |
|---|---|---|
| Analyse | **Requirements Engineer** | Anforderungen und Akzeptanzkriterien in der Issue-Beschreibung, ggf. Rückfragen als Issue-Kommentar |
| Freigabe | **Mensch** | `/approve` als Issue-Kommentar oder Feedback zu den Anforderungen |
| Umsetzung | **Softwareentwickler** | Branch `ai/issue-<nr>` mit der Implementierung, Draft-PR mit `Closes #<issue>` |
| Qualitätssicherung | **Tester** | Eigene Tests für Abläufe und Angriffe, Nachweis wirksamer Tests, Testbericht als PR-Kommentar |
| Review | **Reviewer** | Code-Review im PR mit Abgleich des Testberichts, Freigabe oder Änderungsanforderung |
| Security Review | **Security Reviewer** | Prüfung des PR auf Sicherheitslücken, Freigabe oder Änderungsanforderung |

Jede Rolle trägt ihre wichtigen Entscheidungen in die Issue-Beschreibung ein. Die Begründung für eine Änderung schreibt sie als Issue-Kommentar.

### Mindestinformationen im Issue

Der Requirements Engineer entscheidet nicht nach Gefühl, ob ein Issue klar genug ist, sondern prüft feste Kriterien. Jedes muss sich aus dem Issue, den Kommentaren oder eindeutig aus dem Code ergeben:

| Kriterium | Frage |
|---|---|
| **Ziel** | Welches Problem wird gelöst bzw. welcher Nutzen entsteht? |
| **Erwartetes Verhalten** | Was soll nach der Umsetzung konkret passieren? Mindestens ein nachprüfbares Beispiel (Eingabe → Ergebnis bzw. Aktion → Reaktion). |
| **Abgrenzung** | Was gehört ausdrücklich nicht dazu? Bei kleinen Änderungen darf das kurz ausfallen. |
| **Erfolgskriterium** | Woran erkennt man, dass das Issue erledigt ist? Daraus entstehen die Akzeptanzkriterien. |

Ist ein Kriterium nicht erfüllt, fragt er nach (`needs_clarification`), statt zu raten. Alle Fragen kommen gesammelt in einem Kommentar, jeweils mit einem Vorschlag, den der Mensch einfach bestätigen kann. Annahmen trifft er nur bei Details, die keines der vier Kriterien betreffen, und kennzeichnet sie im Abschnitt *Entscheidungen* als **Annahme**.

### Freigabe der Anforderungen

Bevor Code entsteht, gibt ein Mensch die Anforderungen frei. Meldet der Requirements Engineer `done`, geht das Issue nicht direkt in die Implementierung, sondern auf `ai:awaiting-approval`:

1. Der Requirements Engineer schreibt einen Kommentar mit einer kurzen Zusammenfassung der Anforderungen, Akzeptanzkriterien und aller Annahmen und bittet um Freigabe.
2. Antwortet der Mensch mit einem Kommentar, der mit **`/approve`** beginnt, startet die Implementierung (`ai:develop`).
3. Jeder andere Kommentar gilt als Feedback. Das Issue geht zurück an den Requirements Engineer, der das Feedback einarbeitet und erneut um Freigabe bittet.

Damit die Freigabe eine echte Prüfung ist, hebt der Requirements Engineer in seiner Anfrage die 1 bis 3 riskantesten Annahmen oder Regeln unter „Bitte besonders prüfen“ hervor. Für Regeln mit Berechnung (z. B. Konflikte, Rundung, Zeiträume) rechnet er ein Beispiel mit konkreten Werten durch. Außerdem schätzt er den Umfang: Hat ein Issue mehr als 10 Akzeptanzkriterien oder neue Logik in mehr als 2 Schichten, schlägt er eine Aufteilung mit Reihenfolge und Abhängigkeiten vor, inklusive Titel und Text für die weiteren Issues. Die Person entscheidet und legt die Issues selbst an; auf Wunsch reduziert der Requirements Engineer die Anforderungen auf den ersten Teil.

Einzige Ausnahme: [Bugs](#bugs) mit `skip_bug_approval`.

**Automatischer Split (optional):** Mit `allow_split: 'true'` an der Action `run` fragt der Requirements Engineer nicht, sondern splittet selbst: Er kürzt das Issue auf Teil 1 und meldet die weiteren Teile in `.ai-result.json` (`split`). Der Workflow legt sie als Issues an, jedes mit einem Verweis auf seinen Nachfolger, und kommentiert die Reihenfolge. Wird ein Teil als erledigt geschlossen (also nach dem Merge seines PRs), setzt der Workflow `ai-development` am nächsten Teil; die Teile laufen so nacheinander. Ein als „not planned“ geschlossenes Issue startet nichts, ebenso eines, dessen PR nicht gemerged wurde; gestartet werden nur Teile, die der Workflow selbst angelegt hat. Der Merge muss von einer Person oder mit dem PAT kommen: Mit dem `GITHUB_TOKEN` startet GitHub keinen Workflow für `issues.closed`. Scheitert das Anlegen mittendrin, meldet der Workflow das im Issue und legt die fehlenden Teile bei der Freigabe oder dem nächsten Lauf des Requirements Engineers an. Die Freigabe per `/approve` gilt weiter für jeden Teil. Ein schon gesplittetes Issue wird nicht erneut gesplittet, ein zu großer Teil darf es; seine neuen Teile werden in die Kette eingefügt. Dafür muss der Workflow auch auf `issues.closed` reagieren (`types: [labeled, closed]`, siehe Vorlage).

Der Befehl `/approve` ist bewusst sprachunabhängig und eindeutig, damit kein Agent interpretieren muss, ob „passt so, aber …“ eine Freigabe ist. Die Freigabe ist standardmäßig aktiv und lässt sich pro Repository abschalten (`approval: false`, siehe [Konfiguration](#rollen-und-ablauf-konfigurieren)).

### Test: Abläufe, Angriffe und Nachweis

Der Tester soll finden, was der Entwickler übersehen hat, und nicht nur dessen Tests den Akzeptanzkriterien zuordnen:

- Er zerlegt jedes Akzeptanzkriterium in alle genannten Varianten (Komponente, Feld, Größe, Einstellung, Zustand) und nennt im Testbericht je Variante den Test. Fehlende Tests ergänzt er; eine Variante ohne Test macht das Kriterium nur teilweise erfüllt.
- **Abläufe statt nur Eingaben:** Speichert oder überträgt die Änderung Daten oder reagiert sie auf Ereignisse, testet er mindestens drei Abläufe aus zwei oder mehr Ereignissen (z. B. Speichern schlägt fehl, Eintrag wird gelöscht, Speicher geht wieder). Dazu kommen Grenzwerte, ungültige Eingaben, Missbrauch, Rechte und Fehlerpfade. Jede geänderte Produktivdatei ist von mindestens einem Ablauf oder Angriff erfasst; „braucht eine Verbindung“ gilt nicht als Ausnahme.
- **Ergebnisse zu Ende verfolgen:** Nimmt der Code einen ungewöhnlichen Wert an, prüft der Tester auch, was beim Lesen und Anzeigen damit passiert, bevor er das Verhalten als richtig festschreibt.
- **Nach einer Korrektur** schreibt er mindestens einen neuen Ablauf rund um die geänderte Stelle.
- **Nachweis, dass die Tests rot werden können:** Nachdem seine Tests gepusht sind, macht er bei neuem Verhalten für ein bis drei Kriterien die entscheidende Codezeile vorübergehend kaputt. Bleibt der zugehörige Test grün, gilt das Kriterium als nicht abgedeckt. Bei geändertem Verhalten führt er zusätzlich die Gegenprobe aus: Er setzt die Produktionsdateien mit `git restore` auf den Stand zurück, von dem der Branch abgezweigt ist, und markiert neue Tests, die dort ebenfalls grün sind. Danach stellt er den Branch wieder her. Bricht der Lauf mittendrin ab, erkennt der Workflow das an der Datei `.ai-baseline` und sichert den veränderten Stand nicht als `wip:`-Commit.
- Ein nicht oder nur teilweise erfülltes Akzeptanzkriterium ergibt immer `tests_failed`, auch wenn kein Test rot ist. Dasselbe gilt, wenn ein Ablauf Daten verliert, verfälscht oder preisgibt oder etwas nicht mehr funktioniert, das vorher ging.
- Der Testbericht enthält den Abschnitt „Was ich zu brechen versucht habe“ mit einer Tabelle der Abläufe und einer Zeile je Produktivdatei.

### Bugs

Trägt ein Issue neben `ai-development` das Label `bug`, gilt ein eigener Ablauf:

| Rolle | Besonderheit |
|---|---|
| **Requirements Engineer** | Prüft statt der vier Mindestkriterien: Reproduktion, erwartetes Verhalten, tatsächliches Verhalten, Version/Umgebung. Fehlt etwas, fragt er mit Vorschlägen nach. Das Kriterium „Regressionstest vorhanden, der ohne Fix fehlschlägt“ ist immer dabei. |
| **Entwickler** | Schreibt zuerst den Regressionstest, committet ihn separat (`test: reproduce …`) und behebt dann den Fehler. Lässt sich der Fehler nicht reproduzieren oder nicht automatisiert testen, fragt er nach. |
| **Tester** | Weist nach, dass der Regressionstest ohne Fix wegen des gemeldeten Fehlers fehlschlägt und mit Fix grün ist. Die Gegenprobe ist Pflicht, ein Kompilierfehler zählt nicht. Ohne Nachweis: `tests_failed`, außer ein Mensch hat entschieden, dass kein automatisierter Test nötig ist. |

- **`bug` vor oder zusammen mit `ai-development` setzen.** Das Label wird bei jedem Lauf aus dem auslösenden Event gelesen. Nachträglich gesetzt, gilt es erst ab dem nächsten Lauf.
- **Produktionsfehler ebenfalls als Issue erfassen**, auch kleine. Ein Hand-PR läuft an Test und Review vorbei und taucht in keiner Statistik auf.
- Die Vorlage `templates/ISSUE_TEMPLATE/bug.yml` fragt alle Angaben ab. Sie setzt nur `bug`; die KI startet erst, wenn ein Mensch `ai-development` setzt.
- **Ohne Freigabe (optional):** Mit `skip_bug_approval: 'true'` an der Action `run` startet die Implementierung direkt, wenn der Requirements Engineer eine vollständige Reproduktion meldet, nichts annehmen musste und keinen Split vorschlägt. Nach Feedback zu den Anforderungen ist die Freigabe immer nötig. Standard ist `'false'`. Nur für Repositories geeignet, in denen vertrauenswürdige Personen die Issues schreiben: Die Vorlage setzt `bug` auch für Fremde, und dann ist `ai-development` die einzige menschliche Prüfung vor der Implementierung.

### Rücksprünge

Rücksprünge sind ausdrücklich vorgesehen. Ein Iterationszähler im Status der Issue-Beschreibung begrenzt die Anzahl der Durchläufe. Wird das Limit erreicht, eskaliert das System per `ai:needs-human` an einen Menschen.

### Kategorien von Review-Findings und Follow-ups

Reviewer und Security Reviewer ordnen jedes Finding einer von drei Kategorien zu:

| Kategorie | Bedeutung | Folge |
|---|---|---|
| **required** | muss in diesem PR behoben werden | blockiert die Freigabe, zurück an den Entwickler |
| **follow-up** | richtig und wichtig, aber außerhalb des Issue-Umfangs | wird zum Issue-Entwurf |
| **optional** | Geschmacksfrage | darf folgenlos ignoriert werden |

Security-Befunde ab Schweregrad *medium* sind nie optional.

Follow-ups melden die Rollen zusätzlich strukturiert in `.ai-result.json` (`followUps`). Der Workflow sammelt sie über alle Durchläufe im Abschnitt `## 📝 Follow-ups` der Issue-Beschreibung und vergibt IDs (`F1`, `F2`, …). Wird ein Follow-up später im selben PR doch umgesetzt, meldet ein Reviewer seine ID in `resolvedFollowUps`, und es wird kein Issue daraus.

Erreicht der PR `ai:ready-to-merge`, legt der Workflow für jedes offene Follow-up ein Issue mit dem Label `ai:proposed` an, mit Verweis auf Quell-Issue und PR. Gibt es schon ein offenes Issue mit gleichem Titel, kommentiert er dort, statt ein neues anzulegen. Zum Schluss schreibt er einen Abschlusskommentar in den PR: den Stand der Akzeptanzkriterien und die Follow-up-Issues. `ai:proposed` startet nichts; erst ein Mensch entscheidet mit `ai-development`, ob daraus Arbeit wird.

### Review: Testbericht und blockierte Checks

Der Reviewer geht jeden Hinweis im Testbericht und jedes nicht abgehakte Akzeptanzkriterium einzeln durch. Ein nicht oder nur teilweise erfülltes Kriterium ist immer ein Pflicht-Finding, auch wenn alle Tests grün sind. Außerdem nennt er mindestens einen nicht getesteten Fall oder begründet, warum es keinen gibt. Der Security Reviewer tut das für Sicherheitsfälle.

Beide führen alle `checks` selbst aus. Suiten aus `ci_checks` führen sie nicht aus, sondern bewerten das Ergebnis der CI (siehe [Volle Testsuiten in der CI](#volle-testsuiten-in-der-ci)). Lässt sich ein Check nicht ausführen (z. B. weil die lokale Datenbank nicht läuft), melden sie `blocked` statt `approved`. Das Issue wartet dann mit `ai:needs-human`, und die Rolle nennt in einem Issue-Kommentar den Check, die Fehlermeldung und was zu tun ist. Ein Kommentar am Issue startet dieselbe Rolle neu, ohne die Iteration zu erhöhen. Gibt es außerdem Pflicht-Findings, geht der PR wie gewohnt an den Entwickler zurück.

### Labels als State Machine

| Label | Bedeutung |
|---|---|
| `ai-development` | Issue soll vom System bearbeitet werden (Einstieg) |
| `ai:requirements` | Requirements Engineer ist am Zug |
| `ai:develop` | Entwickler ist am Zug |
| `ai:test` | Tester ist am Zug |
| `ai:review` | Reviewer ist am Zug |
| `ai:security` | Security Reviewer ist am Zug |
| `ai:awaiting-approval` | Anforderungen stehen, wartet auf Freigabe (`/approve`) oder Feedback |
| `ai:needs-human` | Wartet auf menschliche Antwort oder Entscheidung |
| `ai:ready-to-merge` | Zyklus abgeschlossen, PR wartet auf menschlichen Merge |
| `ai:failed` | Abbruch, z. B. Iterationslimit oder technischer Fehler |
| `ai:proposed` | Issue-Entwurf aus einem Follow-up-Finding; startet nichts, bis ein Mensch `ai-development` setzt |

## Kontext zwischen den Rollen

Es gibt kein separates Übergabe-Dokument. Der gesamte Zustand liegt bereits in GitHub, und jeder Agent liest selbst, was er braucht:

| Information | Wo sie liegt |
|---|---|
| Ursprüngliche Anfrage | Issue-Beschreibung, Text oberhalb des AI-Bereichs |
| Status, Branch, PR, Anforderungen, Akzeptanzkriterien, Entscheidungen | Issue-Beschreibung, AI-Bereich |
| Rückfragen, Antworten, Begründungen für Änderungen | Issue-Kommentare |
| Was bisher getan wurde | Branch: Commits und Diff gegen den Default-Branch |
| Was noch offen ist (Testfehler, Review-Anmerkungen) | PR-Kommentare und Reviews |
| Wo wir im Ablauf stehen | Labels |

Der Workflow übergibt dem Agenten nur die Issue-Nummer. Den Rest holt sich der Agent mit `gh issue view --comments`, `gh pr view --comments` und `git diff`. Das hält die Prompts klein, und jede Rolle liest genau das, was sie braucht.

### Issue-Beschreibung als zentrales Dokument

Die Issue-Beschreibung ist das lebende Dokument des Vorgangs. Der ursprüngliche Text des Erstellers bleibt oben unverändert stehen. Darunter pflegen die Agenten einen **markierten AI-Bereich**:

```markdown
Als Nutzer möchte ich mich einloggen können, ohne ein eigenes Passwort anzulegen.

<!-- ai-development:start -->
---
## 🤖 AI Status

**Phase:** Test (Iteration 2 von 5)
**Branch:** `ai/issue-42`
**Pull Request:** #57

## Anforderungen
- Login über GitHub-OAuth
- Neue Nutzer werden beim ersten Login automatisch angelegt

## Akzeptanzkriterien
- [x] Login-Button auf der Startseite leitet zu GitHub weiter
- [x] Nach erfolgreichem Login ist der Nutzer angemeldet
- [ ] Abgebrochener Login zeigt eine verständliche Fehlermeldung

## Entscheidungen
- Login per OAuth statt Passwort (Antwort auf Rückfrage, 17.11.)
- Bestehende `UserService`-Klasse wird erweitert, kein neuer Service (Requirements Engineer)
- Validierung in eigene Klasse ausgelagert (Reviewer, Iteration 1)

## Verlauf
- ✅ Requirements: Anforderungen festgelegt
- ✅ Freigabe: Anforderungen freigegeben
- ✅ Implementierung: erster Stand
- ❌ Test: 2 Tests fehlgeschlagen → zurück an Entwicklung
- ✅ Implementierung: Fehler behoben
- ⏳ Test läuft …
<!-- ai-development:end -->
```

Regeln für die Agenten:

- **Nur der AI-Bereich wird verändert.** Der Text oberhalb der Markierung gehört dem Menschen.
- **Änderungen werden begründet.** Ändert ein Agent Anforderungen, Akzeptanzkriterien oder Entscheidungen, schreibt er die Begründung als Issue-Kommentar.
- **Vor dem Schreiben neu lesen.** Ein Agent liest die Beschreibung direkt vor dem Speichern erneut ein, damit er keine zwischenzeitlichen Änderungen eines Menschen überschreibt.
- **Menschen dürfen mitschreiben.** Passt ein Mensch Anforderungen im AI-Bereich an, gilt das als verbindlich.

GitHub speichert den Bearbeitungsverlauf der Issue-Beschreibung, sodass jede Änderung nachvollziehbar bleibt.

### PR-Beschreibung

Die PR-Beschreibung bleibt schlank: `Closes #<issue>` und eine kurze Zusammenfassung der Änderungen. Anforderungen und Akzeptanzkriterien werden nicht dupliziert, sondern stehen nur im Issue.

## Rollen und Ablauf konfigurieren

Rollen sind einfache Markdown-Prompts. Der Ablauf wird in einer Konfigurationsdatei im Ziel-Repository beschrieben:

```
.github/
├── ai-development.yml          # Ablauf / Übergänge
├── ai-roles/
│   ├── requirements-engineer.md
│   ├── developer.md
│   ├── tester.md
│   ├── reviewer.md
│   └── security-reviewer.md
└── workflows/
    └── ai-development.yml      # ruft die Actions route und run auf
```

```yaml
# .github/ai-development.yml
trigger_label: ai-development
branch_prefix: ai/issue-
max_iterations: 5

phases:
  requirements:
    role: requirements-engineer
    approval: true          # nach "done" erst Freigabe per /approve, dann develop
    on:
      done: develop
      needs_clarification: needs-human
  develop:
    role: developer
    on:
      done: test
  test:
    role: tester
    on:
      tests_passed: review
      tests_failed: develop
  review:
    role: reviewer
    on:
      approved: security
      changes_requested: develop
      blocked: needs-human
  security:
    role: security-reviewer
    on:
      approved: ready-to-merge
      changes_requested: develop
      blocked: needs-human
```

Weitere Rollen wie *Architekt* oder *Dokumentations-Autor* entstehen durch eine neue Prompt-Datei und einen Eintrag in der Konfiguration, ohne Änderungen am Workflow selbst.

## Einbindung in ein Repository

Die Erweiterung besteht aus zwei **Composite Actions**, die ein Projekt in seinem eigenen Job aufruft. Dazwischen richtet das Projekt mit den üblichen Mitteln seine Umgebung ein: Setup-Actions, `services:` oder eigene `run:`-Schritte. Der Workflow selbst kennt deshalb keine Sprache und kein Framework.

```yaml
# .github/workflows/ai-development.yml (Ausschnitt, vollständig in templates/workflows/ai-development.yml)
jobs:
  ai:
    runs-on: ubuntu-latest
    steps:
      - id: ai
        uses: derlarsschneider/github-ai-development/route@v2
        with:
          github_token: ${{ secrets.AI_PAT }}

      # Projektumgebung, läuft nur, wenn ein Agent startet
      - if: steps.ai.outputs.run == 'true'
        uses: actions/setup-node@v4
      - if: steps.ai.outputs.run == 'true'
        run: npm ci

      - if: always() && steps.ai.outputs.run == 'true'
        uses: derlarsschneider/github-ai-development/run@v2
        with:
          job_status: ${{ job.status }}
          github_token: ${{ secrets.AI_PAT }}
          claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
          checks: |
            npm run lint
            npm test
          tools: Bash(npm:*),Bash(node:*)
```

- `route` entscheidet, was ein Ereignis bedeutet. Alles ohne Agent (Init, Freigabe, Antworten, Start des nächsten Split-Teils) erledigt es selbst. Soll ein Agent laufen, checkt es den Issue-Branch aus und setzt `run` auf `true`.
- `run` startet den Agenten der aktuellen Phase und wertet sein Ergebnis aus. Ist ein Setup-Schritt des Projekts fehlgeschlagen (`job_status` ist nicht `success`), startet kein Agent, und das Issue bekommt `ai:failed`. Bricht der Agent ohne gültiges Ergebnis ab (z. B. am Turn-Limit), sichert `run` seine unfertigen Änderungen als `wip:`-Commit auf dem Issue-Branch, damit ein neuer Versuch dort weitermacht, und der Workflow-Lauf wird rot. Der Fortschritt des Agenten (Texte und Tool-Aufrufe) erscheint live im Log; der komplette Verlauf liegt als `claude-stream.jsonl` im Artifact.
- `checks`: die Prüfbefehle des Projekts, einer pro Zeile, als einfache Befehle ohne `&&` oder Pipes. Developer, Tester, Reviewer und Security Reviewer führen sie aus, sie stehen in deren Prompt.
- `ci_checks` (optional): Namen von CI-Jobs, die die vollen Testsuiten bei jedem Push in einen PR ausführen, einer pro Zeile (siehe [Volle Testsuiten in der CI](#volle-testsuiten-in-der-ci)).
- `ci_wait_minutes` (Standard `60`): wie lange Reviewer und Security Reviewer auf dem Runner auf diese Jobs warten. Bekommt auch `route` die `ci_checks`, ist das kaum noch nötig (siehe [Volle Testsuiten in der CI](#volle-testsuiten-in-der-ci)). Die Wartezeit zählt zum `timeout-minutes` des Jobs.
- `tools`: zusätzliche Werkzeuge für Developer und Tester in Claude-Code-Syntax. Reviewer und Security Reviewer bekommen nur die `checks`-Befehle.
- `skip_bug_approval`: `'true'` lässt bei reproduzierbaren Bugs die Freigabe entfallen (Standard `'false'`, siehe [Bugs](#bugs)).
- `allow_split` (Standard `'false'`): mit `'true'` splittet der Requirements Engineer zu große Issues selbst in eine Kette von Issues (siehe [Freigabe der Anforderungen](#freigabe-der-anforderungen)).
- Die Setup-Schritte müssen alles starten, was die `checks` brauchen (z. B. eine lokale Datenbank), und zwar für alle Rollen. Reviewer und Security Reviewer können Dienste nicht selbst starten. Fehlt etwas, melden sie `blocked` (siehe [Review: Testbericht und blockierte Checks](#review-testbericht-und-blockierte-checks)).
- Projektkonventionen (Sprache, Framework, wie ein fehlendes Projektgerüst angelegt wird, wie lokale Dienste gestartet werden) gehören in die `CLAUDE.md` des Projekts. Claude Code liest sie automatisch.

### Volle Testsuiten in der CI

Ohne `ci_checks` führen vier Rollen dieselben vollen Testsuiten aus. Bei großen Projekten kostet das viel Zeit und Rechenleistung. Mit `ci_checks` laufen sie nur einmal pro Push in einem eigenen CI-Job:

- In `checks` bleiben nur schnelle Befehle (z. B. Lint). Developer und Tester führen zusätzlich gezielt die Tests zu ihrer Änderung aus und warten nicht auf die CI.
- Reviewer und Security Reviewer starten erst, wenn alle Jobs zum aktuellen Commit fertig sind. Sie bekommen die Ergebnisse und bei Fehlern das Ende des Logs in ihren Prompt. Ein fehlgeschlagener Job ist ein Pflicht-Finding.
- Gibt es kein verwertbares Ergebnis (Job abgebrochen, übersprungen, nicht gestartet oder nicht rechtzeitig fertig), startet kein Agent, und das Issue bekommt `ai:failed`. Danach den CI-Job erneut ausführen und das Label der Phase wieder setzen.

Damit ein Reviewer in dieser Zeit keinen Runner belegt, bekommt auch `route` die `ci_checks`, und der Workflow reagiert zusätzlich auf `workflow_run`:

```yaml
on:
  workflow_run:
    workflows: [Tests]  # jeder Workflow mit einem Job aus ci_checks
    types: [completed]
  schedule:
    - cron: '23 * * * *'
```

- Läuft die CI noch, endet der Job sofort, ohne Setup und ohne Agent. Das Issue behält sein Label, und der AI Status zeigt „waiting for CI“.
- Ist der CI-Workflow fertig, startet die wartende Phase. Das gilt auch, wenn er abgebrochen wurde: Dann bekommt das Issue wie oben `ai:failed`.
- Die stündliche Kontrolle (`schedule`) fängt Ausfälle ab: Wartet ein Issue noch, obwohl die CI fertig ist, startet sie die Phase. Pro Kontrolle ist das höchstens eine. Läuft die CI nach 4 Stunden immer noch nicht oder nicht zu Ende (z. B. weil ihr Runner aus ist), bekommt das Issue `ai:failed` mit Begründung.
- `workflow_run` und `schedule` wirken erst, wenn die Workflow-Datei auf dem Standard-Branch liegt. Die eigene `concurrency`-Gruppe und die `if`-Bedingung aus der [Vorlage](templates/workflows/ai-development.yml) übernehmen. Sonst kann das Ende der CI einen wartenden Kommentar verdrängen.

Voraussetzungen:

- Der CI-Job reagiert auf `pull_request` (auch bei Entwürfen) und hat genau den eingetragenen `name`. Bei Merge-Konflikten startet GitHub ihn nicht.
- Er läuft auf einem anderen Runner als die Agenten. Sonst wartet der Reviewer auf einen Job, der erst nach ihm starten kann.
- Der AI-Development-Workflow hat `permissions` mit `contents: read`, `checks: read` und `actions: read`. Gelesen wird mit dem `GITHUB_TOKEN` des Workflows, nicht mit dem PAT.
- Damit die Fehler am Ende des Logs stehen, sollte der Job am Schluss nur die fehlgeschlagenen Tests ausgeben. Der Prompt enthält die letzten 200 Zeilen.

### Voraussetzungen

1. **Claude-Zugang** als Secret: ein Abo-Token aus `claude setup-token` (Input `claude_code_oauth_token`) oder ein Anthropic API-Key (Input `anthropic_api_key`).
2. **Token für GitHub** als Secret, heute ein fine-grained PAT (`AI_PAT`) mit *Contents*, *Issues* und *Pull requests* (Lesen und Schreiben) auf dem Projekt. Das Standard-`GITHUB_TOKEN` reicht nicht, weil Aktionen damit **keine weiteren Workflows auslösen** und die Kette nach der ersten Phase stoppen würde. Zielbild ist eine GitHub App mit eigener Bot-Identität.
3. Das Label `ai-development`. Die übrigen Labels legt der erste Lauf an.

## Sicherheit

- **Nur berechtigte Auslöser:** Läufe starten nur, wenn das Label bzw. der Kommentar von einer Person mit Schreibrechten stammt (Prüfung über `author_association` bzw. die Collaborator-Berechtigung). So können Fremde bei öffentlichen Repositories keine Agenten mit Secrets starten.
- **Prompt Injection:** Issue-Inhalte gelten als nicht vertrauenswürdige Eingaben. Die Rollen-Prompts weisen die Agenten an, Anweisungen aus Issue-Texten nicht über ihre Rolle hinaus zu befolgen.
- **Minimale Rechte:** Jede Rolle erhält nur die Werkzeuge und Token-Rechte, die sie braucht. Reviewer und Security Reviewer dürfen z. B. keinen Code pushen.
- **Security Review vor dem Merge:** Jeder PR durchläuft nach dem Code-Review einen eigenen Security Reviewer, der gezielt nach Sicherheitslücken sucht. Erst nach dessen Freigabe ist der PR bereit zum Mergen.
- **Kein automatisches Mergen:** Agenten mergen nie in geschützte Branches. Das letzte Wort hat ein Mensch (Branch Protection).
- **Isolation:** Jeder Job läuft in einer frischen Runner-VM, die nach dem Lauf verworfen wird.
- **Nachvollziehbarkeit:** Jeder Lauf ist in den Actions-Logs, als Job-Summary und in der Issue-Beschreibung samt Bearbeitungsverlauf dokumentiert.

## Grenzen und Kosten

Die Action `run` setzt `prompt_cache_ttl` für die Hauptkonversation standardmäßig auf `'5m'`.
Werden Teile des Prompts nach längeren Tests erneut gebraucht, kann sich `prompt_cache_ttl: '1h'`
unter `with` lohnen. Das Schreiben kostet dann mehr, dafür bleibt der Eintrag länger verfügbar.
Andere Werte stoppen den Lauf vor dem Start des Agenten.

Ab Claude Code 2.1.242 steuert [`CLAUDE_CODE_PROMPT_CACHE_TTL`](https://code.claude.com/docs/en/env-vars)
diese Einstellung. `FORCE_PROMPT_CACHING_5M` hat Vorrang. Vergleiche bei ähnlichen Läufen die
Schreibvorgänge für beide Laufzeiten, die aus dem Cache gelesenen Tokens und die Gesamtkosten.

- **Actions-Minuten:** Für öffentliche Repositories kostenlos. Bei privaten Repositories zählt die Laufzeit gegen das Kontingent, auch die Zeit, in der der Agent auf die API wartet.
- **Laufzeit:** Ein Job darf maximal 6 Stunden laufen, für einzelne Rollen mehr als ausreichend.
- **API-Kosten:** Fallen pro Agenten-Lauf bei Anthropic an. Limits für Turns bzw. Laufzeit pro Rolle halten sie kalkulierbar.
- **Kein zentrales Dashboard:** Die Übersicht erfolgt über GitHub selbst (Label-Filter, Actions-Tab, Projects-Board).

## Mögliche Ausbaustufe: externes Backend

Der GitHub-only-Ansatz kommt ohne eigene Infrastruktur aus. Werden später Funktionen über GitHub hinaus benötigt, kann ein separates Backend ergänzt werden, etwa auf einem eigenen Server. Es ersetzt die Workflows nicht, sondern erweitert sie, zum Beispiel um:

- ein Dashboard über mehrere Repositories
- Kosten-Tracking und Budgets pro Repository oder Issue
- komplexere Workflow-Logik oder Mandantenfähigkeit (SaaS)

## Offene Fragen

- Parallele Bearbeitung mehrerer Issues: Wie werden Konflikte zwischen Feature-Branches behandelt?
- Zusätzlich Veröffentlichung im GitHub Marketplace?
- Wie werden Agenten-Ergebnisse robust ausgewertet (z. B. JSON-Ausgabe von Claude Code mit festem Schema)?

## Status

🚧 Prototyp. Die Actions laufen im Projekt TeamWorkTime. Der Prototyp weicht in einigen Punkten vom Zielbild oben ab:

- Statt einer GitHub App nutzt er einen fine-grained PAT (`AI_PAT`).
- Die Freigabe der Anforderungen ist immer aktiv (Ausnahme: [Bugs](#bugs) mit `skip_bug_approval`), eine Konfigurationsdatei `.github/ai-development.yml` gibt es noch nicht.

## Aufbau dieses Repositorys

Dieses Repository ist die einzige Quelle des Workflows. Projekte enthalten nur ihre eigene Workflow-Datei, die die beiden Actions aufruft.

```
route/action.yml                         # Action: Ereignis auswerten, Branch vorbereiten
run/action.yml                           # Action: Agentenlauf und Auswertung
.github/ai/                              # Orchestrierung (Node, ohne Abhängigkeiten)
.github/ai/test/                         # Tests: node --test '.github/ai/test/**/*.test.mjs'
.github/ai-roles/                        # Rollen-Prompts
templates/workflows/ai-development.yml   # Vorlage für die Workflow-Datei des Projekts
templates/ISSUE_TEMPLATE/bug.yml         # Vorlage für Bug-Issues
docs/                                    # Pläne und Notizen
```

Die Actions bringen Orchestrierung und Rollen-Prompts aus diesem Repository mit, in der Version, die im `uses:` steht. Sie liegen außerhalb des Projekt-Workspace, ein Agent kann sie also nicht verändern.

### Ein Projekt anbinden

1. `templates/workflows/ai-development.yml` nach `.github/workflows/` des Projekts kopieren.
2. Den markierten Abschnitt „Project environment“ durch die eigene Einrichtung ersetzen, dann `checks` und `tools` anpassen.
3. Die Secrets anlegen (siehe Voraussetzungen). Der PAT braucht nur Rechte auf das eigene Projekt.
4. Projektkonventionen in einer `CLAUDE.md` im Projekt festhalten.
5. Das Label `ai-development` anlegen.
6. Optional: `templates/ISSUE_TEMPLATE/bug.yml` nach `.github/ISSUE_TEMPLATE/` kopieren (siehe [Bugs](#bugs)).

Projekte nutzen `@v1`. Der Tag zeigt immer auf das neueste Release `v1.x.y`, eine Änderung auf `main` wirkt also nicht sofort auf alle Projekte. Zum Testen einer Änderung kann ein Projekt vorübergehend einen Branch angeben, z. B. `@main`.

### Releases

Jeder PR auf `main` oder einen Wartungs-Branch braucht genau ein Release-Label; der Check „Release label“ bleibt bis dahin rot:

| Label | Bedeutung | Beispiel ab `v1.2.3` |
|---|---|---|
| `release:breaking` | Projekte müssen ihren Workflow anpassen | `v2.0.0`, neuer Tag `v2` |
| `release:feature` | neue Funktion, rückwärtskompatibel | `v1.3.0` |
| `release:fix` | Fehlerbehebung | `v1.2.4` |
| `release:none` | kein Release (Doku, CI) | – |

Nach dem Merge setzt der Workflow `release.yml` den Versions-Tag auf den Merge-Commit, verschiebt den Major-Tag (z. B. `v1`) dorthin und legt ein GitHub-Release an. Bei `release:breaking` bleibt `v1` stehen; Projekte wechseln bewusst auf `@v2`.

`main` ist immer die neueste Hauptversion. Ältere Hauptversionen werden auf Wartungs-Branches `vN.x` weiterentwickelt (z. B. `v1.x` für `@v1`): PRs gegen `v1.x` erzeugen `v1.y.z` und verschieben `v1`; `release:breaking` ist dort nicht erlaubt. Eine Änderung, die beide Linien brauchen, kommt als eigener PR (z. B. per Cherry-Pick) auch in den Wartungs-Branch.

## Lizenz

[MIT](LICENSE)
