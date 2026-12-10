---
name: Notes Archive
summary: A private notes archive with nested folders, tags, a block editor and full-text search, in one self-hosted SQLite file.
year: 2026
type: Notes app
tools:
  - SvelteKit
  - TypeScript
  - SQLite
  - TipTap
repo: https://github.com/Rue-Asha/Notes-Archive
verified: 2026-12-09
related:
  - /projects/homelab/
  - /projects/homelab/delivery/
  - /projects/homelab/decisions/version-pin-prs/
---

## Problem

I want all my notes in one archive that I host myself, with nested folders,
tags and pins, written in a block editor and found again through search in
seconds. What matters most is that nothing I typed gets lost, and that capturing
a note takes one action. The archive is for one person: no sign-in, no sharing.

## What it does

- Keeps notes in folders of unlimited depth with tags, and pins notes in an order
  I set by hand.
- Offers a block editor with headings, lists, task lists, quotes, code blocks
  with syntax highlighting, toggles, callouts, tables, images, file cards and
  link-preview cards, behind a slash menu and Markdown shortcuts.
- Saves as I type, and keeps the text and retries on the next edit when a save
  fails.
- Searches title, body and tags in one go, with highlighted snippets and a
  command palette on Cmd/Ctrl+K.
- Stores uploads, up to 16 MB each, and the preview images of links in the same
  database, so nothing is hotlinked.
- Has a layout for pointer and keyboard and one for touch and a soft keyboard.

## Stack

| Tool | Why |
| --- | --- |
| SvelteKit with adapter-node | Pages, form posts and the note API in one `node build` server. |
| SQLite through `node:sqlite` | Notes, uploads and the search index in one file; FTS5 does the search. |
| TipTap on ProseMirror | The block editor. Tables, toggles, the drag handle and file drops are TipTap extensions, with lowlight for code. |
| sharp | Converts uploaded images to WebP. |
| Vitest and Playwright | Unit tests next to the code, end-to-end tests on a phone and a desktop viewport. |

## Technically interesting

- **Search that folds what the tokenizer doesn't.** An FTS5 table with the
  `unicode61` tokenizer, diacritics removed, covers title, body and tags. It
  doesn't fold "ß", so index and query both map it to "ss". A snippet is cut
  from the folded text and then mapped back to the original, so the result still
  reads "ß".
- **Autosave that distinguishes typing from clicking.** Typed fields wait for a
  600 ms pause, while a click on an icon, folder, tag or pin goes out at once.
  The editor flushes when it loses focus or I leave the page, and only the first
  failure after a good save raises a warning.
- **Link previews are fetched defensively.** The server fetches a previewed
  page itself, so it resolves the address first and refuses private ones, with
  a size cap, a timeout and at most three redirects. A failed preview still
  gives a card with domain and URL.

## Testing and releases

The check is `ci / ci`: pull requests run on the check runner, pushes to `main`
on a GitHub-hosted one. The gate runs svelte-check with warnings as failures,
builds the tarball once, runs 401 unit tests and then the end-to-end suite
against the unpacked tarball: 637 passed and 109 skipped in 10.7 minutes on
2026-12-09, on a phone and a desktop viewport and one worker. It is the old
layout from the [Delivery](/projects/homelab/delivery/#ci-test-overhaul) page,
with no retry and no nightly run.

A release is a tag. The workflow checks it, waits for the green CI run on that
commit, publishes the tested tarball with a checksum and a provenance
attestation, and opens the pin pull request in the Homelab repo.

## Runs on

The [homelab](/projects/homelab/), in its own LXC container behind nginx,
reachable over Tailscale. Its row in the
[catalog](/projects/homelab/catalog/#service-notes-archive) shows the release it is
pinned to.

## Status

Released as v0.4.0 on 2026-11-19, 5 releases since v0.1.0 on 2026-11-03. What
is missing:

- A ruleset. None is applied to `main`, so a red check doesn't stop a merge.
- A trash or an undo. Deleting a note or a folder asks first, and removed
  uploads stay for one hour only.
- Merging edits. If two devices edit one note, the last write wins.
- The new CI layout, and a Dependabot config for the pinned actions that the
  other apps have.
