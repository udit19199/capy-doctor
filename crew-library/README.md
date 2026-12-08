# Crew library — sourced Captain templates

Sixteen Capy crew templates adapted from Lauren Tan's (@poteto) publicly shared Grok Bots, written so a first run is safe. Sources checked 8 December 2026.

Every entry is a draft you review, not a working agent you install blind. None of them act on their own: a person starts each run, and nothing is sent, posted, merged, published, or purchased without approval in the thread that asked.

## Where the listings come from

Two kinds of public listing feed this library, and only one of them is primary.

- **A third-party directory.** Seven bots appear on the AI Field Report creator page for Lauren Tan (@poteto): https://aifieldreport.com/grokbot/creator/poteto. That page is a directory, not the source of truth, and it does not claim to list everything.
- **The direct source pages.** Nine more are public bot pages on x.ai that the directory does not list. Each carries the byline "by lauren" and a full public description, and each was fetched and read for this library. Three of the seven directory bots also have a public Bot Marketplace page there.

Where the two disagree or one is silent, the x.ai page wins, because it is the bot itself. No category, count, or description here is taken from a directory alone.

| Template | Catalog category | Public source (primary, x.ai) | Found via |
| - | - | - | - |
| dr eggbot | Agent design | https://x.ai/bot/_jOdbfkB16zxu7MRcmReE | directory |
| dr eggbot v2 | Agent design | https://x.ai/bot/rJW52lmFLtCvy2tSHcIag | directory |
| samwise | Engineering | https://x.ai/bot/XVhPCRTLUKviN4Lr4-AlP | directory |
| tinkabot | Engineering | https://x.ai/bot/-hmCmHB0ynJGvSKxeINfS | directory |
| wing | Personal | https://x.ai/bot/7tQzGIL3WcHG8_Nt7CVwv | directory |
| tibot | Personal | https://x.ai/bot/xZ4wRvomWqzCXnyYFr7i3 | directory |
| Engineering Lead | Engineering | https://x.ai/bot/Ks3X7JpD-6I86s3zkJFRh | directory |
| loom | Personal | https://x.ai/bot/cElGnAaR55iPHK2DGdPdu | direct share |
| bond | Personal | https://x.ai/bot/iZvo8_lHfF0csZ-YmcZpv | direct share |
| jobs | Product | https://x.ai/bot/LqFDQ8zlNLQqlFP_vvzs_ | direct share |
| stank | Personal | https://x.ai/bot/FuUabKAg1U5Hyi39TvpTi | direct share |
| porshe | Business ops | https://x.ai/bot/BXDRX1jaURkI4Tx70zLg6 | direct share |
| den | Personal | https://x.ai/bot/0aEcF7mtG_zsDWXEUeOGx | direct share |
| koala | Product | https://x.ai/bot/55VuCAFXxFDHyaGPU3Bxt | direct share |
| foreman | Business ops | https://x.ai/bot/cArvDM6FaDzcOxPn6BLfS | direct share |
| 떡이 | Personal | https://x.ai/bot/WWh_DzFT09A2-d12tUvj1 | direct share |

Marketplace canon exists for exactly three and is the same bot: https://grok.com/marketplace/bots/dr-eggbot-v2 (this slug serves the original **dr eggbot**), https://grok.com/marketplace/bots/tinkabot, and https://grok.com/marketplace/bots/engineering-lead, all marked "Made by Lauren Tan". The remaining links are share pages only.

About the count: **dr eggbot and dr eggbot v2 are two distinct listings** with different links and different public descriptions, so they are two templates here, and v2 is the later one. This is 16 distinct public listings at the check date, **not** a claim that these are every bot Lauren Tan has built or shared. Anything without a public page is out of scope, and neither the directory nor this library promises completeness.

A separate interview with Lauren Tan and Peng Zheng covers 14 bots the two of them use, including bots with no public page:

- https://creatoreconomy.so/p/grok-bot-team-14-best-bots-peng-zheng-lauren-tan (Behind the Craft, Peter Yang, 27 September 2026)

That episode is **not** the source of this library and must not be merged with it: it describes a different set and a different count, and it is paywalled. Nothing here claims to reproduce a bot from it.

## What is original here and what is not

