# Review follow-ups (#8) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reviewer melden follow-up Findings strukturiert. Der Workflow sammelt sie im AI-Block, legt bei `ready-to-merge` Issue-Entwürfe (`ai:proposed`) mit Duplikatprüfung an und schreibt einen Abschlusskommentar in den PR.

**Architecture:** Neues reines Modul `lib/follow-ups.mjs` (Validierung, Merge, Abschnitt, Texte). `result.mjs` validiert damit. `github.mjs` bekommt drei gh-Wrapper. `cli.mjs` verbindet alles in `cmdFinish`. Basis-Branch: `feat/reviewer-test-report` (PR #16).

**Tech Stack:** Node 22 ESM, `node:test`, gh CLI.

**Spec:** `docs/superpowers/specs/2026-11-30-review-follow-ups-design.md`

## Global Constraints

- Testlauf: `node --test '.github/ai/test/**/*.test.mjs' '.github/release/test/**/*.test.mjs'`. Baseline auf diesem Branch: 148 grün.
- Follow-up-IDs: `F<n>`, fortlaufend ab `F1`, nie wiederverwendet.
- Severity-Werte: `critical`, `high`, `medium`, `low`.
- Label: `ai:proposed`.
- Workflow-Texte Englisch, README Deutsch, Commits ohne Co-Authored-By.

## Review Focus

- Ein erneuter `finish`-Lauf (Retry) darf keine Issues doppelt anlegen: Follow-ups mit `issue` werden übersprungen. → Test `publishable skips items with an issue or resolved` in Task 1.
- Duplikatprüfung nur bei exakt gleichem Titel (case-insensitive). Ein ähnlicher Titel aus der Volltextsuche ist kein Duplikat. → Test `findDuplicate matches exact titles only` in Task 1.
- Ein Titel mit Anführungszeichen darf die Suche nicht brechen: Sie werden für die Suche entfernt. → Test in Task 1 (`searchQuery`).
- `followUps` von Tester/Developer → ungültiges Ergebnis. → Test in Task 1.
- Ein Ergebnis ohne Follow-ups und ohne bestehenden Abschnitt verändert die Issue-Beschreibung nicht (kein leerer Abschnitt). → Test in Task 1.

---

### Task 1: Modul `follow-ups.mjs` und Validierung

**Files:** Create `.github/ai/lib/follow-ups.mjs`, `.github/ai/test/follow-ups.test.mjs`. Modify `.github/ai/lib/result.mjs`, `.github/ai/test/result.test.mjs`.

**Interfaces (Produces):**
- `parseFollowUpFields(data, phase) -> { error } | { followUps: Array<{title, body, severity?}>, resolved: string[] }`. Für Phasen außer `review`/`security` ist jedes der beiden Felder ein Fehler.
- `parseResult` gibt zusätzlich `followUps` und `resolved` zurück (leere Arrays, wenn nicht gemeldet).
- `readFollowUps(body) -> Item[]` mit `Item = {id, title, body, severity|null, source, status: 'open'|'resolved', issue: number|null, action: 'created'|'commented'|null}`.
- `mergeFollowUps(items, {followUps, resolved}, source) -> {items, unknown: string[]}`.
- `writeFollowUps(body, items) -> string`. Bei leerer Liste kein Abschnitt (ein bestehender wird entfernt). Marker `<!-- ai-follow-ups:start -->` / `<!-- ai-follow-ups:end -->`, Daten `<!-- ai-follow-ups-data: [...] -->`, Überschrift `## 📝 Follow-ups`, Platz vor dem Usage-Abschnitt bzw. der State-Zeile.
- `publishable(items) -> Item[]`: offen und ohne `issue`.
- `searchQuery(title) -> string`: `"<title ohne \">" in:title`.
- `findDuplicate(title, candidates: Array<{number,title}>) -> number|null`.
- `issueDraft(item, {issue, pr, repo}) -> {title, body}` und `duplicateComment(item, {issue, pr}) -> string`.
- `readCriteria(body) -> Array<{done: boolean, text}>`: Checklisten-Zeilen im AI-Block, außerhalb der Workflow-Abschnitte.
- `closingComment({criteria, items}) -> string`: beginnt mit `<!-- ai-agent -->`.

- [ ] **Step 1: Tests schreiben** (`follow-ups.test.mjs`, `result.test.mjs`):
  - `parseResult` mit `followUps:[{title:'T',body:'B',severity:'medium'}]` und `resolvedFollowUps:['F1']` für `review` → `ok`, Felder durchgereicht. Für `test` → `ok:false`, Fehler nennt `followUps`. Leerer `title`, `severity:'urgent'`, `resolvedFollowUps:['x1']`, `followUps:{}` → jeweils `ok:false`. Ohne Felder → `followUps:[]`, `resolved:[]`.
  - `mergeFollowUps([], {followUps:[a,b], resolved:[]}, 'Reviewer')` → IDs `F1`, `F2`, `status:'open'`, `source:'Reviewer'`. Danach mit `{followUps:[c], resolved:['F1','F9']}` → `F3` neu, `F1` resolved, `unknown:['F9']`.
  - Roundtrip: `readFollowUps(writeFollowUps(bodyMitAiBlock, items))` deepEqual `items`. Sichtbarer Text enthält `## 📝 Follow-ups` und `F1`. Zweimal schreiben ergibt genau einen Abschnitt. `writeFollowUps(body, [])` auf einen Body ohne Abschnitt → unverändert.
  - `publishable` überspringt `resolved` und Items mit `issue`.
  - `searchQuery('Fix "x" now')` → `"Fix x now" in:title`.
  - `findDuplicate('Fix Login', [{number:3,title:'fix login'},{number:4,title:'Fix login page'}])` → `3`. Mit nur `#4` → `null`.
  - `readCriteria` auf einem Body mit `- [x] A` und `- [ ] B` im AI-Block und `- [ ] außerhalb` oberhalb → zwei Einträge.
  - `closingComment` enthält die Kriterien mit ✅/❌, `#12 (created)` bzw. `#7 (commented)` und erledigte IDs.
- [ ] **Step 2: RED**.
- [ ] **Step 3: Implementieren.** `result.mjs` ruft `parseFollowUpFields` auf und hängt `followUps`/`resolved` an das ok-Ergebnis.
- [ ] **Step 4: GREEN**, ganze Suite.
- [ ] **Step 5: Commit** `feat(ai): follow-up findings in the result file and the AI block`

### Task 2: Workflow: sammeln, anlegen, Abschlusskommentar

**Files:** Modify `.github/ai/lib/github.mjs`, `.github/ai/cli.mjs`, `.github/ai/test/route.test.mjs`.

**Interfaces:**
- Consumes: alles aus Task 1.
- Produces (github.mjs): `searchIssues(query) -> Array<{number,title}>` (`gh issue list --search <query> --state open --json number,title`), `createIssue(title, body, labels: string[]) -> number` (`gh issue create … --body-file - --label …`, Nummer aus der URL am Ende der Ausgabe), `commentPr(nr, text)`.

- [ ] **Step 1: Test** in `route.test.mjs`: Das Label `ai:proposed` → `skip`. Erwartung: Der Test ist sofort grün, weil route nur auf Phasen-Labels reagiert. Er sichert den Spec-Punkt „ai:proposed startet nichts“ ab und ist Ruling-pflichtig, wenn er nicht grün ist.
- [ ] **Step 2: `cmdFinish`**: Bei `result.ok` und AI-Block `mergeFollowUps(readFollowUps(body), result, ROLES[phase].name)`, unbekannte IDs loggen, `writeFollowUps` vor `setIssueBody` anwenden. Bei `plan.markReady`, nach `prReady`: `publishFollowUps(issue, body)`. Für jedes `publishable` Item `findDuplicate(title, searchIssues(searchQuery(title)))`, dann `github.comment(dup, duplicateComment(…))` oder `createIssue(…, ['ai:proposed'])` nach `ensureLabels(['ai:proposed'])`. `issue`/`action` am Item setzen, die Beschreibung danach erneut lesen und mit `writeFollowUps` speichern. Abschließend `commentPr(pr, closingComment({criteria: readCriteria(body), items}))`. Alles in try/catch mit Log, nie fatal. `ALL_LABELS` bekommt `ai:proposed`.
- [ ] **Step 3: Syntax/Smoke**: `node --check .github/ai/cli.mjs` und die ganze Suite grün (cli.mjs hat keine Unit-Tests, die Logik steckt in Task 1).
- [ ] **Step 4: Commit** `feat(ai): create follow-up issues and a closing comment when the PR is ready`

### Task 3: Prompts und README

**Files:** Modify `.github/ai-roles/reviewer.md`, `.github/ai-roles/security-reviewer.md`, `README.md`, Test `.github/ai/test/prompt.test.mjs`.

- [ ] **Step 1: Test** `reviewer prompts know follow-up findings`: Für review und security enthält der Prompt `**follow-up**`, `followUps`, `resolvedFollowUps` und `Follow-ups`. Security enthält zusätzlich `medium or higher`.
- [ ] **Step 2: RED**.
- [ ] **Step 3: Prompts**: Kategorien required / follow-up / optional mit Definitionen aus der Spec. Follow-ups zusätzlich im Review nennen und in `.ai-result.json` als `followUps` (Format aus der Spec, Titel und Text in der Issue-Sprache, ein Follow-up pro Thema) melden. Vorher den Abschnitt Follow-ups im AI-Block lesen: Bereits gemeldete Punkte nicht noch einmal melden, im PR umgesetzte als `resolvedFollowUps` melden. Security: Findings mit severity medium or higher sind required oder follow-up, nie optional. Den Abschnitt Follow-ups gehört dem Workflow: in `_common.md` zu den Abschnitten ergänzen, die Rollen nie ändern.
- [ ] **Step 4: README**: Abschnitt „Kategorien von Review-Findings und Follow-ups“, `ai:proposed` in die Label-Tabelle.
- [ ] **Step 5: GREEN**, ganze Suite. **Commit** `feat(ai): reviewers report follow-up findings; docs`
