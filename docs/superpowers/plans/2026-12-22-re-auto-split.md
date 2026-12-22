# Automatischer Split durch den Requirements Engineer – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mit `allow_split: 'true'` kürzt der Requirements Engineer ein zu großes Issue auf Teil 1, der Orchestrator legt die weiteren Teile an und startet sie nacheinander, jeweils nach dem Merge des Vorgängers.

**Architecture:** Der Agent meldet die Teile in `.ai-result.json` (`split`). `finish` legt sie in umgekehrter Reihenfolge an, jeder mit Vermerk `<!-- ai-split next=N -->` auf seinen Nachfolger; das Ursprungsissue hält `next` im Zustand. Ein neues Ereignis `issues.closed` (Grund `completed`) wird in `route` zur Aktion `chain`, die `ai-development` am Nachfolger setzt. Reine Logik in `lib/split.mjs`, gh-Aufrufe nur in `cli.mjs`.

**Tech Stack:** Node 22 ESM, `node:test`, gh CLI, GitHub composite actions.

**Spec:** `docs/superpowers/specs/2026-12-22-re-auto-split-design.md`

## Global Constraints

- Branch `feat/re-auto-split` (von `origin/main`), Tests mit `npm test`, alle grün vor jedem Commit.
- Input `allow_split`, Standard `'false'`; nur der exakte Wert `'true'` schaltet ein. Umgebungsvariable `AI_ALLOW_SPLIT`.
- Vermerk exakt `<!-- ai-split next=<Nummer> -->`.
- Schwelle unverändert aus der Rolle: mehr als 10 Akzeptanzkriterien oder mehr als 2 Schichten mit neuer Logik.
- Orchestrator-Kommentare beginnen mit `AGENT_MARKER` und sind Englisch; Texte, die der Agent schreibt, in der Issue-Sprache.
- Kette nur bei `state_reason === 'completed'`; nie ein Label an einem geschlossenen Nachfolger oder einem, der `ai-development` schon hat.
- Kein Issue doppelt: Fortschritt nach jedem `createIssue` im Zustand speichern.
- Actions bleiben projektneutral (Test `actions contain nothing project-specific`).

## Review Focus

- `finish` ohne Split (Schalter aus oder kein `split`) darf vorhandene Zustandsfelder (`next`, `splitDone`) nicht verlieren: heute baut `planFinish` den Zustand neu und würde `next` löschen, die Kette risse ab. Test in Task 3.
- Agent liefert `split` als leere Liste oder mit leerem Titel: kein Issue, kein Fehlschlag des Laufs, nur Warnung. Test in Task 1.
- Lauf bricht nach Teil n, vor Teil n−1 ab; der nächste `finish` (Retry) legt Teil n nicht erneut an. Test in Task 3.
- Issue mit Nachfolger wird ohne Merge geschlossen (`not_planned`) oder wieder geöffnet und erneut geschlossen, wenn der Nachfolger schon läuft: kein zweites Label. Test in Task 4.
- Bug-Issue oder Feedback-Runde nach einem Split: der RE splittet nicht erneut (`splitDone`). Test in Task 2.

---

### Task 1: Reine Split-Logik und Validierung des Ergebnisses

**Files:**
- Create: `.github/ai/lib/split.mjs`
- Modify: `.github/ai/lib/result.mjs`
- Test: `.github/ai/test/split.test.mjs`, `.github/ai/test/result.test.mjs`

**Interfaces:**
- Produces (`split.mjs`):
  - `splitMarker(next: number) -> string` → `<!-- ai-split next=53 -->`
  - `readSplitMarker(body: string) -> number | null`
  - `chainNext(state: object | null, body: string) -> number | null`: `state.next`, sonst Vermerk im Text, sonst `null`
  - `parseSplit(value) -> { parts: {title, body}[] } | { warning: string }`: Array mit mindestens einem Element, jedes mit nicht-leerem `title` und `body` (Strings, getrimmt), sonst `warning`
  - `nextSplitStep(parts, state) -> { index: number, next: number | null } | null`: Teile werden von hinten angelegt; `created = state.splitCreated ?? []` (Nummern in Anlegereihenfolge, also letzter Teil zuerst). Liefert `null`, wenn `created.length === parts.length`. Sonst `index = parts.length - 1 - created.length`, `next = created.at(-1) ?? state.next ?? null`
  - `partBody(part, { origin, next, position, total }) -> string`: `part.body`, Leerzeile, `Part <position> of <total>, split from #<origin>. Starts automatically when the previous part is merged.`, plus `splitMarker(next)` in eigener Zeile, wenn `next`
  - `splitComment(createdInOrder: number[]) -> string`: `AGENT_MARKER`, dann `**Split:** this issue was cut to part 1. Parts in order: #51, #52.`, Leerzeile, `#51 starts when this issue is merged, every further part when its predecessor is merged.`
