# Review-Kategorie follow-up: Findings werden zu Issue-Entwürfen (#8)

## Warum

In TeamWorkTime wurden 32 von 34 optionalen Review-Hinweisen nie aufgegriffen, darunter eine RLS-Rechteausweitung. „Optional“ heißt in der Praxis „vergessen“. Wichtige Befunde außerhalb des Issue-Umfangs sollen als Issue-Entwurf erhalten bleiben. Das Issue deckt auch den Teil der Retrospektive (#7) ab, der nach der Entscheidung vom 2026-11-30 beim Workflow liegt.

## Ziele

- Drei Kategorien für Findings: **required** (blockiert), **follow-up** (richtig und wichtig, aber außerhalb des Issue-Umfangs), **optional** (Geschmacksfrage, darf folgenlos ignoriert werden).
- Security-Befunde ab Schweregrad medium sind required oder follow-up, nie optional.
- Follow-ups kommen strukturiert in `.ai-result.json`. Der Workflow sammelt sie über alle Durchläufe und legt die Issues erst bei `ready-to-merge` an, mit Duplikatprüfung.
- Ein Abschlusskommentar im PR, ohne Agent erzeugt: Status der Akzeptanzkriterien, angelegte bzw. kommentierte Follow-up-Issues, erledigte Follow-ups.

## Nicht-Ziele

- Keine Rolle Retrospektive (#7 bleibt offen).
- Keine Rechte für Rollen, Issues anzulegen. Das macht der Workflow.
- `ai:proposed` startet nichts. Erst eine Person setzt `ai-development`.

## Ansätze

1. **Workflow-geführt** (gewählt): Die Rollen melden, der Workflow speichert, prüft auf Duplikate und legt an. Die Rollen behalten kleine Rechte, Labels bleiben Sache des Workflows, und es entstehen keine veralteten Issues während der Iterationen.
2. Rollen legen Issues selbst per `gh issue create` an: verworfen. Das bräuchte mehr Rechte, und Follow-ups, die später im selben PR umgesetzt werden, würden zu veralteten Issues.

Für das Erledigen früherer Follow-ups: **IDs** (F1, F2, …) und `resolvedFollowUps`, statt dass jeder Lauf die komplette Liste neu meldet. Ein vergessenes „erledigt“ erzeugt nur einen überflüssigen Entwurf, ein vergessenes Neumelden würde den Punkt verlieren. Entscheidung von Claude, von der Person mit dem Design freigegeben.

## Design

**`.ai-result.json`** (nur Reviewer und Security Reviewer):
```json
{"status": "approved", "summary": "…",
 "followUps": [{"title": "…", "body": "…", "severity": "medium"}],
 "resolvedFollowUps": ["F2"]}
```
- Beide Felder sind optional. `title` und `body` sind nicht leere Strings, `severity` ist optional und einer der Werte `critical`, `high`, `medium`, `low`. `resolvedFollowUps` ist eine Liste von IDs der Form `F<n>`.
- Ungültige Felder oder die Felder bei einer anderen Rolle führen zu einem ungültigen Ergebnis, wie ein falscher Status.

**Sammeln (Workflow, `cmdFinish`)**: Bei gültigem Ergebnis werden neue Follow-ups mit fortlaufender ID und der Rolle als Quelle in den Abschnitt `## 📝 Follow-ups` des AI-Blocks übernommen. Der Abschnitt gehört nur dem Workflow, mit versteckten Daten wie bei `## 📊 AI Usage`. Gemeldete IDs werden als erledigt markiert. Unbekannte IDs werden ignoriert und geloggt. Der sichtbare Abschnitt listet ID, Titel, Schweregrad, Quelle und Status (offen / erledigt / Issue #n).

**Bei `ready-to-merge`**: Für jeden offenen Follow-up ohne Issue:
- Duplikatprüfung: offene Issues mit exakt gleichem Titel (ohne Beachtung der Groß- und Kleinschreibung), gefunden über `gh issue list --search "<Titel> in:title" --state open`. Gibt es eins, kommentiert der Workflow dort, mit Verweis auf Quell-Issue und PR.
- Sonst legt er ein Issue an: Titel wie gemeldet, Text = gemeldeter Text plus Herkunft (Quell-Issue, PR, Rolle, Schweregrad), Label `ai:proposed`.
- Die Issue-Nummer wird am Follow-up gespeichert. Ein erneuter Lauf legt deshalb nichts doppelt an.
- Danach folgt der Abschlusskommentar im PR (Englisch, wie die übrigen Workflow-Kommentare): die Akzeptanzkriterien aus der Checkliste im AI-Block (`- [x]` / `- [ ]`), die Follow-up-Issues (angelegt / kommentiert) und die erledigten Follow-ups.
- Fehler beim Anlegen werden geloggt und blockieren den Übergang nach `ready-to-merge` nicht.

**Prompts**: `reviewer.md` und `security-reviewer.md` beschreiben die drei Kategorien und das Format. Bereits gemeldete Follow-ups stehen im Abschnitt Follow-ups. Was im PR umgesetzt wurde, wird über `resolvedFollowUps` gemeldet, und nichts wird doppelt gemeldet. Security: ab medium required oder follow-up.

**Labels/README**: `ai:proposed` kommt in die Label-Liste von `init`. Die README beschreibt die Kategorien, den Abschnitt Follow-ups, `ai:proposed` und den Abschlusskommentar.

## Dem Umsetzenden überlassen

Modulschnitt (z. B. `lib/follow-ups.mjs`), genaue Texte von Abschnitt, Issue und Abschlusskommentar.
