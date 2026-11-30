# Tester adversarial mit Gegenprobe (#9) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Tester schreibt eigene Angriffstests, prüft neue Tests per Gegenprobe gegen `origin/main` und meldet offene Kriterien immer als `tests_failed`. Bricht ein Lauf mitten in der Gegenprobe ab, sichert der Workflow nie zurückgesetzten Produktionscode.

**Architecture:** In `git.mjs` erkennt `saveWip` die Markierung `.ai-baseline` und setzt vorher auf `HEAD` zurück. Der Rest ist Prompt (`tester.md`) und README.

**Tech Stack:** Node 22 ESM, `node:test`, git.

**Spec:** `docs/superpowers/specs/2026-11-30-tester-adversarial-design.md`

## Global Constraints

- Testlauf: `node --test '.github/ai/test/**/*.test.mjs' '.github/release/test/**/*.test.mjs'`. Baseline: 140 Tests grün.
- Markierungsdatei: `.ai-baseline` im Repository-Root.
- Prompts auf Englisch, README auf Deutsch, Commits auf Englisch ohne Co-Authored-By.

## Review Focus

- Abbruch während der Gegenprobe: Eine von `main` zurückgesetzte, geänderte Datei **und** eine gelöschte, auf dem Branch neu angelegte Datei dürfen nicht in den WIP-Commit gelangen. → Test in Task 1.
- `.ai-baseline` selbst wird nie committet, auch ohne Abbruch (`git add -A` durch saveWip). → Test in Task 1.
- Ohne Markierung bleibt `saveWip` unverändert: Unfertige Änderungen werden committet und gepusht. → Test in Task 1.
- Prompt: Die Gegenprobe darf erst nach Commit und Push der Tests laufen, und danach wird nichts mehr committet. → Formulierung in Task 2.
- Prompt: Tests, die ohne neue Produktionsdateien nicht kompilieren, gelten als rot (in Ordnung), nicht als Fehler des Testers. → Formulierung in Task 2.

---

### Task 1: Absicherung in `saveWip`

**Files:**
- Modify: `.github/ai/lib/git.mjs`
- Create: `.github/ai/test/git.test.mjs`

**Interfaces:**
- Produces: `export const BASELINE_MARKER = '.ai-baseline'`; `saveWip(branch, message, { cwd } = {})` mit unveränderter Rückgabe `{ sha, committed } | null`. `cwd` ist standardmäßig `process.cwd()`, und alle git-Aufrufe in der Datei nutzen sie.

- [ ] **Step 1: Test schreiben** (`git.test.mjs`): Im Temp-Verzeichnis (`mkdtempSync(join(tmpdir(), 'ai-git-'))`) ein Bare-Remote `remote.git` und einen Klon `work` anlegen. `main` mit `lib.txt` = `a` und `lib.test.txt` pushen, dann Branch `ai/issue-1` mit `lib.txt` = `b` und neuer Datei `new.txt` committen und pushen. git user.name/email lokal setzen.
  - `discards a counter-check in progress`: In `work` die Datei `.ai-baseline` schreiben, `git restore --source=main --worktree -- lib.txt new.txt` ausführen und eine untracked Testdatei `extra.test.txt` anlegen. `saveWip('ai/issue-1', 'wip: x', { cwd: work })` gibt `null` zurück (nichts zu sichern). Danach gilt im Klon: `lib.txt` = `b`, `new.txt` existiert, `.ai-baseline` existiert nicht. Im Remote ist `git show ai/issue-1:lib.txt` = `b`.
  - `never commits the marker`: Ohne Restore nur `.ai-baseline` und eine Änderung an `lib.test.txt` anlegen. `saveWip` → Rückgabe `null`, Remote-Branch unverändert (die Änderung verwirft die Absicherung bewusst, wie in der Spec).
  - `saves unfinished work without a marker`: `lib.txt` = `c` schreiben. `saveWip` → `committed === true`, `git show ai/issue-1:lib.txt` im Remote = `c`.
- [ ] **Step 2: RED**: Testlauf. Expected: FAIL (`BASELINE_MARKER` fehlt bzw. die zurückgesetzte Datei wird gepusht).
- [ ] **Step 3: Implementieren**: `git(args, cwd)` bekommt `cwd`. `.ai-baseline` kommt zu `NEVER_COMMIT`. Existiert in `saveWip` die Datei `join(cwd, BASELINE_MARKER)`, dann: `git restore --source=HEAD --staged --worktree -- .`, Markierung mit `rmSync` entfernen und **ohne** `git add`/Commit direkt zum Push-Teil (nur bereits committete, ungepushte Commits). Untracked Dateien bleiben liegen, werden aber nicht committet (kein `git clean`). Ohne Markierung bleibt der Ablauf wie bisher.
- [ ] **Step 4: GREEN**: Testlauf, alle grün.
- [ ] **Step 5: Commit** `feat(ai): never save a counter-check in progress as unfinished work`

### Task 2: Prompt `tester.md`

**Files:**
- Modify: `.github/ai-roles/tester.md`
- Test: `.github/ai/test/prompt.test.mjs`

**Interfaces:**
- Consumes: Markierung `.ai-baseline` aus Task 1.

- [ ] **Step 1: Test** `tester prompt is adversarial and runs a counter-check`: `buildPrompt('test', ctx, rolesDir)` enthält `.ai-baseline`, `git restore --source=origin/main --worktree`, `git restore --source=HEAD --worktree -- .`, `What I tried to break` und `partly met`.
- [ ] **Step 2: RED**.
- [ ] **Step 3: `tester.md` neu schreiben** laut Spec, Abschnitt „Design“:
  - Schritte: lesen → Kriterien den Tests zuordnen, fehlende ergänzen → mindestens ein eigener Angriffstest (Grenzwerte, Missbrauch, Nebenläufigkeit, Rechte, Fehlerpfade; nicht bestehende Fälle wiederholen) → Checks → Testdateien per Pfad committen und pushen (nie `git add -A`) → Gegenprobe (5 Schritte aus der Spec, als letzter Schritt, danach nichts mehr committen) → Bericht → History.
  - Bericht: Zuordnung, Fehlschläge mit Meldung, Zeile „What I tried to break“ (in der Issue-Sprache ausgeben), Gegenprobe mit „tests nothing new“-Markierung, To-dos für den Developer. „No tests added“ nur mit konkreter Begründung.
  - Status: `tests_failed`, wenn ein Test fehlschlägt oder ein Kriterium nicht oder nur teilweise erfüllt ist (das Kriterium nennen). Ein Test, der in der Gegenprobe grün ist, allein ist kein `tests_failed`.
- [ ] **Step 4: GREEN**.
- [ ] **Step 5: Commit** `feat(ai): tester writes attacking tests and counter-checks new tests against main`

### Task 3: README

**Files:** Modify: `README.md` (nach „Freigabe der Anforderungen“ bzw. vor „Rücksprünge“)

- [ ] **Step 1:** Abschnitt `### Test: Angriffstests und Gegenprobe`: eigener Angriffstest pro PR, Gegenprobe gegen `origin/main` (wie, und dass grüne Tests als „prüft nichts Neues“ markiert werden), offenes oder teilweise erfülltes Kriterium = `tests_failed`, Absicherung über `.ai-baseline` bei Abbruch.
- [ ] **Step 2:** Testlauf grün.
- [ ] **Step 3: Commit** `docs: describe attacking tests and the counter-check`
