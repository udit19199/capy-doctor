# Crew library — sourced Captain templates

107 Capy crew templates adapted from public Grok Bots: 16 from Lauren Tan's (@poteto) public bots and 91 from the public xAI Grok Bot Marketplace, written so a first run is safe. 94 Marketplace listings were checked on 8 December 2026; 3 were already in the catalog and are listed once.

Every entry is a draft you review, not a working agent you install blind. None of them act on their own: a person starts each run, and nothing is sent, posted, merged, published, or purchased without approval in the thread that asked.

## Where the listings come from

- **Lauren Tan's public bots (16).** Seven were found through a public creator roster and nine through direct share links; each is a public x.ai bot page with its own description. dr eggbot and dr eggbot v2 are two distinct listings with different links and descriptions, and v2 is the later one. This is 16 public listings at the check date, not a claim that these are every bot Lauren Tan has built or shared.
- **The Grok Bot Marketplace (91).** Public listings at https://grok.com/marketplace, each read from its own public page and credited to the creator named there. Every entry links its source; those links are x.ai bot pages.

The library is a catalog of what was public on the check date. Creators appear across it — 50+ of them — and each entry credits and links its own creator. Nothing without a public page is in scope, and neither the Marketplace nor this library promises completeness.

## What is original here and what is not

- **Not ours:** the bot names, the one-line descriptions, the public categories, and the idea behind each bot. Those belong to the creators named on each entry and the pages cited there.
- **Ours:** every file in this catalog, the catalog data, and the site's capybara avatars, which are original art and not official Capy artwork. The AGENTS.md, CREW.md, and SKILL.md files are independent Capy adaptations written from the public descriptions. They are not the creators' configuration, prompts, skills, or routines, and nothing was copied from a private setup. Where a public description is thin, the file says less rather than inventing detail.
- **Some originals were built for other people.** `den` was a family-bot relay for a named parent, `koala` a launch bot for a named developer tool, `foreman` a construction-office bot for a named shop owner. The templates adapt the workflow only, not those people's setup or data, and none of them endorses this library.
- **Categories are ours.** The catalog groups templates as *Agent design*, *Engineering*, *Personal*, *Product*, *Business ops*, *Sales*, *Marketing*, *Design*, and *Recruiting*. A source page's own label is not mirrored; where one publishes a category, treat it as that page's opinion rather than a classification we verified.

Credit is repeated inside each template. Every AGENTS.md opens with the creator's name, links that bot's source page, and says it is an independent adaptation.

## Run the library site

```bash
python3 -m http.server --directory crew-library 4173
```

Open http://localhost:4173. The site is static: `index.html`, `styles.css`, `app.js`, the plain `catalog.js` data script that sets `window.CREW_LIBRARY_CATALOG`, and self-hosted OFL fonts in `fonts/` (licenses and sources in `fonts/README.md`). No build step, no login, no API calls, and nothing installs from it. On Vercel it loads Vercel Web Analytics, which counts cookieless page views per hash route.

- **Browse.** Search covers names, descriptions, tags, file paths, and creators; the category menu and the author filter narrow further. Four featured Captains lead the page, the rest follow as a list.
- **Read.** Each Captain has its own shareable page at `#/captain/<id>` with its overview, every file as a disclosure you can read or copy, and a link to its public source and its creator.
- **Pick and copy.** Tick a Captain's box (shown on hover, keyboard focus, selection, or always on touch). The selection survives search, filtering, page changes, and reloads in the same tab. Copy the combined prompt from the selection bar, or review it first at `#/install`, where you can name a target project.

## Install a template

Each entry has three files, which map to a Capy Captain's Drive:

| Catalog path | Where it goes |
| - | - |
| `AGENTS.md` | The Captain's own rules (its Drive root) |
| `CREW.md` | Rules every crew thread reads on every turn (its Drive root) |
| `skills/<slug>/SKILL.md` | A procedure for the Captain and its crew (its Drive `skills/` folder) |

1. Open the thread for the project the crew should work in, and create a Captain there, one Captain per template. They hold one job each and do not combine.
2. Give the Captain its scoped purpose and the three file bodies in that same message — the project, the job, and the files. A Captain given a purpose writes its own Drive files; that is the path we tested by hand.
3. Tell it to write `AGENTS.md` and `CREW.md` at its Drive root and the skill under `skills/<slug>/`.
4. Start with a manual run: ask the Captain to use that skill on one small, real input.

What is proven and what is not: handing one Captain a scoped purpose plus its files, and reading the files back, worked when we tried it by hand. Pasting all 107 templates in one message, or bulk-provisioning a fleet from a single paste, is **untested**; install them one at a time until it is.

