# Kein Agent hat je einen Fehler eines anderen gestoppt

| | |
|---|---|
| Datum | 2026-11-30 |
| Projekt | [derlarsschneider/TeamWorkTime](https://github.com/derlarsschneider/TeamWorkTime) |
| Workflow-Version | v1 (Requirements Engineer, Developer, Tester, Reviewer; ohne Security-Phase). Umstellung auf v2 erst nach dem Zeitraum (TeamWorkTime PR 57). |
| Zeitraum / Umfang | 22.–30.11.2026: 33 Issues, 24 PRs, davon 15 von der KI, 167 Workflow-Läufe |
| Datenbasis | `gh issue list`/`gh pr view` mit allen Kommentaren, Reviews und Commits; `gh run list --workflow ai-development.yml`; `git log origin/main`; Stichproben im Code auf `main` am 30.11.2026 |
| Bezug | erste Auswertung |

> **Schreibweise:** „PR 54“ und „Issue 39“ ohne `#` beziehen sich auf TeamWorkTime. `#7` usw. sind Issues in diesem Repository.

## Kernaussage

Die KI hat 15 PRs geliefert. Der Tester meldete in keinem davon einen fehlschlagenden Test, der Reviewer hatte nie ein Pflicht-Finding. Es gab **null Rückläufer** an den Developer. Die echten Fehler fand der Mensch, meist erst nach dem Merge. Von 34 optionalen Review-Hinweisen wurde keiner zu einem Issue, mindestens 8 stehen nachweislich noch im Code, darunter eine Rechteausweitung in RLS.

Der Developer arbeitet gut. Tester und Reviewer bestätigen aber überwiegend, statt unabhängig zu prüfen. Ihr Beitrag zur Fehlervermeidung war im Zeitraum nicht messbar.

## Kennzahlen

| Kennzahl | Wert |
|---|---|
| Issues | 33, davon 16 erledigt, 1 in Arbeit, 16 offen |
| PRs | 24, davon 23 gemergt; 15 von der KI, 9 von Hand (davon 6 CI-Korrekturen oder Infrastruktur für die KI) |
| Agenten-Läufe mit Agent | 64: Requirements Engineer 15, Developer 17, Tester 14, Reviewer 15 |
| Laufzeit je Rolle (typisch) | RE 1–3 min, Developer 3–9 min, Tester 2–5 min, Reviewer 2–4 min |
| Fehlgeschlagene / abgebrochene Läufe | Issue 39: 1× Umgebungs-Setup fehlgeschlagen, 1× Developer am Turn-Limit (Lauf über 11 h); Issue 16: 2× Developer blockiert (kein Netz, dann Shell-Variablen gesperrt) |
| Rückläufer an den Developer | **0** (Tester 0, Reviewer 0) |
| Pflicht-Findings im Review | **0** in 15 Reviews |
| Optionale Findings im Review | 34, davon 2 indirekt umgesetzt, 0 als Issue erfasst |
| PRs mit neuen Tests vom Tester | 7 von 15; in den letzten 7 PRs nur 1 |
| Testbestand | Flutter 7 → 134, pgTAP 0 → 351 |
| Anteil Testcode | 40 % (3.331 von 8.355 Zeilen, ohne Lockfiles und Plattform-Gerüst) |
| PR-Eröffnung bis Merge | Median 28 min (7 min bis 3,3 Tage, abhängig von menschlicher Wartezeit) |
| Freigaben ohne Änderung | 12 von 13 `/approve`, meist 2–13 min nach der Anfrage |

## Prüfprotokoll je PR

Code / Tests = hinzugefügte Zeilen Produktivcode / Testcode.

| PR ← Issue | Thema | Code / Tests | Developer | Tester | Reviewer | Mensch |
|---|---|---|---|---|---|---|
| 2 ← 1 | Projektgerüst | 239 / 65 | Gerüst + Tests | + Akzeptanztests | 0 req · 2 opt | – |
| 4 ← 3 | Timer-Logik | 236 / 261 | Logik + 24 Tests | +5 Grenzfälle | 0 req · 2 opt | – |
| 6 ← 5 | Timer-Oberfläche | 342 / 230 | UI + Widget-Tests | +1 Test | 0 req · 3 opt | – |
| 9 ← 8 | Neues Design | 197 / 129 | Theme + Tests | – | 0 req · 2 opt | – |
| 12 ← 10 | Lokale Speicherung | 235 / 218 | Repository + Tests | + Codec-Grenzfälle | 0 req · 3 opt | – |
| 13 ← 11 | Mandanten, Rollen, RLS | 243 / 264 | 65 pgTAP | +5 Grenzfälle | 0 req · 2 opt (1× Security) | – |
| 32 ← 28 | DB-Rollout-Workflow | 70 / 0 | Workflow | – | 0 req · 3 opt | **3 Fix-PRs (34–36)** |
| 33 ← 29 | Supabase-Anbindung | 154 / 165 | Connector + Tests | + Grenzfälle | 0 req · 2 opt | CI-Zeile (geplant) |
| 37 ← 30 | Login, Passwort-Reset | 665 / 195 | Auth + Tests | – | 0 req · 2 opt | – |
| 45 ← 14 | Kunden, Projekte | 222 / 332 | pgTAP | – | 0 req · 2 opt | – |
| 49 ← 16 | Spike E-Rechnung | 241 / 26 | nach 2 Blockaden | +3 Tests | 0 req · 2 opt | **KoSIT bereitgestellt (PRs 46, 48)** |
| 53 ← 39 | Zeitabschnitte Backend | 274 / 278 | korrigiert RE-Regel | – | 0 req · 3 opt | **Abbruch → Issue geteilt** |
| 54 ← 51 | Upload offline-first | 926 / 437 | Sync + Tests | meldet Lücke | 0 req · 2 opt, Lücke übersehen | **Kriterium offen gemergt** |
| 55 ← 52 | Download, Projektliste | 520 / 401 | Download + Tests | – | 0 req · 2 opt | – |
| 56 ← 15 | Änderungsanträge | 460 / 330 | pgTAP | – | 0 req · 2 opt | – |

## Befunde je Rolle

Die Noten sind eine qualitative Einschätzung. Bewertet wird, ob eine Rolle ihren eigenen Zweck erfüllt. Ein Tester, der nichts findet, ist nicht automatisch gut, nur weil der Developer gut arbeitet.

### 📋 Requirements Engineer: A−

- \+ Nummerierte Annahmen und saubere Abgrenzung. Bei vagen Anforderungen (Issue 8) hat er zuerst mit konkreten Vorschlägen nachgefragt.
- \+ Hat die `.github/`-Grenze vorab erkannt und eine manuelle Übernahme vorgesehen (Issues 16, 28, 29).
- − Die Konfliktregel in Issue 39 war logisch falsch: Der Verlierer wäre immer auf Ende ≤ Start gekürzt und damit abgelehnt worden. Der Mensch hat die Regel freigegeben.
- − Issue 39 war zu groß für einen Developer-Lauf. Der Lauf brach am Turn-Limit ab, der Mensch hat das Issue in drei Teile geteilt (39, 51, 52).

### 🛠️ Developer: B+

- \+ Hat alle 15 Lieferungen ohne Rückläufer abgeschlossen, mit sauberer Schichtung.
- \+ Schreibt Tests selbst mit, im Schnitt 40 % Testcode.
- \+ Hat bei Issue 16 ehrlich verweigert, ungeprüft zu liefern, und konkrete Abhilfe vorgeschlagen (fester Pfad `tools/kosit/`).
- \+ Hat den Fehler des RE in Issue 39 gefunden.
- − Hat die freigegebene Spezifikation in Issue 39 eigenmächtig geändert und erst danach kommentiert.
- − `deploy-db.yml` (PR 32) hatte drei Fehler, die erst beim Rollout in Produktion auffielen.
- − Das Akzeptanzkriterium „Übertragung bei wiederhergestellter Verbindung“ (PR 54) ist im Betrieb nicht angebunden.

### 🧪 Tester: C

- − Hat in 15 PRs keinen einzigen Fehler gefunden.
- − Neue Tests nur in 7 von 15 PRs, in den letzten 7 PRs nur in einem (PR 49).
- − Der Bericht ist meist ein Zuordnungsprotokoll von Kriterien zu bestehenden Tests („keine Tests ergänzt, da abgedeckt“).
- − Meldete in PR 54 `tests_passed`, obwohl er selbst ein nicht erfülltes Akzeptanzkriterium beschrieb. Das widerspricht der Rolle („Report `tests_failed` if … an acceptance criterion is not met“).
- \+ Hat die Lücken in PR 54 ehrlich benannt (Verbindungserkennung, ungetestete Annahmen 3 und 4).
- \+ Die Grenzfall-Tests in PR 4, 12 und 13 waren echte Zugewinne.

### 🔍 Reviewer: C+

- \+ Gründlich und konkret: 34 Hinweise, darunter der RLS-Befund zu `memberships.user_id` (PR 13).
- − Hatte nie ein Pflicht-Finding und hat damit nie blockiert, auch bei einem Sicherheitsbefund nicht.
- − Schrieb in PR 54 „Reconnect-Trigger umgesetzt“, obwohl der Tester gemeldet hatte, dass die Anbindung in der App fehlt.
- − Hat `supabase test db` dreimal nicht selbst ausgeführt (PR 13, 32, 33), weil die lokale Instanz nicht lief, und trotzdem `approved` gemeldet.

## Fehler und wer sie gefunden hat

| Fehler | Verursacht | Gefunden von | Wann | Folge |
|---|---|---|---|---|
| `deploy-db.yml` pushte gegen die lokale statt die verlinkte Instanz | Developer (PR 32) | Mensch | nach Merge, Produktion | Fix-PR 34 |
| Rollout über IPv6-Direktverbindung, die Runner haben kein IPv6 | Developer (PR 32), Umgebungswissen | Mensch | nach Merge, Produktion | Fix-PR 35 |
| `supabase db push` wartete auf interaktive Bestätigung | Developer (PR 32) | Mensch | nach Merge, Produktion | Fix-PR 36 |
| Konfliktregel ergab immer Ende ≤ Start | RE (Issue 39), vom Menschen freigegeben | Developer | während der Umsetzung | Regel eigenmächtig geändert, danach kommentiert |
| Issue zu groß, Developer-Lauf bricht am Turn-Limit ab | RE (Issue 39) | Mensch | nach 2 fehlgeschlagenen Läufen | Split in Issue 39, 51, 52 |
| Verbindungserkennung in der App nicht angebunden | Developer (PR 54) | Tester (gemeldet) | vor Merge | Reviewer sagt „umgesetzt“, gemergt mit offenem Kriterium |
| Prokurist kann `memberships.user_id` umschreiben und beliebige Profile aufnehmen | Developer (PR 13) | Reviewer (nur „optional“) | vor Merge | bis heute offen |
| KoSIT nicht erreichbar (Netz gesperrt, dann Shell-Variablen gesperrt) | Umgebung (Issue 16) | Developer | vor Umsetzung | 2 CI-PRs (46, 48) vom Menschen |

Im KI-Ablauf selbst gab es **keinen** Rückläufer von Tester oder Reviewer an den Developer. Alle Fehler wurden außerhalb dieser Schleife gefunden oder blieben liegen.

## Liegen gebliebene Review-Hinweise

Von 34 optionalen Hinweisen wurden 2 indirekt umgesetzt. Keiner wurde als Issue erfasst. Der Status wurde am 30.11.2026 auf `main` geprüft.

| Hinweis | Aus PR | Status auf `main` | Folge-Issue |
|---|---|---|---|
| `memberships`: Update erlaubt Änderung von `user_id`, Insert nimmt jedes Profil auf | 13 | offen, Policy unverändert | TeamWorkTime#59 |
| `TimeTracker.saveError` wird nirgends angezeigt | 12 | offen | TeamWorkTime#63 |
| `loadAll` bricht bei einem defekten JSON-Eintrag ab, die App startet dann nicht | 12 | offen, kein `try/catch` | TeamWorkTime#63 |
| `sync_time_segments`: `exception when others` maskiert DB-Fehler als `invalid_input` | 53 | offen | TeamWorkTime#64 |
| Jede Nicht-Postgrest-Exception gilt als „offline“ | 54 | offen | TeamWorkTime#61 |
| Reset-Link: Nach einem Neustart vor dem Setzen des Passworts ist die App angemeldet | 37 | offen (Einladung gelöst, Reset nicht) | TeamWorkTime#60 |
| `supabase/setup-cli` mit `version: latest` in 3 Workflows | 32 | offen | TeamWorkTime#66 |
| `BackendFailed` zeigt rohen `$error`, englisch in deutscher Oberfläche | 33 | offen | TeamWorkTime#67 |
| Keine Tests für `SupabaseAuthService._map` und die Supabase-Parser | 37, 55 | offen | TeamWorkTime#65 |
| Download-Paginierung per `range` statt Keyset | 55 | offen | TeamWorkTime#67 |
| `auth.uid()` wird pro Zeile in den RLS-Helfern ausgewertet | 45 | offen | TeamWorkTime#67 |
| `pubspec.yaml` `description` ist der Flutter-Standardtext | 2 | offen | TeamWorkTime#67 |

## Testbestand

| nach PR | 2 | 4 | 6 | 9 | 12 | 13 | 33 | 37 | 45 | 53 | 54 | 55 | 56 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Flutter | 7 | 29 | 42 | 51 | 68 | 68 | 83 | 95 | 95 | 98 | 115 | 134 | 134 |
| pgTAP | 0 | 0 | 0 | 0 | 0 | 72 | 72 | 72 | 178 | 245 | 245 | 245 | 351 |

Quelle: Testberichte in den PRs. Der Bestand wächst fast nur durch den Developer, der Tester trug grob 20 Tests bei.

Unabhängig geprüft wurde nichts außerhalb von `flutter test` und pgTAP. Kein Agent hat je `flutter build web` ausgeführt, die echten Supabase-Implementierungen getestet, CI-Workflows ausprobiert oder einen Test geschrieben, der den Code gezielt brechen soll. Genau diese Fehlerklasse (PR 32 → 34–36) lief bis in Produktion durch.

## Fragen und Antworten

**Hat der Tester immer neue Tests geschrieben?**
Nein, nur in 7 von 15 PRs, seit PR 37 fast nie (1 von 7). Ob Tests fehlen, entscheidet er nach eigenem Ermessen. Weil der Developer bereits gute Tests liefert, ist der Tester in der heutigen Form weitgehend redundant.

**Wie oft hat der Developer Fehler gemacht, wer hat sie gefunden?**
Mindestens 5 echte Fehler oder Lücken in 15 PRs. Der Mensch fand sie 4-mal, nach dem Merge oder nach einem Abbruch. Einmal hat der Tester die Lücke benannt, der Reviewer hat sie aber durchgewinkt. Tester und Reviewer haben keinen einzigen Rückläufer ausgelöst.

**Wurden Review-Hinweise nicht beachtet?**
Ja, fast alle. Die Rollen kennen nur „required“ oder „optional“, und „optional“ heißt in der Praxis „vergessen“.

**Sollten daraus neue Issues entstehen?**
Ja, 9 im Projekt (TeamWorkTime#59–#67), 3 davon mit hoher Priorität.

**Braucht der Workflow einen Agenten, der am Ende bewertet und Issues formuliert?**
Ja, aber er schlägt vor und startet nichts selbst. Eine Phase Retrospektive gleicht die Akzeptanzkriterien ab und legt Issue-Entwürfe mit dem Label `ai:proposed` an. Eine Person sichtet sie (#7). Günstigere Ergänzung: Der Reviewer bekommt eine Kategorie „follow-up“ (#8).

**Brauchen wir Security-Issues?**
Ja. Die Security-Phase (ab v2) prüft nur künftige PRs. Der Bestand braucht ein einmaliges Audit (TeamWorkTime#62). Security-Befunde ab „medium“ dürfen nicht optional sein (#8).

**Wie gehen wir mit Bugs um?**
Mit einem eigenen Ablauf: Reproduktion, dann zuerst ein Regressionstest, der ohne Fix fehlschlägt. Der Tester weist das nach. Auch Produktionsfehler laufen als Issue, damit sie gezählt werden (#11).

**Ist die menschliche Freigabe ein wirksamer Filter?**
Kaum. 12 von 13 Freigaben kamen ohne Änderung, und die falsche Konfliktregel ging so durch. Der RE soll die riskantesten Annahmen gesondert markieren und Rechenregeln mit einem durchgerechneten Beispiel belegen (#12).

**Sind die Issues richtig geschnitten?**
Meist ja, mit einem Ausreißer (Issue 39). Der RE soll den Umfang schätzen und ab einer Schwelle eine Aufteilung vorschlagen (#12).

**Darf der Developer Anforderungen korrigieren?**
Heute stillschweigend, und das hebelt die Freigabe aus. Künftig nur mit Rückfrage oder als ausdrücklich markierte Abweichung, die der Reviewer bewerten muss (#13).

**Was prüft heute niemand?**
Web-Build, echte Supabase-Aufrufe, CI-Workflows und Mehrgeräte-Szenarien. Dafür braucht das Projekt `flutter build web` als Check (TeamWorkTime#66) und Integrationstests gegen die lokale Instanz (TeamWorkTime#65).

## Empfehlungen und Folge-Issues

Vorgeschlagener Ablauf:

```
Requirements ──▶ Developer ──▶ Tester ──▶ Reviewer ──▶ Security ──▶ Retrospektive ──▶ ready-to-merge
 + Größe,         Bug: zuerst   adversarial, required /     Befunde ab    Kriterien-Abgleich,
   Risiko-        roter Test    ≥1 eigener   optional /     medium nie    Issue-Entwürfe
   Annahmen                     Test         follow-up      optional      (ai:proposed)
```

### Workflow (dieses Repository)

| Issue | Änderung | Begründung in dieser Auswertung |
|---|---|---|
| #7 | Neue Rolle Retrospektive: Kriterien-Abgleich und Issue-Entwürfe | 0 von 34 Hinweisen als Issue erfasst; PR 54 mit offenem Kriterium gemergt |
| #8 | Review-Kategorie follow-up; Security ab medium nie optional | RLS-Befund aus PR 13 blieb „optional“ |
| #9 | Tester adversarial: eigener Test pro PR, Gegenprobe gegen `main`, offene Kriterien = `tests_failed` | 0 gefundene Fehler, neue Tests in 7/15 PRs, Rollenverstoß in PR 54 |
| #10 | Reviewer: Testbericht abgleichen, nicht ausführbare Checks blockieren | PR 54 übersehen; 3× DB-Tests nicht ausgeführt |
| #11 | Bug-Ablauf mit Regressionstest zuerst | Produktionsfehler 34–36 liefen außerhalb des Ablaufs |
| #12 | RE: Größenschätzung mit Split-Vorschlag, riskante Annahmen markieren | Abbruch bei Issue 39; falsche Regel freigegeben |
| #13 | Developer: Abweichungen von der Freigabe nur mit Rückfrage | eigenmächtige Regeländerung in Issue 39 |

### Projekt (TeamWorkTime)

| Issue | Prio | Thema |
|---|---|---|
| TeamWorkTime#59 | hoch | RLS: Mitgliedschaften nur per Rolle änderbar |
| TeamWorkTime#61 | hoch | Verbindungserkennung an die Synchronisation anbinden |
| TeamWorkTime#62 | hoch | Security-Audit des Bestands |
| TeamWorkTime#60 | mittel | Recovery-Zustand nach Reset-Link |
| TeamWorkTime#63 | mittel | Lokaler Speicher robust gegen defekte Einträge |
| TeamWorkTime#64 | mittel | Sync-Fehlerdiagnose |
| TeamWorkTime#65 | mittel | Tests für die Supabase-Implementierungen |
| TeamWorkTime#66 | mittel | CI: Web-Build als Check, Versionen pinnen |
| TeamWorkTime#67 | niedrig | Technische Schulden aus Reviews |

### Woran die nächste Auswertung den Erfolg misst

- Rückläufer von Tester und Reviewer an den Developer: > 0, und vor allem Fehler, die vor dem Merge statt danach gefunden werden.
- Fehler nach dem Merge pro KI-PR: sinkt gegenüber 4/15.
- Anteil der Review-Hinweise mit Folge-Issue oder Umsetzung: steigt gegenüber 2/34.
- PRs mit eigenem Test des Testers: 15/15, und die Gegenprobe gegen `main` schlägt fehl.
- Abgebrochene Developer-Läufe wegen Umfang: 0.

## Grenzen der Auswertung

- Ein Projekt, 15 KI-PRs, eine Woche. Die Rollen liefen in v1 ohne Security-Phase.
- Fehler im KI-Code, die noch niemand bemerkt hat, sind nicht erfasst. Die Zahl der Developer-Fehler ist eine Untergrenze.
- Der Status der Review-Hinweise beruht auf Stichproben im Code, nicht auf einer vollständigen Prüfung aller 34 Hinweise.
- Die Laufzeiten stammen aus `createdAt`/`updatedAt` der Workflow-Läufe und enthalten Wartezeit in der Concurrency-Gruppe. Die Kosten je Lauf wurden nicht systematisch erhoben (ein lokal gefundener Einzelwert: 2,30 USD für einen Lauf).
- Die Noten der Rollen sind eine qualitative Einschätzung.
