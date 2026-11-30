# Requirements Engineer: Größenschätzung und riskante Annahmen (#12)

## Warum

In TeamWorkTime passte ein Issue (Sync von Zeitabschnitten über sechs Teile) nicht in einen Developer-Lauf. Es brach zweimal am Turn-Limit ab und musste von Hand in drei Issues geteilt werden. 12 von 13 Freigaben kamen ohne Änderung, auch eine logisch falsche Konfliktregel. Die Freigabe soll zeigen, wo die Person genau hinschauen muss.

## Ziele

- Der Requirements Engineer schätzt den Umfang. Über der Schwelle (**mehr als 10 Akzeptanzkriterien oder mehr als 2 Schichten mit neuer Logik**) schlägt er in der Freigabe-Anfrage eine Aufteilung vor, mit Reihenfolge und Abhängigkeiten. Die Person entscheidet, und der Requirements Engineer legt keine Issues an.
- Die Freigabe-Anfrage hebt die 1 bis 3 riskantesten Annahmen oder Regeln unter „Bitte besonders prüfen“ hervor. Für Regeln mit Berechnung kommt ein durchgerechnetes Beispiel mit konkreten Werten dazu.

## Nicht-Ziele

- Keine Code- oder Workflow-Änderung. Kein Anlegen von Issues durch Rollen.
- Kein Sonderverhalten, wenn die Freigabe abgeschaltet ist.

## Ansätze

Es gibt nur einen sinnvollen Weg: Text im Rollen-Prompt. Eine Größenprüfung im Workflow kann Schichten und Logik nicht projektneutral beurteilen. Von der Person freigegeben.

## Design (`requirements-engineer.md`)

- Neuer Schritt nach „Write the requirements“: **Estimate the size.** Gezählt werden die betroffenen Schichten mit neuer Logik (z. B. Datenbank, Backend, App), die neuen Tabellen und Funktionen und die Akzeptanzkriterien. Ein Issue über der Schwelle bekommt in der Freigabe-Anfrage einen Abschnitt **„Proposal: split“** (in der Issue-Sprache): Teile in Reihenfolge, Abhängigkeiten, je ein Satz Umfang, und pro weiterem Teil Titel und Kurztext zum Kopieren. Dazu das Angebot, die Anforderungen nach Zustimmung auf Teil 1 zu reduzieren.
- Freigabe-Anfrage: zusätzlich **„Please check especially“** (in der Issue-Sprache, z. B. „Bitte besonders prüfen“) mit den 1 bis 3 Annahmen oder Regeln, die bei einem Fehler am meisten kaputt machen. Für Regeln mit Berechnung (Konflikte, Rundung, Zeiträume, Grenzen) ein **durchgerechnetes Beispiel** mit konkreten Eingaben und Ergebnis. Fällt die Rechnung dabei unplausibel aus, die Regel vorher korrigieren.
- Die Schätzung steht nur in der Freigabe-Anfrage, nicht im AI-Block (Entscheidung von Claude).
- README: ein Absatz zur Freigabe-Anfrage. Prompt-Test für die neuen Begriffe.
