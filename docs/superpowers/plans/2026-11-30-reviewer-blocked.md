# Reviewer blockiert bei offenen Punkten (#10) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reviewer und Security Reviewer melden `approved` nur noch, wenn alle Kriterien erfüllt und alle Checks ausgeführt sind. Nicht ausführbare Checks führen über den neuen Status `blocked` zu `ai:needs-human`.

**Architecture:** Der neue Status `blocked` steht in `ROLES` von `model.mjs` und in der Übergangstabelle und führt nach `needs-human`. `planFinish`/`planResume`, die Validierung in `result.mjs` und die Statuszeile in `prompt.mjs` übernehmen ihn ohne eigene Änderung. Der Rest sind Rollen-Prompts und Dokumentation.

**Tech Stack:** Node 22 ESM, `node:test`, Markdown-Prompts.

**Spec:** `docs/superpowers/specs/2026-11-30-reviewer-blocked-design.md`

## Global Constraints

- Testlauf: `node --test '.github/ai/test/**/*.test.mjs' '.github/release/test/**/*.test.mjs'` (entspricht `npm test`; `npm` steht in dieser Umgebung nicht im PATH). Baseline: 140 Tests grün.
- Prompts auf Englisch, README auf Deutsch.
- Commit-Messages auf Englisch, Conventional Commits, **ohne** Co-Authored-By-Zeile.
- `blocked` gibt es nur bei `review` und `security`, nicht bei anderen Rollen.

## Review Focus

- `blocked` darf die Iteration nicht hochzählen, auch nicht bei Iteration 5 (kein `failed`). → Test in Task 1.
- Nach `blocked` muss `planResume` dieselbe Phase (`review` bzw. `security`) neu starten, nicht `requirements`. → Test in Task 1.
- Ein Ergebnis `blocked` von Tester oder Developer bleibt ungültig (`parseResult` lehnt ab). → Test in Task 1.
- Prompt: Ein Check, der läuft und rot ist, muss zu `changes_requested` führen, nicht zu `blocked`. Sonst parkt der Reviewer echte Fehler bei einer Person. → Formulierung in Task 2, im Review prüfen.
- Prompt: Den Grund für `blocked` muss ein **Issue**-Kommentar nennen, denn nur der startet die Rolle neu (`route.mjs` ignoriert PR-Kommentare). → Formulierung in Task 2.

---

### Task 1: Status `blocked` im Modell

**Files:**
- Modify: `.github/ai/lib/model.mjs` (ROLES.review/security.statuses, TRANSITIONS.review/security)
- Test: `.github/ai/test/model.test.mjs`, `.github/ai/test/finish.test.mjs`, `.github/ai/test/result.test.mjs`

**Interfaces:**
- Produces: `ROLES.review.statuses` und `ROLES.security.statuses` = `['approved', 'changes_requested', 'blocked']`; `transition('review'|'security', 'blocked') === 'needs-human'`.

- [ ] **Step 1: Tests schreiben**
  - `model.test.mjs`: in `table` die Zeilen `['review', 'blocked', 'needs-human']` und `['security', 'blocked', 'needs-human']` ergänzen. In `role statuses match the transition table` die Erwartung für review/security auf `['approved', 'changes_requested', 'blocked']` setzen. Neuer Test `only the reviewers know blocked`: `assert.throws(() => transition('test', 'blocked'))` und `assert.throws(() => transition('develop', 'blocked'))`.
  - `finish.test.mjs`, neuer Test `blocked review waits for a human without counting an iteration`: `planFinish(st('review', 5), 'review', ok('blocked'))` ergibt `addLabel === 'ai:needs-human'`, `removeLabel === 'ai:review'`, `state` deepEqual `st('needs-human', 5, 'review')`, `failureComment === null`, `markReady === false`. Danach `planResume(p.state)` ergibt `addLabel === 'ai:review'` und `state` deepEqual `st('review', 5)`. Derselbe Test für `security` (Iteration 2).
  - `result.test.mjs`, neuer Test: `parseResult('{"status":"blocked","summary":"x"}', 'review').ok === true`, und für Phase `test` `ok === false`.

- [ ] **Step 2: Tests laufen lassen, sie schlagen fehl**
  Run: Testbefehl aus den Global Constraints. Expected: FAIL in den neuen bzw. geänderten Tests (`No transition for phase "review" with status "blocked"`).

- [ ] **Step 3: Implementieren**
  In `model.mjs`: `blocked` an die `statuses` von review und security anhängen und `blocked: 'needs-human'` in `TRANSITIONS.review` und `TRANSITIONS.security` eintragen. Sonst nichts.

- [ ] **Step 4: Tests laufen lassen**
  Expected: alle grün, 140 plus die neuen Tests.

- [ ] **Step 5: Commit**
  `git add .github/ai/lib/model.mjs .github/ai/test/` · `git commit -m "feat(ai): reviewers can report blocked when a check cannot run"`

### Task 2: Prompts für Reviewer und Security Reviewer

