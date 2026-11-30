# Tester adversarial mit Gegenprobe gegen main (#9)

## Warum

In 15 KI-PRs von TeamWorkTime meldete der Tester keinen einzigen Fehler. Neue Tests gab es nur in 7 PRs, meist ordnete er die Kriterien den Tests des Developers zu. In PR 54 meldete er `tests_passed`, obwohl er selbst ein nicht erfülltes Akzeptanzkriterium beschrieb. Der Tester soll Fehler finden, und zwar bevor Review und Mensch sie sehen.

## Ziele

- Der Tester schreibt pro PR mindestens einen eigenen Test, der versucht, die Implementierung zu brechen (Grenzwerte, Missbrauch, Nebenläufigkeit, Rechte, Fehlerpfade). „Keine Tests ergänzt“ ist nur mit konkreter Begründung zulässig.
- **Gegenprobe:** Die neuen Tests von Developer und Tester laufen einmal gegen den Produktionscode von `origin/main`. Ein neuer Test, der dort ebenfalls grün ist, wird im Bericht als „prüft nichts Neues“ markiert.
- Ein nicht oder nur teilweise erfülltes Akzeptanzkriterium bedeutet immer `tests_failed`, auch ohne roten Test. Der Bericht nennt das Kriterium.
- Der Bericht enthält die Zeile „Was ich zu brechen versucht habe“.

## Nicht-Ziele

- Ein Test, der in der Gegenprobe grün ist, führt nicht automatisch zu `tests_failed`. Er wird markiert, und der Reviewer bewertet ihn (seit #10 gleicht er den Testbericht ab).
- Keine projektspezifische Erkennung von Testdateien im Workflow.

## Ansätze

1. **Der Tester macht die Gegenprobe im Arbeitsverzeichnis, der Workflow sichert ab** (gewählt). Genau pro Test. Kostet den Tester einige Turns und braucht eine kleine Absicherung in `saveWip`.
2. **Der Workflow macht die Gegenprobe in einem eigenen Worktree**: deterministisch, aber nur für die ganze Suite aussagekräftig, nicht pro Test. Damit lässt sich „dieser Test prüft nichts Neues“ nicht feststellen.
3. `git worktree` durch den Tester: verworfen, weil Rollen kein `cd` verwenden dürfen und Check-Befehle im aktuellen Verzeichnis laufen.

Gewählt von der Person: Ansatz 1.

## Design

**Gegenprobe (im Prompt `tester.md`)**, als letzter Schritt, nachdem die eigenen Tests committet und gepusht sind:
1. Die Markierungsdatei `.ai-baseline` im Repository-Root mit `Write` anlegen (Inhalt beliebig, z. B. `counter-check running`).
2. Die geänderten Produktionsdateien bestimmen: `git diff --name-only origin/main...HEAD` ohne Testdateien.
3. `git restore --source=origin/main --worktree -- <Produktionsdateien>`. Geänderte Dateien bekommen damit den Stand von `main`, auf dem Branch neu angelegte Dateien verschwinden. (Ausprobiert in einem Wegwerf-Repo.)
4. Die neuen und geänderten Tests ausführen, wenn möglich einzeln, und notieren, welche grün sind. Ein Test, der wegen fehlender Produktionsdateien nicht kompiliert, gilt als rot und damit als in Ordnung.
5. `git restore --source=HEAD --worktree -- .` stellt alles wieder her. Mit `git status` prüfen, dass nur `.ai-baseline` als untracked übrig ist. Nach der Gegenprobe nichts mehr committen.

**Absicherung im Workflow (`.github/ai/lib/git.mjs`)**
- `.ai-baseline` kommt zu `NEVER_COMMIT`.
- `saveWip`: Existiert `.ai-baseline`, wird vor dem Sichern der Arbeitsstand auf `HEAD` zurückgesetzt (`git restore --source=HEAD --staged --worktree -- .`) und die Markierung entfernt. Ein Lauf, der mitten in der Gegenprobe abbricht, sichert damit nie den zurückgesetzten Produktionscode. Nicht committete Teständerungen gehen dabei verloren. Das ist vertretbar, weil die Gegenprobe erst nach Commit und Push läuft.
- Dazu ein Test mit einem temporären Git-Repo und einem Bare-Remote: Mit Markierung und zurückgesetzter Datei pusht `saveWip` nichts Zurückgesetztes. Ohne Markierung bleibt das Verhalten wie bisher. Dafür bekommt der Git-Helfer eine optionale `cwd`.

**Prompt `tester.md`, übrige Punkte**
- Mindestens ein eigener Angriffstest pro PR, mit Kategorien als Anregung. „Keine Tests ergänzt“ nur mit konkreter Begründung im Bericht.
- Eigene Testdateien beim Commit per Pfad hinzufügen, nicht mit `git add -A`.
- Statusregel: `tests_failed`, wenn ein Test fehlschlägt **oder** ein Akzeptanzkriterium nicht oder nur teilweise erfüllt ist. Der Bericht nennt das Kriterium.
- Bericht: Zuordnung Kriterium → Test, fehlschlagende Tests mit Fehlermeldung, „Was ich zu brechen versucht habe“, Ergebnis der Gegenprobe (Tests, die auf `main` grün sind, markiert als „prüft nichts Neues“), was der Developer beheben muss.

**README**: Absatz zum Tester (adversarial, Gegenprobe, offene Kriterien = `tests_failed`).

## Dem Umsetzenden überlassen

Genaue Formulierung von Prompt und README, Aufbau des Git-Tests.