- Produces (`result.mjs`): `parseResult` liefert bei Phase `requirements` und gültigem `split` zusätzlich `split: parts`; bei ungültigem `split` das Ergebnis ohne `split` und `splitWarning: string` (Lauf bleibt `ok`).

- [ ] **Step 1: Tests schreiben** (`split.test.mjs`)
  - `readSplitMarker('x\n<!-- ai-split next=53 -->')` → `53`; ohne Vermerk → `null`
  - `chainNext({ next: 51 }, '<!-- ai-split next=60 -->')` → `51`; `chainNext({}, '<!-- ai-split next=60 -->')` → `60`; `chainNext(null, '')` → `null`
  - `parseSplit([])`, `parseSplit([{ title: ' ', body: 'b' }])`, `parseSplit('x')` → haben `warning`; `parseSplit([{ title: 'T', body: 'B' }])` → `{ parts: [{ title: 'T', body: 'B' }] }`
  - `nextSplitStep(p3, {})` → `{ index: 2, next: null }`; `nextSplitStep(p3, { next: 90 })` → `{ index: 2, next: 90 }`; `nextSplitStep(p3, { splitCreated: [12] })` → `{ index: 1, next: 12 }`; `nextSplitStep(p3, { splitCreated: [12, 11, 10] })` → `null`
  - `partBody({ title: 'T', body: 'B' }, { origin: 7, next: 12, position: 2, total: 3 })` enthält `split from #7` und endet mit `<!-- ai-split next=12 -->`; ohne `next` kein Vermerk
  - `splitComment([11, 12])` beginnt mit `AGENT_MARKER` und enthält `#11, #12`
- [ ] **Step 2: Tests in `result.test.mjs`**: `requirements` mit gültigem `split` → `result.split` gesetzt; mit `split: []` → `ok: true`, kein `split`, `splitWarning` gesetzt; Phase `develop` mit `split` → kein `split`.
- [ ] **Step 3: `npm test`** → neue Tests FAIL (Modul fehlt).
- [ ] **Step 4: `split.mjs` implementieren, `parseResult` erweitern.**
- [ ] **Step 5: `npm test`** → PASS.
- [ ] **Step 6: Commit** `feat(ai): split helpers and validation of the split result`

### Task 2: Prompt mit Schalter

**Files:**
- Modify: `.github/ai/lib/prompt.mjs`, `.github/ai/cli.mjs` (`cmdPrompt`, Kopfkommentar um `AI_ALLOW_SPLIT`), `run/action.yml` (Input + Env in „Build prompt“)
- Test: `.github/ai/test/prompt.test.mjs`, `.github/ai/test/actions.test.mjs`

**Interfaces:**
- Consumes: `ctx` von `buildPrompt` bekommt `allowSplit: boolean`, `splitDone: boolean`.
- Produces: exportierte Konstante `SPLIT_TEXT` in `prompt.mjs`; Input `allow_split` in `run/action.yml`, als `AI_ALLOW_SPLIT` an „Build prompt“ und „Finish“.

- [ ] **Step 1: Tests** (`prompt.test.mjs`): `buildPrompt('requirements', { ...ctx, allowSplit: true, splitDone: false }, ROLES_DIR)` enthält `SPLIT_TEXT`; mit `allowSplit: false` oder `splitDone: true` nicht; `buildPrompt('develop', { ...ctx, allowSplit: true, checks: ['x'] })` nicht. `SPLIT_TEXT` enthält `"split"`, `.ai-result.json`, `first part` und `do not create issues`.
- [ ] **Step 2: Test** (`actions.test.mjs`): `run/action.yml` enthält `allow_split:`, `default: 'false'` im Block von `allow_split` und zweimal `AI_ALLOW_SPLIT: ${{ inputs.allow_split }}`.
- [ ] **Step 3: `npm test`** → FAIL.
- [ ] **Step 4: Implementieren.** `SPLIT_TEXT` (Englisch, wie die Rollentexte) ersetzt Schritt 4 der Rolle über der Schwelle: Anforderungen und Akzeptanzkriterien im AI-Block auf Teil 1 kürzen; die weiteren Teile in Bauordnung als `"split": [{ "title": "...", "body": "..." }]` in `.ai-result.json` melden, `body` in der Issue-Sprache mit Umfang, Abhängigkeiten und Akzeptanzkriterien-Entwurf; keine Issues selbst anlegen, der Workflow legt sie an und startet sie nacheinander; in der Freigabe-Anfrage statt „Proposal: split“ einen Abschnitt „Split“ (Issue-Sprache) mit den Teilen. Angehängt in `buildPrompt` nur bei `phase === 'requirements' && ctx.allowSplit && !ctx.splitDone`. Ist `splitDone` wahr und der Schalter an, hängt ein Satz an: `This issue was already split. Do not split it again and do not propose a split.` `cmdPrompt` setzt `allowSplit: process.env.AI_ALLOW_SPLIT === 'true'`, `splitDone: state?.splitDone === true`.
- [ ] **Step 5: `npm test`** → PASS.
- [ ] **Step 6: Commit** `feat(ai): requirements engineer splits large issues when allow_split is on`