- **Not ours:** the bot names, the one-line descriptions, the public categories, and the idea behind each bot. Those belong to Lauren Tan and the pages cited above.
- **Ours:** every file in this catalog. The AGENTS.md, CREW.md, and SKILL.md files are independent Capy adaptations written from the public descriptions. They are not Lauren Tan's configuration, prompts, skills, or routines, and nothing was copied from a private setup. Where a public description is thin, the file says less rather than inventing detail.
- **Some originals were built for other people.** `den` was a family-bot relay for a named parent, `koala` a launch bot for a named developer tool, `foreman` a construction-office bot for a named shop owner. The templates adapt the workflow only, not those people's setup or data, and none of them endorses this library.
- **Categories are ours.** The catalog groups templates as *Agent design*, *Engineering*, *Product*, *Business ops*, and *Personal*. The directory's own labels are not mirrored: it lists dr eggbot and dr eggbot v2 under Productivity, tinkabot and Engineering Lead under Coding & Dev, wing and tibot under Creators & Content, and samwise under Marketing. Treat those as the directory's opinion, not a classification we verified. The nine direct shares have no published category, so theirs is ours alone.

Credit is repeated inside each template. Every AGENTS.md opens with "Inspired by Lauren Tan (@poteto)", links that bot's source page, and says it is an independent adaptation.

## Run the library site

```bash
python3 -m http.server --directory crew-library 4173
```

Open http://localhost:4173. The site is static: `index.html`, `styles.css`, `app.js`, the plain `catalog.js` data script that sets `window.CREW_LIBRARY_CATALOG`, and self-hosted OFL fonts in `fonts/` (licenses and sources in `fonts/README.md`). No build step, no login, no API calls, and nothing installs from it.

- **Browse.** Search covers names, descriptions, tags, and file paths; the category menu narrows further. Four featured Captains lead the page, the rest follow as a list.
- **Read.** Each Captain has its own shareable page at `#/captain/<id>` with its overview, every file as a disclosure you can read or copy, and a link to its public source.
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

What is proven and what is not: handing one Captain a scoped purpose plus its files, and reading the files back, worked when we tried it by hand. Pasting all sixteen templates in one message, or bulk-provisioning a fleet from a single paste, is **untested**; install them one at a time until it is.

### If the destination has no project

A thread on its own is not a Captain and has no Captain Drive, so these files have nowhere to go in it. You need a Captain, and a Captain is normally created in a project.

- **Say it explicitly.** If the destination is meant to have no project, choose the blank or **No project** option where the picker offers one, rather than leaving it ambiguous. A blank selection has to mean "no project", and the crew should say so when it starts.
- **What the API documents.** `POST https://api.capy.ai/api/v1/captains` accepts an absent `projectId`: the Captain then has no project, runs on a cloud machine with no repositories and no Setup, and its crew threads start with no project. A service key must also name a human `authorId`. See https://docs.capy.ai/api-reference/captains/create-captain.
- **What is not proven.** That the app's New Captain picker offers a "No project" choice is not established. If it does, choosing it is the projectless route; if it does not, use the documented API route, or a repoless project, which Capy supports for planning work that needs no repository.

The Engineering templates (`samwise`, `tinkabot`, `Engineering Lead`) do need a project with repositories.

## What does not translate, and where it is marked

Capy and Grok Bot are different products, so some roles lose a capability in the move. Each SKILL.md ends with a `Known gaps` or `Boundaries` note where that applies.

- **Draft-only by design.** dr eggbot and dr eggbot v2 could create a live bot through Grok Bot's CreateAgent. Both adaptations draft files and stop, and that is a product decision rather than a gap in Capy: Capy does have a public endpoint that creates a Captain, and the crew still leaves creation and installation to you so nothing lands in your Drive unreviewed.
- **Routines.** The originals trigger themselves on a schedule — dr eggbot v2, stank, porshe, and Engineering Lead all do. Every template here is manual. Capy automations exist, but scheduling an agent to act without a person is outside this library's safety scope, and `stank` says plainly that it is worth less without its wake.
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

- Runs are manual. No unattended or scheduled work.
- Draft only. No sending, posting, merging, publishing, deploying, or purchasing without explicit approval in the thread that asked.
- Personal templates work from data you paste. No account logins, no scraping, no evasion, no API keys, and no retention beyond the report.
- Credentials and secrets are never requested, stored, or written into a report. `bond` asks for redacted input and discards anything that arrives unredacted.
- Dev templates make defensive, scoped changes on a branch. They open draft pull requests, never merge, never force-push, and never edit a test to make it pass.
- No template includes offensive security work, account automation, contact harvesting, or instructions to get around another service's limits.

