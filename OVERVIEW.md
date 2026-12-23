im done tidies up finished work in one press. The "im done" chip above the composer, the shortcut Cmd+Shift+. (Ctrl+Shift+. on Windows and Linux) or "Open im done" in the Command Center unfolds a checklist at the bottom of the chat: this session, its subagents, the other sessions in the same workspace, and the workspace itself.

## What gets checked

Only rows proven finished start checked. This session is always checked, since pressing im done says you are done with it; the line under the title says whether it looks done (still working, a question left open, or the AI's verdict) as a warning, never a block. Turn off "Judge this session" in Settings > Plugins > im done to skip reading it; then only a running turn or a pending permission warns. The same settings pick which rows the card lists (this session, its subagents, the other sessions, the workspace), so the card shows only what you usually tidy. A hidden row is still archived with the row that holds it, and the row shown says so. Each row starts with a tag and an icon for what it is. Subagents are checked unless they are still working. Another session in the workspace stays unchecked when it is waiting for a permission, running a turn, holding queued messages, running background work, stopped with an error, chatted with today, or its workspace has an open pull request. Its last reply is read too: a question, a list of options, a request to wait or an open review keeps it unchecked, and each row shows the sentence the session ended with. Sessions that pass every rule are then read by AI, and start checked only when it says the work is done. Until it answers they show "Reading…"; if it cannot answer, they stay unchecked and say so.

The workspace is checked only when it is a worktree, not pinned, without a heartbeat or an open pull request, and every session in it is checked. Its row says whether the worktree folder is removed, and whether there are uncommitted changes or unpushed commits.

## What the AI reads, and where it goes

For this session and the other sessions that pass every rule, im done starts one background agent in this workspace. Its prompt holds each session's title, your last message (up to 400 characters) and the assistant's replies after it (up to 1,500 characters), and no tool output. It runs on a provider you already use in Paseo (Claude first, then any ready one, on its small model), in that provider's read-only mode (Claude's plan mode), and every permission it asks for is refused: it cannot edit files or run commands. Like any session in this workspace, it can still read the workspace's files without asking. A provider with no read-only mode (Codex today) is not used; then the sessions stay unchecked. It answers with a verdict and a one-line reason per session, then it is archived. Session text is never written to the plugin log. At most 30 sessions are read per check; the rest stay unchecked. Archiving stops a reader that is still running.

## Archiving

One press archives the checked sessions. Archiving the workspace, checking a row against its verdict (this session included, while it still works or does not look done), or leaving unsent text in this session's composer asks for a second press within 3 seconds. If anything changed after the list was read, nothing is archived and the list is read again.

An archived session comes back when you send it a message. An archived workspace can be restored from Archived in the desktop app. When Paseo or another plugin warns about archiving the workspace, im done stops and shows the warning, with a button to archive only the sessions; it never forces the archive.

## Deleting

"Delete…" opens a second step for sessions you want gone for good. This session and its subagents start picked when the checklist found them done; other sessions in the workspace are picked only by hand. A session with work still going (a turn, a permission request, queued messages, background work) cannot be picked, and each row shows why the checklist did not call it done. Delete always takes two presses and has no shortcut. It runs the `paseo` command on this computer (`paseo delete <session id>`), so it is off when that command cannot be found. Workspaces and projects are not deleted from here.

## Limits

Everything runs on your Paseo daemon through the Paseo plugin API. The only text that leaves it is what the AI reads, sent to the provider you already use. The AI can be wrong: it only ever leaves a session unchecked or checks one you can still uncheck, and a wrong archive is undone by sending the session a message.