### Task 3: Teile in `finish` anlegen

**Files:**
- Modify: `.github/ai/lib/finish.mjs` (`planFinish` behält übrige Zustandsfelder), `.github/ai/cli.mjs` (`cmdFinish`, neue Funktion `createSplit`), `.github/ai/lib/github.mjs` (`getIssue` liefert auch `state`)
- Test: `.github/ai/test/finish.test.mjs`, neu `.github/ai/test/split-cli.test.mjs`

**Interfaces:**
- Consumes: Task 1 (`nextSplitStep`, `partBody`, `splitComment`), `result.split`.
- Produces: Zustandsfelder `next: number`, `splitDone: true`, während des Anlegens `splitCreated: number[]` (nach Abschluss entfernt). `github.getIssue(nr) -> { body, labels, state }` mit `state` `'OPEN' | 'CLOSED'`.

- [ ] **Step 1: Test** (`finish.test.mjs`): `planFinish({ ...st('requirements'), next: 51, splitDone: true }, 'requirements', ok('done')).state` hat `next: 51` und `splitDone: true`; die bestehenden `deepEqual`-Tests bleiben unverändert grün.
- [ ] **Step 2: Test** (`split-cli.test.mjs`): eigener Fake-gh, der Issues als Dateien `issue-<n>.md` hält, `issue create` mit fortlaufender Nummer ab 100 beantwortet (`https://github.com/o/r/issues/<n>`) und Aufrufe in `calls.log` protokolliert. Fälle für `finish requirements 7` mit Ergebnis `{ status: 'done', summary: 's', split: [A, B, C] }`:
  - `AI_ALLOW_SPLIT=true`: drei Issues angelegt, Reihenfolge der Titel C, B, A; Text von #101 (B) endet mit `<!-- ai-split next=100 -->`, #102 (A) mit `next=101`, #100 (C) ohne Vermerk; Zustand von #7 hat `next: 102`, `splitDone: true`, kein `splitCreated`; ein Kommentar mit `#102, #101, #100`; Label `ai:awaiting-approval` an #7.
  - Zustand vorher `{ next: 90 }`: #100 (C) endet mit `next=90`.
  - Zustand vorher `{ splitCreated: [100] }`: nur zwei neue Issues (B, A), B mit `next=100`.
  - `AI_ALLOW_SPLIT` leer: kein `issue create`.
  - Zustand vorher `splitDone: true`: kein `issue create`.
- [ ] **Step 3: `npm test`** → FAIL.
- [ ] **Step 4: Implementieren.** `planFinish`: `state: { ...current, phase: next, iteration, resume: … }`. In `cmdFinish` nach dem Schreiben des Zustands und vor `swapLabels`: wenn `phase === 'requirements' && result.ok && result.split && process.env.AI_ALLOW_SPLIT === 'true' && !state.splitDone`, dann `createSplit(issue, result.split)`; `result.splitWarning` nur loggen. `createSplit`: Schleife über `nextSplitStep` mit jeweils frisch gelesenem Zustand; nach jedem `createIssue` `splitCreated` per `writeState` speichern; am Ende `next = splitCreated.at(-1)`, `splitDone: true`, `splitCreated` entfernen, `splitComment([...splitCreated].reverse())` posten. Fehler werden geloggt und brechen den Lauf nicht ab (wie `publishFollowUps`); `splitDone` wird dann nicht gesetzt, ein Retry setzt fort.
- [ ] **Step 5: `npm test`** → PASS.
- [ ] **Step 6: Commit** `feat(ai): create the split parts as a chain of issues`

### Task 4: Kette starten (`issues.closed`) und Vermerk bei `init`

