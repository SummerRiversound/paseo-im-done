im done zeigt dir, welche deiner Paseo-Sitzungen wirklich fertig sind, und archiviert sie dann zusammen mit ihrem Workspace über eine einzige Karte mit Häkchenliste. Die Karte führt diese Sitzung, ihre Subagenten, die anderen Sitzungen im Workspace und den Workspace selbst auf; feste Regeln halten zurück, was noch beschäftigt ist oder wartet, und die KI liest den letzten Durchlauf der Sitzungen, die die Regeln passieren, und sagt, ob die Arbeit fertig ist.

## So funktioniert es

Öffne die Karte über den Chip „im done“ über der Eingabe, mit ⌘⇧. unter macOS (Ctrl+Shift+. unter Windows und Linux) oder mit „im done öffnen“ im Command Center. Sie klappt am Ende des Chats auf. Im Browser und in der Desktop-App liegt der Fokus auf „Archivieren“, wenn du sie per Tastatur oder über das Command Center öffnest, sodass Enter die Schaltfläche drückt. Escape klappt die Karte zu, dein getippter Text bleibt stehen.

Die Karte wendet zuerst feste Regeln an und fragt dann die KI zu dieser Sitzung und den anderen Sitzungen, die die Regeln passieren. Subagenten werden nicht gelesen.

- Diese Sitzung ist zu Beginn immer angehakt. Die Zeile unter dem Titel sagt, ob sie fertig aussieht. Diese Zeile ist nur ein Hinweis: Archivieren wird nie verhindert.
- Ein Subagent geht mit seiner Sitzung, weil Paseo ihn zusammen mit ihr archiviert. Er ist angehakt und gesperrt, solange seine Sitzung angehakt ist. Ein Subagent in einem eigenen Tab wird getrennt ausgewählt.
- Eine andere Sitzung ist zu Beginn nicht angehakt, wenn sie noch arbeitet (laufender Durchlauf, Nachrichten in der Warteschlange, Hintergrundarbeit oder Agenten, auf die sie wartet), auf eine Berechtigung wartet, mit einem Fehler beendet wurde, du heute mit ihr gechattet hast oder ihr Workspace einen offenen Pull Request hat. Sie ist auch dann nicht angehakt, wenn ihr letzter Durchlauf nicht fertig wurde, ihre letzte Antwort dich etwas fragt oder sagt, dass sie auf ein Review wartet, oder du sie hast warten lassen. Die übrigen sind nur angehakt, wenn die KI sagt, dass sie fertig sind.
- Der Workspace ist nur angehakt, wenn er ein Worktree ist, nicht angeheftet ist, keinen Heartbeat und keinen offenen Pull Request hat und alle Sitzungen darin als fertig erkannt wurden. Ein Subagent wird nicht gelesen, er darf also nur keine laufende Arbeit und keinen Fehler haben.

### Archivieren

Ein Druck archiviert alles Angehakte. Ein zweiter Druck innerhalb von 5 Sekunden ist nötig, wenn der Workspace dabei ist, wenn etwas Angehaktes noch arbeitet oder nicht als fertig erkannt wurde oder wenn in der Eingabe dieser Sitzung nicht gesendeter Text steht. Die Schaltfläche sagt, welcher Fall vorliegt. Solange die KI diese Sitzung noch liest, genügt ein Druck zum Archivieren. Wird eine Sitzung archiviert, die noch arbeitet, stoppt ihr aktueller Durchlauf. Hat sich etwas Angehaktes geändert, nachdem die Liste gelesen wurde, wird nichts archiviert und die Liste neu gelesen.

Wird der Workspace archiviert, werden alle Sitzungen darin archiviert und seine Terminals geschlossen. Den Ordner eines von Paseo erstellten Worktrees entfernt Paseo, der Branch bleibt; jeder andere Ordner bleibt. Die Workspace-Zeile sagt, was zutrifft, und nennt offene Terminals, nicht committete Änderungen und nicht gepushte Commits.

im done erzwingt nie das Archivieren deiner Sitzungen oder deines Workspaces. Warnt Paseo oder ein anderes Plugin beim Archivieren des Workspaces oder schlägt es fehl, zeigt die Karte den Grund und bietet „Nur die Sitzungen archivieren“ an.

Eine archivierte Sitzung kommt zurück, wenn du ihr eine Nachricht sendest. Ein archivierter Workspace lässt sich in der Desktop-App unter Archiviert wiederherstellen.

### Löschen

