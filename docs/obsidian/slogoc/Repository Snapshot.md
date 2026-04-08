# Slogoc - Repository Snapshot

Last verified against `origin/main` on 2026-04-07.

## Remote

- GitHub remote: `https://github.com/Slogoc/slogoc.git`
- Local branch: `main`
- Upstream head: `21521a0` - `feat: add locked_background to coupons`
- Ahead/behind at time of review: local `main` is `0` ahead and `8` behind `origin/main`

## Recent Upstream Commits

1. `21521a0` (2026-04-07) - add locked background support to coupons
2. `695846d` (2026-04-07) - admin panel auto-load fixes
3. `2557473` (2026-04-07) - immediate save and email dedupe fixes
4. `6643ebf` (2026-04-07) - coupon expiry, locked-field reset, server enforcement, ID race, UTC timestamp fixes
5. `3ca0359` (2026-04-07) - repo reorganization: docs and SQL moved into cleaner folders

## What Changed Recently

- Coupon rules are no longer just discounts. Latest upstream supports locking the commission style, size, and background to coupon-specific values.
- Coupon validation rules are enforced both client-side and server-side in upstream, which closes the gap between UI hints and API acceptance.
- The admin dashboard now auto-loads the correct data on mount and when switching tabs.
- The upstream repo now treats `docs/obsidian/slogoc/` as the canonical in-repo vault location.
- SQL assets are being reorganized under `migrations/`, so root-level SQL files should not be treated as the only source of truth.

## Practical Reading Guide

- If you are documenting the latest shipped repo state, use `origin/main` as the reference point.
- If you are debugging the current local working tree, check whether the local branch has pulled the upstream reorganization first.
- The vault currently exists in both `obsidian/slogoc/` and `docs/obsidian/slogoc/`. Upstream is moving toward `docs/obsidian/slogoc/` as the canonical path.