**Files:**
- Modify: `.github/ai/lib/route.mjs`, `.github/ai/lib/issue-body.mjs` (`initAiBlock`), `.github/ai/cli.mjs` (`cmdInit`, neues Kommando `chain`), `route/action.yml`
- Test: `.github/ai/test/route.test.mjs`, `.github/ai/test/issue-body.test.mjs`, `.github/ai/test/split-cli.test.mjs`, `.github/ai/test/actions.test.mjs`

**Interfaces:**
- Consumes: `chainNext`, `readSplitMarker` (Task 1), `getIssue().state` (Task 3).
- Produces: `route('issues', { action: 'closed', issue: { state_reason: 'completed' } })` → `{ action: 'chain' }`, sonst `skip` mit Grund. `initAiBlock(body, branch, { next } = {})` schreibt `next` in den Anfangszustand, wenn gesetzt. CLI `chain <issue>`.

- [ ] **Step 1: Tests** (`route.test.mjs`): `closed` + `completed` → `{ action: 'chain' }`; `closed` + `not_planned` → `skip`; `closed` mit `issue.pull_request` → `skip`.
- [ ] **Step 2: Test** (`issue-body.test.mjs`): `readState(initAiBlock('T\n<!-- ai-split next=5 -->', 'b', { next: 5 })).next === 5`; ohne Option kein `next`.
- [ ] **Step 3: Tests** (`split-cli.test.mjs`): `chain 7` mit `next: 8` im Zustand und #8 offen ohne Label → `--add-label ai-development` an #8; #8 geschlossen → kein Label; #8 hat schon `ai-development` → kein Label; #7 ohne `next` und ohne Vermerk → kein Aufruf. `init 8` mit Vermerk `next=9` im Text → Zustand von #8 hat `next: 9`.
- [ ] **Step 4: Test** (`actions.test.mjs`): `route/action.yml` führt `chain` in der Liste des Schritts „Resume, approve or revise“ (z. B. `"resume","approve","revise","chain"`).
- [ ] **Step 5: `npm test`** → FAIL.
- [ ] **Step 6: Implementieren.** `route`: Zweig für `payload.action === 'closed'` vor der `labeled`-Prüfung. `cmdChain(issue)`: Zustand des Issues lesen (live über `issueBody`), `chainNext`; Nachfolger mit `getIssue` prüfen; `ensureLabels([TRIGGER_LABEL])`, `addLabel(next, TRIGGER_LABEL)`; jede Entscheidung loggen. `cmdInit`: `initAiBlock(body, branch, { next: readSplitMarker(body) ?? undefined })`. Schritt in `route/action.yml` umbenennen zu „Resume, approve, revise or chain“.
- [ ] **Step 7: `npm test`** → PASS.
- [ ] **Step 8: Commit** `feat(ai): start the next split part when its predecessor is merged`

### Task 5: Vorlage und README

**Files:**
- Modify: `templates/workflows/ai-development.yml`, `README.md`
- Test: `.github/ai/test/actions.test.mjs`

- [ ] **Step 1: Test**: Vorlage enthält `types: [labeled, closed]`, `allow_split:` (auskommentiert oder `'false'`) und im `run-name` `github.event.action == 'closed' && 'Chain'` vor den Label-Fällen.
- [ ] **Step 2: `npm test`** → FAIL.
- [ ] **Step 3: Vorlage anpassen; README**: Absatz in „Freigabe der Anforderungen“ (Zeile ~165) ergänzen: mit `allow_split: 'true'` splittet der RE selbst, die Teile entstehen als Issues und starten nacheinander nach dem Merge des Vorgängers; nur bei Schließen als erledigt, nicht bei `not_planned`. Workflow braucht `issues.types: [labeled, closed]`. Eintrag in der Input-Liste von `run` neben `skip_bug_approval`, falls vorhanden, sonst neben `tools`.
- [ ] **Step 4: `npm test`** → PASS.
- [ ] **Step 5: Commit** `docs: allow_split in template and README`

### Task 6: Abschluss (Mensch und TeamWorkTime)

- [ ] **Step 1:** Branch pushen, PR gegen `main` mit Label `release:feature` (ergibt v2.7.0). Merge durch den Menschen.
- [ ] **Step 2:** In TeamWorkTime, eigener Branch, `.github/workflows/ai-development.yml`: `issues.types: [labeled, closed]`, `run-name`-Fall `github.event.action == 'closed' && 'Chain'`, beim `run`-Schritt `allow_split: 'true'`. Commit, Push, PR; Merge durch den Menschen nach dem Release.
