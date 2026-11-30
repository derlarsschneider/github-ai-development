# Requirements Engineer: Größe und Risiken (#12) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die Freigabe-Anfrage des Requirements Engineers enthält bei großen Issues einen Aufteilungsvorschlag und immer die 1 bis 3 riskantesten Annahmen, bei Rechenregeln mit einem durchgerechneten Beispiel.

**Architecture:** Nur der Rollen-Prompt `requirements-engineer.md` und die README ändern sich. Ein Prompt-Test sichert die Begriffe ab.

**Tech Stack:** Markdown-Prompts, `node:test`.

**Spec:** `docs/superpowers/specs/2026-11-30-re-size-and-risks-design.md`

## Global Constraints

- Testlauf: `node --test '.github/ai/test/**/*.test.mjs' '.github/release/test/**/*.test.mjs'`.
- Schwelle wörtlich: more than 10 acceptance criteria or more than 2 layers with new logic.
- Prompt Englisch, README Deutsch, Commits ohne Co-Authored-By.

## Review Focus

- Der Prompt darf den Requirements Engineer nicht dazu bringen, Issues anzulegen. Er liefert nur Titel und Text zum Kopieren. → Formulierung prüfen.
- Ein Issue unter der Schwelle bekommt keinen Aufteilungsabschnitt. → Formulierung prüfen.
- Das durchgerechnete Beispiel muss den Requirements Engineer eine unplausible Regel vor der Freigabe korrigieren lassen. → Formulierung prüfen.

---

### Task 1: Prompt, Test, README

**Files:** Modify `.github/ai-roles/requirements-engineer.md`, `README.md` (Abschnitt „Freigabe der Anforderungen“), Test `.github/ai/test/prompt.test.mjs`.

- [ ] **Step 1: Test** `requirements engineer estimates size and highlights risky assumptions`: `buildPrompt('requirements', ctx, rolesDir)` enthält `more than 10 acceptance criteria`, `more than 2 layers`, `Proposal: split`, `Please check especially`, `worked example` und `never create issues`.
- [ ] **Step 2: RED**.
- [ ] **Step 3: Prompt**: Neuer Abschnitt `## 4. Estimate the size` zwischen Schritt 3 und der Freigabe (diese wird zu 5) mit Inhalt laut Spec. Der Freigabe-Abschnitt bekommt die Punkte „Please check especially“ (1 bis 3, mit worked example bei Rechenregeln, Regel vorher korrigieren, falls die Rechnung unplausibel ist) und, nur über der Schwelle, „Proposal: split“.
- [ ] **Step 4: README**: Absatz in „Freigabe der Anforderungen“.
- [ ] **Step 5: GREEN**, ganze Suite. **Commit** `feat(ai): requirements engineer proposes a split for large issues and highlights risky assumptions`
