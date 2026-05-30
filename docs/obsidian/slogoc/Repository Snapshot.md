# Repository snapshot

This note used to mirror `git log` output from a specific date. That goes stale immediately. Use this page as a **process guide** instead of a frozen commit list.

## Canonical locations

| What | Path |
|------|------|
| Application source | `src/` |
| Pages Functions (API) | `functions/` |
| D1 schema + seeds + migration SQL | `migrations/` |
| In-repo Obsidian vault | `docs/obsidian/slogoc/` (this vault) |
| Root README | `README.md` |

There is **no** second canonical vault path in this tree — older clones may have mentioned `obsidian/slogoc/`; upstream standard is **`docs/obsidian/slogoc/`** only.

## Refreshing “what shipped”

```bash
git fetch origin
git log origin/main -15 --oneline
```

Compare your branch to `origin/main` before you trust any local-only doc.

## Remote

- GitHub: `https://github.com/Slogoc/slogoc.git`

## See also

- [[Architecture]] — current stack and API map
- [[Development Commands]] — npm and Wrangler entry points
