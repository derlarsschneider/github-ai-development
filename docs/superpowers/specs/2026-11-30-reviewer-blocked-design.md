# Reviewer: Testbericht abgleichen, nicht ausführbare Checks blockieren (#10)

## Warum

In 15 KI-PRs von TeamWorkTime hat der Reviewer nie blockiert. Er bestätigte ein Akzeptanzkriterium, das laut Testbericht offen war (PR 54). Dreimal meldete er `approved`, obwohl er `supabase test db` nicht ausführen konnte (PR 13, 32, 33). `approved` soll wieder heißen: geprüft und erfüllt.

## Ziele

- Der Reviewer bewertet jeden Hinweis im Testbericht und jedes nicht abgehakte Akzeptanzkriterium ausdrücklich. Ein nicht erfülltes Kriterium ist immer required.
- Kann ein Reviewer einen Projekt-Check nicht ausführen, meldet er `blocked` statt `approved`. Eine Person behebt die Ursache, danach läuft dieselbe Rolle erneut.
- Zur Frage „Tests sind aussagekräftig“ nennt der Reviewer mindestens einen nicht getesteten Fall oder begründet, warum es keinen gibt.
- Für den Security Reviewer gilt das sinngemäß: Status `blocked` bei nicht ausführbaren Checks und mindestens ein nicht getesteter Sicherheitsfall oder eine Begründung.

## Nicht-Ziele

- Der Workflow führt die Checks nicht selbst aus (Ansatz 2, siehe unten).
- Kein `blocked` für Tester und Developer. Das kann ein späteres Issue klären, falls nötig.
- Keine Kategorie follow-up, das ist #8.

## Ansätze

1. **Prompts + Status `blocked`** (gewählt): klein, deckt das Issue ab und nutzt den bestehenden Mechanismus `needs-human`/`resume`. Nachteil: Die Wirkung hängt davon ab, dass sich das Modell an den Prompt hält.
2. **Der Workflow führt die `checks` vor den Reviewern selbst aus** und setzt bei Fehlern `blocked`: zuverlässiger, aber deutlich mehr Code. Der Workflow kann außerdem nicht unterscheiden, ob ein Check nicht ausführbar war oder ein Test rot ist. Zurückgestellt, bis sich zeigt, dass Ansatz 1 nicht reicht.

Gewählt von der Person: Ansatz 1.

## Design

**Modell (`model.mjs`)**
- `review` und `security` bekommen den Status `blocked`: `statuses: ['approved', 'changes_requested', 'blocked']`.
- Übergänge: `review.blocked → needs-human`, `security.blocked → needs-human`.
- `planFinish` braucht keine Änderung. `needs-human` setzt schon `resume` auf die aktuelle Phase, und die Iteration zählt nur bei Rückkehr zu `develop` hoch. Tests belegen das: `review`/`security` + `blocked` → Label `ai:needs-human`, `resume` = Phase, Iteration unverändert. `planResume` startet danach dieselbe Rolle.

**Prompts**
- `reviewer.md`:
  - Den letzten Testbericht des Testers im PR lesen. Jeden Hinweis und jedes nicht abgehakte Akzeptanzkriterium im Review einzeln bewerten (erfüllt mit Beleg oder required finding). Ein nicht oder nur teilweise erfülltes Kriterium ist immer required.
  - „Tests: meaningful“ wird konkret: mindestens einen nicht getesteten Fall nennen oder begründen, warum es keinen gibt.
  - Lässt sich ein Check nicht ausführen (Dienst läuft nicht, Befehl verweigert, Umgebung fehlt), nicht auf den Tester verlassen. Ein Check, der läuft und fehlschlägt, ist ein required finding (`changes_requested`). Ein Check, der nicht laufen kann, ergibt `blocked`.
  - Bei `blocked`: Ein **Issue**-Kommentar nennt den Check, die Fehlermeldung und was eine Person tun muss. Ein Kommentar der Person am Issue startet das Review neu. Kein `approved`, auch wenn alles andere passt.
  - Statuszeile: `approved` (keine required findings, alle Checks ausgeführt), `changes_requested` oder `blocked`.
- `security-reviewer.md`: gleiche Regel für Checks und `blocked`. Dazu mindestens ein nicht getesteter Sicherheitsfall (Missbrauch, Rechte, Eingaben) oder eine Begründung.
- `_common.md`: keine Änderung nötig, die erlaubten Status stehen in der Rolle.

**README und Vorlage**
- README: Status `blocked` im Ablaufdiagramm bzw. in der Übergangstabelle bei Reviewer und Security Reviewer. Kurzer Hinweis, dass ein Reviewer bei nicht ausführbaren Checks blockiert.
- README und Vorlagen-Kommentar beim Abschnitt „Project environment“: Die Setup-Schritte müssen alles, was die `checks` brauchen (z. B. eine lokale Datenbank), für **alle** Rollen starten. Die Reviewer dürfen nur die `checks` ausführen und können Dienste nicht selbst starten.

## Dem Umsetzenden überlassen

Genaue Formulierung der Prompts und der README, Platzierung der Tests in den bestehenden Testdateien.