**Files:**
- Modify: `.github/ai-roles/reviewer.md`, `.github/ai-roles/security-reviewer.md`
- Test: `.github/ai/test/prompt.test.mjs`

**Interfaces:**
- Consumes: Status `blocked` aus Task 1 (die Statuszeile im Prompt-Kontext kommt automatisch aus `ROLES`).

- [ ] **Step 1: Test schreiben**
  In `prompt.test.mjs` ein Test `reviewer prompts explain blocked`: Für `review` und `security` enthält der zusammengesetzte Prompt (`buildPrompt` bzw. die bestehende Hilfsfunktion der Datei) den Text `` `blocked` `` in der Statuszeile und in der Rollen-Datei den Satz-Teil `cannot run`. Vorher in der Datei nachsehen, wie bestehende Tests den Prompt erzeugen, und dieselbe Funktion nutzen.

- [ ] **Step 2: Test laufen lassen, er schlägt fehl** (die Rollen-Dateien enthalten `cannot run` noch nicht)

- [ ] **Step 3: `reviewer.md` umschreiben**, Inhalt laut Spec, Abschnitt „Prompts“:
  - Schritt 1 ergänzen: den letzten Testbericht des Testers im PR lesen.
  - Neuer Prüfpunkt **Test report and acceptance criteria**: Jeden Hinweis im Testbericht und jedes nicht abgehakte Akzeptanzkriterium im Review einzeln aufführen, als erfüllt (mit Beleg: Datei/Test) oder als required finding. Ein nicht oder nur teilweise erfülltes Kriterium ist immer required, auch wenn alle Tests grün sind.
  - Prüfpunkt Tests konkret: mindestens einen Fall nennen, der nicht getestet ist, oder begründen, warum es keinen gibt. Ist der Fall wichtig, ist er ein required finding.
  - Schritt 3 (Checks): Jeden Check selbst ausführen und sich nicht auf den Tester verlassen. Ein Check, der läuft und fehlschlägt, ist ein required finding. Ein Check, der **cannot run** (Dienst nicht erreichbar, Befehl verweigert, Werkzeug fehlt), ergibt `blocked`. Dann einen Issue-Kommentar (`gh issue comment`) mit Marker und Header schreiben: welcher Check, exakte Fehlermeldung, was eine Person tun muss, und dass ein Kommentar am Issue das Review neu startet. Kein `approved`, auch wenn sonst alles passt. Keine Review-Findings dazu erfinden.
  - Statuszeile: `approved` (keine required findings und alle Checks ausgeführt), `changes_requested` (mindestens ein required finding) oder `blocked` (ein Check kann nicht ausgeführt werden).
- [ ] **Step 4: `security-reviewer.md` analog anpassen**: Die Check-Regel mit `blocked` und dem Issue-Kommentar wie oben. Zusätzlich im Review mindestens einen nicht getesteten Sicherheitsfall nennen (Missbrauch, Rechte, Eingaben) oder begründen, warum es keinen gibt. Statuszeile wie oben.

- [ ] **Step 5: Tests laufen lassen**: alle grün.

- [ ] **Step 6: Commit**
  `git commit -m "feat(ai): reviewers check the test report and block on checks that cannot run"`

### Task 3: README und Vorlage

**Files:**
- Modify: `README.md` (Ablaufdiagramm ab ca. Zeile 116, Phasentabelle, Konfigurationsbeispiel ca. Zeile 290–300, Abschnitt „Einbindung“ ca. Zeile 339), `templates/workflows/ai-development.yml` (Kommentar „Project environment“)
- Test: `.github/ai/test/actions.test.mjs` (nur laufen lassen; prüft u. a. die Vorlage)

- [ ] **Step 1: README anpassen**
  - Diagramm: neben Review und Security Review einen Hinweis `blocked → ai:needs-human` (z. B. eine Zeile unter dem Diagramm: „Reviewer und Security Reviewer melden `blocked`, wenn sich ein Check nicht ausführen lässt. Das Issue wartet dann mit `ai:needs-human` auf eine Person, ein Kommentar am Issue startet die Rolle neu, ohne Iteration.“).
  - Phasentabelle bzw. Rollenbeschreibung des Reviewers: Er gleicht den Testbericht ab, ein offenes Akzeptanzkriterium ist required.
  - Konfigurationsbeispiel: `blocked: needs-human` bei `review` und `security`.
  - Abschnitt „Einbindung“, nach dem Punkt `tools`: Die Setup-Schritte müssen alles starten, was die `checks` brauchen (z. B. eine lokale Datenbank), und zwar für alle Rollen. Reviewer dürfen nur die `checks` ausführen und keine Dienste starten. Fehlt etwas, melden sie `blocked`.
- [ ] **Step 2: Vorlage**: Im Kommentar über „Project environment“ eine Zeile ergänzen: `# Start every service the checks need (e.g. a local database) here: the reviewers can run the checks but cannot start services.`
- [ ] **Step 3: Tests laufen lassen**: alle grün.
- [ ] **Step 4: Commit**
  `git commit -m "docs: describe the blocked status and that setup must start services for all roles"`