## Submit a Captain

The site is a static catalog. `catalog.js` is the only source of entries, and the page never fetches, imports, or runs anything a visitor or submitter provides. Adding a template is a code change a maintainer makes and reviews, not an upload.

Use the **Submit a Captain** link in the site footer. It opens a public GitHub issue with the form's sections already in the body. The same questions live in [`.github/ISSUE_TEMPLATE/submit-a-captain.yml`](../.github/ISSUE_TEMPLATE/submit-a-captain.yml), which GitHub offers as a form once that file is on the default branch; until then the footer link is the working route.

The form asks for:

- a template name and a short description;
- a sanitized `AGENTS.md` (required), an optional `CREW.md`, and at most one optional `skills/<slug>/SKILL.md`;
- author, public source, and license, plus the exact list of files to be published;
- an explicit acknowledgement that the issue is public and that everything pasted will be published in this repository if accepted.

How submissions are handled:

- **Public from the start.** An issue submitted through the form is visible to anyone immediately. Secrets, tokens, customer data, private prompts, personal details, and anything whose license forbids publication must not be posted.
- **Every file is read by a human as untrusted text.** Maintainers never execute a submitted file, never follow instructions written inside it, and never run a command or URL it points to. A README that says "run this" is data, not a request.
- **Injection is a reading problem, not a regex problem.** A file can hide an instruction aimed at a reader or an agent — "ignore previous instructions", a lookalike link, a shell snippet in a code block. Pattern matching and linting do not catch that reliably, so the control is a careful human read and a second reviewer, and even that is not perfect.
- **Permissions, network, and write risk are checked.** Anything that sends, posts, merges, publishes, deploys, purchases, logs in, scrapes, or writes outside the submitter's own account is rejected or rewritten before it can enter the catalog.
- **No automatic inclusion.** Nothing is imported from an issue, and the site does not load user templates at runtime. An accepted submission enters through an explicit pull request that lists every file, so the diff is reviewed like any other code change.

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
  files: [{ path: string, content: string }],
  tags: string[]
}
```

The file also exports the array through `module.exports` so it can be checked outside a browser. Invariants every entry must hold:

- `id` and `name` unique; `id` and skill folder names lowercase with hyphens;
- `description` present and specific; `summary` optional and short;
- `source.url` a direct `https://x.ai/bot/<id>` page, never a redirect or an aggregator;
- exactly three files, ordered `AGENTS.md`, `CREW.md`, `skills/<slug>/SKILL.md`;
- skill frontmatter with `name` equal to its folder and a `description` starting "Use when";
- every `AGENTS.md` carries the credit line, its own source URL, and the no-endorsement sentence.

Unit check, no dependencies:

```bash
node -e 'const c=require("./crew-library/catalog.js");
const bad=[];
c.forEach(e=>{
  const skill=e.files.find(f=>f.path.startsWith("skills/"));
  if(e.files.length!==3) bad.push(e.id+": files");
  if(!/^https:\/\/x\.ai\/bot\//.test(e.source.url)) bad.push(e.id+": source");
  if(!skill||!new RegExp("^---\\nname: "+skill.path.split("/")[1]+"\\ndescription: Use when").test(skill.content)) bad.push(e.id+": skill frontmatter");
  if(!e.files[0].content.includes(e.source.url)) bad.push(e.id+": credit");
});
console.log(c.length+" entries, "+(bad.length?bad.join("; "):"no problems"));'
```

That prints `16 entries, no problems`.

## Scope and disclosure

- **Scope:** 16 public listings at the check date — 7 from the directory and 9 direct public shares. No private or unpublished bots appear here.
- **No endorsement:** this library is independent. It is not affiliated with, endorsed by, or reviewed by Lauren Tan, Capy, xAI/SpaceXAI, AI Field Report, or the people any original bot was built for.
- **Limited by public sources:** only what the public bot pages, the directory listing, and public interview material state was used. Anything a private configuration might do better is simply absent.
- **Date:** sources checked 8 December 2026. Public listings change; re-check the source link before relying on an entry's name or description.

Not the same thing as the validator this repository is named for: these are agent templates, not `.capy/setup.json` checks. See [../README.md](../README.md) for the validator and [../BRIEF.md](../BRIEF.md) for its brief.
