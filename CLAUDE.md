# im done

Paseo plugin that tidies finished work: archive or delete this session, its subagents, sibling sessions and the workspace from a checklist card.

## Decisions

- 2026-12-23: Archiving this session is never blocked, only warned about: "그렇다고 보관을 막을필욘없는거아닌가? 경고정도를해주는거지". A session that still works or does not look done stays checked, the card says so at the top, and archive takes a second press. Delete and a workspace archive Paseo stopped with warnings stay blocked (one-way or data loss). Enforced by `test/plan.test.ts` ("this session stays checked while it is read and after a not-done verdict").