„Löschen…“ öffnet einen eigenen Schritt, um Sitzungen endgültig zu entfernen. Diese Sitzung ist nur dann vorausgewählt, wenn sie als fertig erkannt wurde; die anderen wählst du selbst. Eine Sitzung mit laufender Arbeit kann nicht gelöscht werden. Löschen braucht immer zweimaliges Drücken und lässt sich nicht rückgängig machen. Workspaces und Projekte können hier nicht gelöscht werden.

## Voraussetzungen

- Paseo 0.22.0 oder neuer.
- Für die Einschätzung der KI ein Anbieter, der in Paseo bereit ist. Claude wird zuerst verwendet. Ohne nutzbaren Anbieter funktioniert die Karte trotzdem, und andere Sitzungen sind nicht angehakt.
- Zum Löschen der Befehl `paseo` auf dem Rechner, auf dem der Daemon läuft. Ohne ihn ist „Löschen…“ deaktiviert.

## Einstellungen

Einstellungen > Plugins > im done:

- Zeilen der Karte: „Diese Sitzung“, „Ihre Subagenten“, „Andere Sitzungen im Workspace“ und „Der Workspace“. Eine ausgeblendete Zeile wird trotzdem mit der Zeile archiviert, zu der sie gehört, und diese Zeile weist darauf hin.
- „Diese Sitzung einschätzen“: Ist es aus, wird diese Sitzung nicht gelesen, und nur laufende Arbeit führt zu einem Hinweis. Die Workspace-Zeile zählt sie dann als fertig, solange keine Arbeit mehr läuft.

## Was die KI liest und wohin es geht

Beim Öffnen der Karte startet ein Hintergrundagent, wenn es eine Sitzung zu lesen gibt. Er erhält je Sitzung den Titel, das Ende deiner letzten Nachricht (bis zu 400 Zeichen) und das Ende des Assistententexts danach (bis zu 1.500 Zeichen), ohne Werkzeugausgaben. Dieser Text geht an den Anbieter, der den Agenten ausführt. im done sendet nichts anderswohin und schreibt keine Sitzungsinhalte in sein Log.

- Anbieter: Claude, wenn er bereit ist, sonst ein anderer bereiter eingebauter Anbieter mit Nur-Lese-Modus. Codex hat derzeit keinen solchen Modus und wird deshalb nicht verwendet, ebenso wenig von Hand hinzugefügte Anbieter. Hat der Anbieter ein kleines Modell, wird es genutzt, sonst sein Standardmodell. Das läuft über dein Konto bei diesem Anbieter.
- Claude läuft ohne jedes Werkzeug, ohne MCP-Server und ohne deine Einstellungsdateien, deine Hooks, Plugins und CLAUDE.md werden also nicht geladen.
- Ein anderer Anbieter läuft in seinem Nur-Lese-Modus, und jede Berechtigung, die er anfragt, wird abgelehnt. Er kann trotzdem in der Lage sein, ohne Rückfrage Dateien auf dem Rechner zu lesen.
- Der Agent läuft in einem eigenen Hintergrund-Workspace über einem leeren Ordner im Paseo-Home-Ordner. Der Workspace wird archiviert, wenn die Antwort eintrifft, wenn du die Karte zuklappst oder nach 60 Sekunden ohne Antwort.

Einschätzungen bleiben bis zum Neustart des Plugins im Speicher, sodass beim erneuten Öffnen der Karte keine unveränderte Sitzung an die KI gesendet wird. Ein fehlgeschlagenes Lesen wird nicht gespeichert.

## Grenzen

- Die KI kann sich irren. Sieh dir die angehakten Zeilen an, bevor du archivierst.
- Höchstens 30 Sitzungen werden auf einmal gelesen: zuerst diese, dann die mit dem jüngsten Chat. Die übrigen sind nicht angehakt.
- Höchstens 200 Sitzungen werden aufgelistet. Gibt es mehr, ist der Workspace nie vorab angehakt.
- Die festen Regeln für „du hast sie warten lassen“ und „wartet auf ein Review“ kennen nur englische und koreanische Formulierungen. In anderen Sprachen kann das nur die KI bemerken.
- Während die KI liest, erscheint in der Seitenleiste ein Workspace namens „im done“, wenn dort „Show background“ eingeschaltet ist.
- Eine Claude-Anmeldung, die nur in einer Claude-Einstellungsdatei steht, etwa ein API-Key-Helper, steht dem lesenden Agenten nicht zur Verfügung.
- Ein Durchlauf, der im Moment zwischen der letzten Prüfung und dem Löschen beginnt, wird gestoppt und mit seiner Sitzung gelöscht.
