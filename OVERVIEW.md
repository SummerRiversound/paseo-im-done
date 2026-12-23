im done archives finished work in Paseo from one checklist card: this session, its subagents, the other sessions in the workspace, and the workspace itself. AI reads the last turn of each session that looks finished and says whether the work is done.

## How it works

Open the card with the "im done" chip above the composer, with Cmd+Shift+. (Ctrl+Shift+. on Windows and Linux), or with "Open im done" in the Command Center. It unfolds at the bottom of the chat. In a browser and the desktop app, opening it by keys puts the focus on Archive, so Enter archives. Escape folds the card.

The card first applies fixed rules, then asks AI about the sessions that pass them.

- This session always starts checked. The line under the title says whether it looks done. That line only warns: archiving is never blocked.
- A subagent goes with its session, because Paseo archives it with that session. It is checked and locked while its session is checked. A subagent open in a tab of its own is a separate choice.
- Another session starts unchecked when it waits for a permission, runs a turn, has queued messages or background work, stopped with an error, was chatted with today, or its workspace has an open pull request. It also starts unchecked when its last reply ends with a question or says it waits for a review, or when you told it to wait. The rest start checked only when AI says they are done.
- The workspace starts checked only when it is a worktree, is not pinned, has no heartbeat and no open pull request, and every session in it was found done.

### Archiving

One press archives what is checked. A second press within 5 seconds is needed when the workspace is included, when something checked is still working or was not found done, or when this session's composer holds unsent text. The button says which. If something changed after the list was read, nothing is archived and the list is read again.

Archiving the workspace archives every session in it and closes its terminals. Paseo removes the folder of a worktree it created and keeps the branch; any other folder stays. The workspace row says which applies, and lists open terminals, uncommitted changes and unpushed commits.

im done never forces an archive. When Paseo or another plugin warns, or the archive fails, it stops, shows the reason, and offers to archive only the sessions.

An archived session comes back when you send it a message. An archived workspace can be restored from Archived in the desktop app.

### Deleting

"Delete…" opens a separate step for removing sessions for good. This session starts picked only when it was found done; you pick the others yourself. A session with work still going cannot be deleted. Deleting always takes two presses and cannot be undone. Workspaces and projects cannot be deleted here.

## Setup

- Paseo 0.22.0 or later.
- For the AI verdict, a provider that is ready in Paseo. Claude is used first. Without a usable provider, the card still works, and other sessions start unchecked.
- For deleting, the `paseo` command on the computer that runs the daemon. Without it, "Delete…" is off.

## Settings

Settings > Plugins > im done:

- Rows in the card: this session, its subagents, the other sessions, the workspace. A hidden row is still archived with the row that contains it, and that row says so.
- Judge this session: when off, this session is not read, and only work still going warns. The workspace row then counts it as done unless work is still going.

## What AI reads, and where it goes

Opening the card starts one background agent when there is a session to read. It gets each session's title, your last message (up to 400 characters) and the assistant's text after it (up to 1,500 characters), without tool output. That text goes to the provider that runs the agent. im done sends nothing anywhere else and does not write session text to its log.

- Provider: Claude when it is ready, otherwise another ready built-in provider that has a read-only mode. Providers added by hand are not used. The provider's small model is used when it has one, otherwise its default model. This uses your account with that provider.
- Claude runs without any tool, without MCP servers, and without your settings files, so your hooks, plugins and CLAUDE.md are not loaded.
- Another provider runs in its read-only mode, and every permission it asks for is refused. It may still be able to read files on the computer without asking.
- The agent runs in its own background workspace over an empty folder in the Paseo home folder. The workspace is archived when the answer arrives, when you fold the card, or after 60 seconds without an answer.

Verdicts are kept in memory until the plugin restarts. Opening the card again does not read a session that has not changed. A failed reading is not kept.

## Limits

- AI can be wrong. Look over the checked rows before you archive.
- At most 30 sessions are read at a time, the most recent first. The rest start unchecked.
- At most 200 sessions are listed. The workspace never starts checked when it has more.
- While AI reads, a workspace named "im done" shows in the sidebar if "Show background" is on there.
- A Claude login that exists only in a Claude settings file, such as an API key helper, is not available to the reading agent.
- A turn that starts in the moment between the last check and a delete is stopped and deleted with its session.
