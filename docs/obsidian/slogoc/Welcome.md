# Slogoc documentation vault

This folder is an **Obsidian vault checked into the repo** at `docs/obsidian/slogoc/`. Use it for architecture notes, flowcharts (Mermaid), and runbooks. Treat it as the **human-oriented** layer on top of the code; the README and `docs/*.md` files stay lightweight entry points.

## How to use this vault

1. Open the folder **`docs/obsidian/slogoc`** as a vault in Obsidian (or edit the `.md` files in any editor — nothing here is Obsidian-specific except optional canvas files).
2. Start from [[Index]] for the full map of notes.
3. When something in the vault disagrees with the code, **the code wins** — update the note after you ship a change.

## Conventions

- **Wikilinks** like `[[Architecture]]` point to other notes in this same folder (Obsidian resolves them).
- **Repo paths** are written from the repository root (e.g. `functions/api/commissions.js`).
- **Secrets** never belong in notes: use placeholder names (`ADMIN_PASSCODE`, `RESEND_API_KEY`, …) and keep real values in Cloudflare Pages env or local `.dev.vars` only.

## Related material outside the vault

Markdown that lives next to the repo root but is not part of this vault is linked from [[Related repository docs]].