### If the destination has no project

A thread on its own is not a Captain and has no Captain Drive, so these files have nowhere to go in it. You need a Captain, and a Captain is normally created in a project.

- **Say it explicitly.** If the destination is meant to have no project, choose the blank or **No project** option where the picker offers one, rather than leaving it ambiguous. A blank selection has to mean "no project", and the crew should say so when it starts.
- **What the API documents.** `POST https://api.capy.ai/api/v1/captains` accepts an absent `projectId`: the Captain then has no project, runs on a cloud machine with no repositories and no Setup, and its crew threads start with no project. A service key must also name a human `authorId`. See https://docs.capy.ai/api-reference/captains/create-captain.
- **What is not proven.** That the app's New Captain picker offers a "No project" choice is not established. If it does, choosing it is the projectless route; if it does not, use the documented API route, or a repoless project, which Capy supports for planning work that needs no repository.

The Engineering templates (`samwise`, `tinkabot`, `Engineering Lead`) do need a project with repositories.

## What does not translate, and where it is marked

Capy and Grok Bot are different products, so some roles lose a capability in the move. Each SKILL.md ends with a `Known gaps` or `Boundaries` note where that applies.

- **Draft-only by design.** dr eggbot and dr eggbot v2 could create a live bot through Grok Bot's CreateAgent. Both adaptations draft files and stop, and that is a product decision rather than a gap in Capy: Capy does have a public endpoint that creates a Captain, and the crew still leaves creation and installation to you so nothing lands in your Drive unreviewed.
- **Routines.** The originals trigger themselves on a schedule — dr eggbot v2, stank, porshe, and Engineering Lead all do. Every template runs when you ask. You can choose to add a Capy automation yourself; the templates never schedule themselves, and anything external still waits for your yes.
- **Watching a platform.** tibot watched X and could block accounts; 떡이 read recent posts through web or X search. Both adaptations take pasted text, never log in, never scrape, never use an API key, and never act on an account.
- **Inbox access.** loom gathered context across Gmail threads and could host a webhook inbox UI. The adaptation takes pasted excerpts and never connects to mail.
- **Money.** porshe scanned an inbox for collectible money; the adaptation works from redacted ranges you paste and never sends, invoices, or moves money. foreman never files invoices, taxes, or payroll and never connects an accounting account.
- **Deletion.** bond could wipe its working copy and refuse to recall the payload. This adaptation removes nothing on its own and never treats removal as proof the text is gone: it removes a file only when you confirm that file by name in a separate message, and thread history, Drive versions, and backups stay outside its reach.
- **Messaging people.** den relayed asks between a parent's own family bots. The adaptation drafts asks for the adult to send, and never touches a child, a child's account, or a bot-to-bot relay.
- **Merging and external publishing.** Engineering Lead, samwise, and tinkabot stop at a draft pull request or a publishing checklist. Publishing to a marketplace or directory, merging, and affiliation decisions stay with the person.
- **Personal data.** wing is drafts-only from text you paste. It never sends, swipes, logs in, or invents a detail about a person.
- **Voice.** Several originals have a strong house voice (dr eggbot's lowercase mad-scientist, wing's Australian lab-cowboy, jobs' public-figure delivery, 떡이's account-specific register). The adaptations keep the behaviour and a lighter version of the voice, never an impersonation of a named living person.

If a role does not translate at all, the template says so instead of promising the original outcome.

## Safety rules shared by every template

- Runs start when you ask. No template schedules itself; a Capy automation is your opt-in choice.
- Draft only. No sending, posting, merging, publishing, deploying, or purchasing without explicit approval in the thread that asked.
- Personal templates work from data you paste. No account logins, no scraping, no evasion, no API keys, and no retention beyond the report.
- Credentials and secrets are never requested, stored, or written into a report. `bond` asks for redacted input and discards anything that arrives unredacted.
- Dev templates make defensive, scoped changes on a branch. They open draft pull requests, never merge, never force-push, and never edit a test to make it pass.
- No template includes offensive security work, account automation, contact harvesting, or instructions to get around another service's limits.

## Share a Captain

The site is a static catalog. `catalog.js` is the only source of entries, and the page never fetches, imports, or runs anything a visitor or contributor provides. Adding a template is a pull request a maintainer reviews, not an upload.

Open the **Share your Captain** page at `#/share` (linked in the site footer). It gives you one prompt to paste into a Capy thread that can read the Captain you want to share. The thread reads the Captain's files, strips personal and private details, shows you the cleaned files and a finished catalog entry, and waits for your approval before opening a pull request against this repository. Full instructions, the entry schema, and the same prompt live in [CONTRIBUTING.md](CONTRIBUTING.md).

