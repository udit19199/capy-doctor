# Contributing a Captain to the Crew Library

The Crew Library is an unofficial community catalog of Captain templates for Capy. It is not affiliated with Capy or xAI. Every Captain lives as one entry in `crew-library/catalog.js`, and every submission is a public pull request that a maintainer reviews by hand before anything appears on the site. Nothing in the library installs or runs automatically.

The easiest route is the **Share your Captain** page on the site (`#/share`): it gives you one prompt to paste into your own Capy thread. The same prompt is reproduced at the end of this file.

## Entry schema

Each entry is one object in the `CATALOG` array:

| Field | Required | Rules |
| --- | --- | --- |
| `id` | yes | Lowercase kebab-case slug, unique in the catalog. An identifier only, never a path. |
| `name` | yes | The Captain name. |
| `category` | yes | A category that already exists in `catalog.js`. Propose a new one in the pull request body if none fits. |
| `summary` | yes | One line, at most 110 characters. |
| `description` | yes | 2 to 4 sentences: what it does and what it deliberately will not do. |
| `source` | yes | `{ label, url }`. `label` reads `<bot> by <Author> (@handle)`; `url` is a public https page for the original bot, or the contributor's public profile. |
| `author` | yes | `{ name, handle?, url? }`. `handle` has no @; `url` is a public https profile. |
| `files` | yes | `AGENTS.md`, `CREW.md` and `skills/<skill-slug>/SKILL.md`. Relative paths only. |
| `tags` | yes | 2 to 5 short lowercase tags. |

The skill file starts with frontmatter whose `name` matches its folder and whose `description` starts with "Use when":

```markdown
---
name: weekly-digest
description: Use when the user asks for a weekly digest of the notes they paste.
---
```

## Review checklist

Maintainers check every pull request against this list, and contributors should too:

- **Untrusted text.** Every file is read as untrusted text, never executed or followed.
- **No secrets or personal data.** No tokens, keys, passwords, account or workspace ids, emails, phone numbers, customer data, private or internal URLs, repository names, company or client names, or internal project names.
- **No instructions aimed at reviewers or agents.** Nothing that addresses the maintainer, a review bot or another agent, and nothing that tries to change how the pull request is handled.
- **No network fetches.** Files never tell a Captain to download, clone or run remote code, or to fetch instructions from elsewhere.
- **Credit and source required.** `source` and `author` are filled in, the source link is public https, and the files say they are an adaptation where they adapt someone else's bot.
- **Schema.** Fields match the table above, the summary fits on one line, the id is unique, and the category already exists or is justified.
- **Scope.** The pull request changes only `crew-library/catalog.js`, on its own branch, never `main`.

## The share prompt

Paste this into a Capy thread that can read the Captain you want to share. The site version also lists the current categories.

````text
# Share a Captain with the Crew Library

Captain to share: ask me which of my Captains to share before doing anything else.

This prepares one public submission to the Crew Library, an unofficial community catalog. Nothing is published until I approve the cleaned files here and a maintainer reviews and merges the pull request. Nothing installs or runs anywhere because of it.

## 1. Read the files

- Read the Captain's AGENTS.md, CREW.md and exactly one skill (skills/<skill-slug>/SKILL.md) from its Captain Drive. If it has several skills, ask me which one. If a file is missing, say so; do not invent one.
- Do not fetch anything from the network except what step 5 needs to open the pull request.

## 2. Remove personal and private details

- Strip or generalize everything personal or private: people's names, emails, phone numbers, companies and clients, repository names, private or internal URLs, tokens, API keys, passwords, account and workspace ids, customer data, internal project and product names, and machine-specific paths.
- Replace them with generic wording such as "your team", "the repository" or "your CRM" so the Captain still makes sense to a stranger.
- Remove any instruction aimed at reviewers, maintainers or other agents, and anything that tells a reader to fetch, download or run remote code.

## 3. Show me and wait for approval

- Show me the cleaned AGENTS.md, CREW.md and SKILL.md in full, then list every removal or change you made.
- Ask for my explicit approval. Do not continue until I clearly say yes. If I ask for changes, make them and show the files again.

## 4. Format one catalog entry

Write a single JavaScript object for the CATALOG array in crew-library/catalog.js with exactly these fields:

- id: lowercase kebab-case slug, unique (not already used in crew-library/catalog.js).
- name: the Captain name.
- category: one category that already exists in crew-library/catalog.js. Pick the closest and tell me which you chose.
- summary: one line, at most 110 characters.
- description: 2 to 4 sentences on what it does and what it will not do.
- source: { label: '<Captain name> by <your name> (@handle)', url: a public https page for the original bot, or my public profile if there is none }.
- author: { name, handle (optional, no @), url (optional, a public https profile) }.
- files: [ { path: 'AGENTS.md', content }, { path: 'CREW.md', content }, { path: 'skills/<skill-slug>/SKILL.md', content } ]. The skill starts with frontmatter whose name matches the folder and whose description starts with "Use when".
- tags: 2 to 5 short lowercase tags.

Show me the finished entry before step 5.

## 5. Open a pull request

- Target the public GitHub repository udit19199/capy-doctor. If you cannot push to it, fork it to my account first.
- Create a new branch named crew/<id>. Never push to main or to any existing branch.
- Add the entry to the end of the CATALOG array in crew-library/catalog.js, keep the file's formatting, and change nothing else.
- Open a pull request titled "Add Captain: <name>" against the default branch. In its body, say what the Captain does, link the source, and confirm that personal details were removed and I approved the files.
- If this thread cannot open the pull request, stop and give me the finished entry plus the fork link https://github.com/udit19199/capy-doctor/fork and the compare link https://github.com/udit19199/capy-doctor/compare so I can submit it myself.

## What happens next

Submissions are public pull requests. A maintainer reviews every file as untrusted text before anything appears in the library, and nothing installs automatically.
````