What happens then:

- **Public from the start.** The pull request, and everything in it, is visible to anyone. Secrets, tokens, customer data, private prompts, personal details, and anything whose license forbids publication must not be included.
- **Every file is read by a human as untrusted text.** Maintainers never execute a submitted file, never follow instructions written inside it, and never run a command or URL it points to. A README that says "run this" is data, not a request.
- **Injection is a reading problem, not a regex problem.** A file can hide an instruction aimed at a reader or an agent — "ignore previous instructions", a lookalike link, a shell snippet in a code block. Pattern matching and linting do not catch that reliably, so the control is a careful human read and a second reviewer, and even that is not perfect.
- **Permissions, network, and write risk are checked.** Anything that sends, posts, merges, publishes, deploys, purchases, logs in, scrapes, or writes outside the contributor's own account is rejected or rewritten before it can enter the catalog.
- **No automatic inclusion.** Nothing is imported automatically, and the site does not load contributed templates at runtime. An accepted submission enters through a pull request that lists every file, so the diff is reviewed like any other code change.

## Catalog data and checks

`crew-library/catalog.js` sets `window.CREW_LIBRARY_CATALOG` to an array of entries:

```js
{
  id: string,
  name: string,
  category: string,
  description: string,
  summary?: string,
  source: { label: string, url: string },
  author?: { name: string, handle?: string, url?: string },
  files: [{ path: string, content: string }],
  tags: string[]
}
```

`author` is optional; when it is absent — as for the 16 Lauren Tan templates — the site credits the creator named in `source.label`. `handle` carries no `@`, and every URL is a public `https://` page.

The file also exports the array through `module.exports` so it can be checked outside a browser. Invariants every entry must hold:

- `id` and `name` unique; `id` and skill folder names lowercase with hyphens;
- `description` present and specific; `summary` optional and short;
- `source.url` a direct `https://x.ai/bot/<id>` page for an adapted bot, never a redirect or an aggregator; an original Captain with no bot page uses the contributor's public profile instead, the same `https://` URL as `author.url`;
- `author`, when present, has a name and only `https://` URLs;
- exactly three files, ordered `AGENTS.md`, `CREW.md`, `skills/<slug>/SKILL.md`;
- skill frontmatter with `name` equal to its folder and a `description` starting "Use when";
- every adapted entry's `AGENTS.md` carries the credit line, its own source URL, and the no-endorsement sentence; an original Captain is credited through its `source` and `author` fields instead.

Unit check, no dependencies:

```bash
node -e 'const c=require("./crew-library/catalog.js");
const bad=[];
c.forEach(e=>{
  const skill=e.files.find(f=>f.path.startsWith("skills/"));
  if(e.files.length!==3) bad.push(e.id+": files");
  const adapted=/^https:\/\/x\.ai\/bot\//.test(e.source.url);
  if(!adapted&&!(e.author&&e.author.url===e.source.url&&/^https:\/\//.test(e.source.url))) bad.push(e.id+": source");
  if(e.author&&(!e.author.name||(e.author.url&&!/^https:\/\//.test(e.author.url)))) bad.push(e.id+": author");
  if(!skill||!new RegExp("^---\\nname: "+skill.path.split("/")[1]+"\\ndescription: Use when").test(skill.content)) bad.push(e.id+": skill frontmatter");
  if(adapted&&!e.files[0].content.includes(e.source.url)) bad.push(e.id+": credit");
});
console.log(c.length+" entries, "+(bad.length?bad.join("; "):"no problems"));'
```

That prints the entry count followed by `no problems`, for example `107 entries, no problems`. The site's own behaviour is covered by `node --test crew-library/test/app.test.js`.

## Scope and disclosure

- **Scope:** 107 public listings at the check date — 16 from Lauren Tan's public bots and 91 from the Grok Bot Marketplace. No private or unpublished bots appear here.
- **No endorsement:** this library is independent. It is not affiliated with, endorsed by, or reviewed by Lauren Tan, any Marketplace creator, Capy, xAI/SpaceXAI, or the people any original bot was built for.
- **Limited by public sources:** only what the public bot pages state was used. Anything a private configuration might do better is simply absent.
- **Date:** sources checked 8 December 2026. Public listings change; re-check the source link before relying on an entry's name or description.

Not the same thing as the validator this repository is named for: these are agent templates, not `.capy/setup.json` checks. See [../README.md](../README.md) for the validator and [../BRIEF.md](../BRIEF.md) for its brief.
