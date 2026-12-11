'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  filterEntries,
  getCategories,
  buildPrompt,
  isHttpsUrl,
  normalizeEntries,
  buildFileTree,
  visibleTreeKeys,
  fileKind,
  formatBytes,
  parseMarkdown,
  parseInline,
  parseRoute,
  avatarSvg
} = require('../app.js');

const catalog = [
  {
    id: 'ship-review',
    name: 'Ship Review',
    category: 'Shipping',
    description: 'Review a branch and write an honest ship report.',
    summary: 'Branch review crew.',
    files: [
      { path: 'AGENTS.md', content: '# Ship Review\n\nReview before merge.\n' },
      { path: 'skills/review/SKILL.md', content: '# Review\n\n```bash\nnpm test\n```\n' }
    ],
    tags: ['review', 'git'],
    source: { label: 'Crew Library example', url: 'https://example.com/review' }
  },
  {
    id: 'bug-triage',
    name: 'Bug Triage',
    category: 'Maintenance',
    description: 'Group incoming bugs by area and severity.',
    files: [{ path: 'CREW.md', content: 'Triage only.\n' }],
    tags: ['bugs', 'triage'],
    source: { label: 'Internal seed', url: 'http://insecure.example.com/triage' }
  },
  {
    id: 'docs-writer',
    name: 'Docs Writer',
    category: 'Writing',
    description: 'Draft and polish documentation pages.',
    files: [{ path: 'AGENTS.md', content: '# Docs\n' }],
    tags: ['docs']
  }
];

test('filters by tokens across names, descriptions, tags, and file paths', () => {
  assert.deepEqual(filterEntries(catalog, { query: 'review' }).map((e) => e.id), ['ship-review']);
  assert.deepEqual(filterEntries(catalog, { query: 'triage bugs' }).map((e) => e.id), ['bug-triage']);
  assert.deepEqual(filterEntries(catalog, { query: 'CREW.md' }).map((e) => e.id).sort(), ['bug-triage']);
  assert.deepEqual(filterEntries(catalog, { query: 'does-not-exist' }), []);
});

test('multi-token search requires every token and ignores case and whitespace', () => {
  assert.deepEqual(filterEntries(catalog, { query: '  DOCS   writer ' }).map((e) => e.id), ['docs-writer']);
  assert.deepEqual(filterEntries(catalog, { query: 'docs triage' }), []);
});

test('filters by category and treats all as no filter', () => {
  assert.deepEqual(filterEntries(catalog, { category: 'Maintenance' }).map((e) => e.id), ['bug-triage']);
  assert.equal(filterEntries(catalog, { category: 'all' }).length, 3);
  assert.equal(filterEntries(catalog, { category: '' }).length, 3);
  assert.equal(filterEntries(catalog, { category: 'Nope' }).length, 0);
});

test('search and category combine', () => {
  assert.deepEqual(filterEntries(catalog, { query: 'review', category: 'Shipping' }).map((e) => e.id), ['ship-review']);
  assert.deepEqual(filterEntries(catalog, { query: 'review', category: 'Writing' }), []);
});

test('categories are unique and sorted', () => {
  assert.deepEqual(getCategories(catalog), ['Maintenance', 'Shipping', 'Writing']);
  assert.deepEqual(getCategories([]), []);
});

test('normalizeEntries keeps valid entries, fills defaults, and drops duplicates', () => {
  const list = normalizeEntries([
    { id: 'a', name: 'A', files: [{ path: 'AGENTS.md', content: 'x' }, { path: '' }] },
    { id: 'a', name: 'Duplicate A' },
    { name: 'No Id' },
    { id: 'b', name: '   ' },
    null
  ]);
  assert.deepEqual(list.map((e) => e.id), ['a', 'template-2']);
  assert.equal(list[0].category, 'Uncategorized');
  assert.equal(list[0].files.length, 1);
});

test('prompt includes every file of every selected template and the target project', () => {
  const prompt = buildPrompt(catalog.slice(0, 2), { project: 'capy-doctor' });
  assert.match(prompt, /Target project: capy-doctor/);
  for (const entry of catalog.slice(0, 2)) {
    assert.match(prompt, new RegExp('### ' + entry.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    for (const file of entry.files) {
      assert.ok(prompt.includes('#### ' + file.path), 'missing path ' + file.path);
      assert.ok(prompt.includes(file.content.trim()), 'missing content for ' + file.path);
    }
  }
  assert.match(prompt, /Create only the Captains listed/);
  assert.match(prompt, /ask before overwriting it/);
  assert.match(prompt, /Do not launch jobs, automations, integrations/);
});

test('prompt defaults to no project without assuming a project picker exists', () => {
  const prompt = buildPrompt([catalog[2]]);
  assert.match(prompt, /Target project: none \(no project\)/);
  assert.match(prompt, /new thread that has no project/);
  assert.match(prompt, /choose "No project" if your composer offers it/);
  assert.match(prompt, /A new thread started inside a project still inherits that project/);
  assert.match(prompt, /Before creating anything, confirm the target project selection/);
  assert.match(prompt, /stop and ask me; do not assume that project/);
  assert.match(prompt, /choose the intended project or stop; do not silently fall back/);
  assert.ok(!prompt.includes('No project selected'));
  assert.ok(!prompt.includes('current project'));
  assert.ok(!prompt.includes('inherits its own project'));

  const blank = buildPrompt([catalog[2]], { project: '   ' });
  assert.match(blank, /choose the intended project or stop/);
});

test('explicit project targets that project thread and keeps the value verbatim', () => {
  const prompt = buildPrompt([catalog[0]], { project: '  capy-doctor  ' });
  assert.match(prompt, /Target project: capy-doctor/);
  assert.match(prompt, /Open a thread inside the "capy-doctor" project/);
  assert.match(prompt, /confirm the thread's project is "capy-doctor"/);
  assert.match(prompt, /stop and ask me; do not create anything in another project/);
  assert.ok(!prompt.includes('No project'));
});

test('prompt is framed as a plan and ends with separate creation and readback verification', () => {
  const prompt = buildPrompt([catalog[0]]);
  assert.match(prompt, /This prompt is a plan, not an installation/);
  assert.match(prompt, /## Final verification/);
  assert.match(prompt, /confirm creation and readback separately/);
  assert.match(prompt, /Capy reports the Captain with the intended name and purpose/);
  assert.match(prompt, /Captain itself reports every listed file present in its Drive root/);
  assert.match(prompt, /one each, no extra, no renamed/);
  assert.match(prompt, /missing, extra, renamed, or failed writes/);
});

test('prompt guards provisioning with normal creation, duplicate lookup, and no API', () => {
  const prompt = buildPrompt([catalog[0]], {});
  assert.match(prompt, /normal Captain creation flow/);
  assert.match(prompt, /Do not call the public Capy API, use an API key, or script provisioning/);
  assert.match(prompt, /read-only Captain lookup in the intended project when available/);
  assert.match(prompt, /do not proceed for that name; stop and tell me/);
  assert.match(prompt, /Never overwrite an existing Captain, its purpose, or its files/);
  assert.match(prompt, /confirm separately: \(1\) Capy reports the Captain/);
  assert.match(prompt, /\(2\) the Captain's readback shows every listed file/);
  assert.match(prompt, /Do not call it installed from creation alone or from the brief alone/);
  assert.match(prompt, /Do not launch jobs, automations, integrations/);
});

test('template ids are identifiers only and never imply Drive paths', () => {
  const prompt = buildPrompt(catalog, {});
  for (const entry of catalog) {
    assert.match(prompt, new RegExp('template id "' + entry.id + '" \\(identifier only\\)'));
    assert.ok(prompt.includes('- Template id: ' + entry.id + ' (identifier only; not a Drive path or folder name)'));
    assert.ok(!prompt.includes('Drive folder: ' + entry.id));
  }
  assert.ok(!prompt.includes('Drive folder: '));
  assert.ok(!prompt.includes('Drive folder "'));
  assert.match(prompt, /never create a Drive folder named after an id/);
});

test('prompt lists every chosen id and every chosen file exactly once', () => {
  const prompt = buildPrompt(catalog, {});
  for (const entry of catalog) {
    for (const file of entry.files) {
      assert.ok(prompt.includes('#### ' + file.path), 'missing ' + file.path);
    }
  }
  assert.equal(prompt.split('### Ship Review').length - 1, 1);
  assert.equal(prompt.split('### Bug Triage').length - 1, 1);
});

function briefFor(prompt, name) {
  const start = prompt.indexOf('===== BEGIN CREW LIBRARY BRIEF: ' + name + ' =====');
  const end = prompt.indexOf('===== END CREW LIBRARY BRIEF: ' + name + ' =====');
  assert.ok(start !== -1 && end > start, 'missing brief for ' + name);
  return prompt.slice(start, end);
}

test('each purpose brief is self-contained and holds only its own files', () => {
  const prompt = buildPrompt(catalog, {});
  const ship = briefFor(prompt, 'Ship Review');
  const triage = briefFor(prompt, 'Bug Triage');
  assert.ok(ship.includes('#### AGENTS.md'));
  assert.ok(ship.includes('#### skills/review/SKILL.md'));
  assert.ok(ship.includes('Review before merge.'));
  assert.ok(!ship.includes('Triage only.'));
  assert.ok(!triage.includes('Review before merge.'));
  assert.ok(triage.includes('#### CREW.md'));
  assert.ok(triage.includes('Triage only.'));
});

test('purpose brief writes and reads only in the Captain Drive root and stays idle', () => {
  const prompt = buildPrompt([catalog[0]], {});
  const brief = briefFor(prompt, 'Ship Review');
  assert.match(brief, /Write the files below into your own Captain Drive root/);
  assert.match(brief, /top level of your Captain Drive/);
  assert.match(brief, /Do not write into any repository, project folder, or a subfolder named "ship-review"/);
  assert.match(brief, /use your Captain Drive root only/);
  assert.match(brief, /Read each file back from your Captain Drive root and confirm the content matches exactly/);
  assert.match(brief, /Report the exact paths you wrote and read/);
  assert.match(brief, /Then stay idle: do not launch jobs, automations, integrations, or scheduled runs/);
  assert.ok(!brief.includes('===== END') || brief.indexOf('===== END') === -1);
});

test('brief without files still tells the Captain to stay idle', () => {
  const prompt = buildPrompt([{ id: 'empty', name: 'Empty', category: 'Test', description: 'No files.', files: [] }]);
  const brief = briefFor(prompt, 'Empty');
  assert.match(brief, /No files are included with this template/);
  assert.match(brief, /3\. Then stay idle/);
  assert.match(brief, /_No files are included with this template._/);
});

test('path traversal, backslashes, and absolute paths are removed before prompt and UI', () => {
  const hostile = normalizeEntries([
    {
      id: 'safe-id',
      name: 'Hostile Paths',
      category: 'Test',
      files: [
        { path: '../escape.md', content: 'BAD1' },
        { path: 'skills/../../escape.md', content: 'BAD2' },
        { path: '..\\escape.md', content: 'BAD3' },
        { path: 'skills\\escape.md', content: 'BAD4' },
        { path: '/etc/passwd', content: 'BAD5' },
        { path: 'C:\\Windows\\x', content: 'BAD6' },
        { path: 'skills//double.md', content: 'BAD7' },
        { path: './AGENTS.md', content: 'GOOD' },
        { path: 'skills/review/SKILL.md', content: 'ALSO GOOD' }
      ]
    }
  ]);
  assert.deepEqual(hostile[0].files.map((f) => f.path), ['AGENTS.md', 'skills/review/SKILL.md']);
  const prompt = buildPrompt(hostile);
  assert.ok(!prompt.includes('BAD'));
  assert.ok(!prompt.includes('../escape'));
  assert.ok(!prompt.includes('..\\escape'));
  assert.ok(!prompt.includes('#####'));
  assert.ok(!prompt.includes('\\'));
  assert.ok(prompt.includes('#### AGENTS.md'));
  assert.ok(prompt.includes('#### skills/review/SKILL.md'));
});

test('hostile template ids cannot become escaping Drive folders', () => {
  const list = normalizeEntries([
    { id: '../../outside', name: 'Escape' },
    { id: 'C:\\temp', name: 'Drive' },
    { id: 'ok-id', name: 'Fine' }
  ]);
  assert.deepEqual(list.map((e) => e.id), ['template-0', 'template-1', 'ok-id']);
  const prompt = buildPrompt(list);
  assert.ok(prompt.includes('Template id: template-0'));
  assert.ok(!prompt.includes('../../outside'));
});

test('prompt forbids implicit API lookups', () => {
  const prompt = buildPrompt([catalog[0]]);
  assert.match(prompt, /Do not call the Capy API/);
});

test('prompt omits unsafe source URLs but keeps the credit label', () => {
  const prompt = buildPrompt([catalog[1]]);
  assert.ok(!prompt.includes('http://insecure.example.com'));
  assert.match(prompt, /Source: Internal seed/);
  const safe = buildPrompt([catalog[0]]);
  assert.match(safe, /<https:\/\/example\.com\/review>/);
});

test('prompt lengthens code fences when template content contains backticks', () => {
  const prompt = buildPrompt([catalog[0]]);
  assert.ok(prompt.includes('````\n# Review\n\n```bash\nnpm test\n```\n````'));
  assert.ok(!prompt.includes('\n```\n# Review'));
});

test('prompt with no selection is empty', () => {
  assert.equal(buildPrompt([]), '');
  assert.equal(buildPrompt(undefined), '');
  assert.equal(buildPrompt([{ name: '' }]), '');
});

test('https URLs are validated and javascript URLs are rejected', () => {
  assert.equal(isHttpsUrl('https://example.com/a'), true);
  assert.equal(isHttpsUrl('http://example.com'), false);
  assert.equal(isHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isHttpsUrl('  '), false);
  assert.equal(isHttpsUrl(null), false);
});

test('sources with javascript URLs never reach the prompt', () => {
  const prompt = buildPrompt([
    {
      id: 'bad',
      name: 'Bad Source',
      category: 'Test',
      files: [{ path: 'AGENTS.md', content: 'x' }],
      source: { label: 'Bad', url: 'javascript:alert(1)' }
    }
  ]);
  assert.ok(!prompt.includes('javascript:'));
});

test('file tree nests skill folders, lists folders first, and sorts names case-insensitively', () => {
  const tree = buildFileTree([
    { path: 'README.md', content: '' },
    { path: 'skills/b-skill/SKILL.md', content: 'x' },
    { path: 'AGENTS.md', content: '' },
    { path: 'getposts.js', content: '' },
    { path: 'skills/a-skill/SKILL.md', content: 'y' },
    { path: '../escape.md', content: '' }
  ]);
  assert.deepEqual(tree.roots, ['skills/', 'AGENTS.md', 'getposts.js', 'README.md']);
  assert.deepEqual(tree.nodes['skills/'].children, ['skills/a-skill/', 'skills/b-skill/']);
  assert.equal(tree.nodes['skills/a-skill/SKILL.md'].depth, 3);
  assert.equal(tree.nodes['skills/a-skill/SKILL.md'].content, 'y');
  assert.equal(tree.nodes['../escape.md'], undefined);
});

test('visible tree keys skip the contents of closed folders', () => {
  const tree = buildFileTree([{ path: 'skills/x/SKILL.md' }, { path: 'CREW.md' }]);
  assert.deepEqual(visibleTreeKeys(tree), ['skills/', 'skills/x/', 'skills/x/SKILL.md', 'CREW.md']);
  const closed = new Set(['skills/x/']);
  assert.deepEqual(visibleTreeKeys(tree, { has: (k) => !closed.has(k) }), ['skills/', 'skills/x/', 'CREW.md']);
});

test('file kinds and sizes read like the Drive file chrome', () => {
  assert.equal(fileKind('skills/x/SKILL.md'), 'md');
  assert.equal(fileKind('lock.sh'), 'sh');
  assert.equal(fileKind('getposts.js'), 'js');
  assert.equal(fileKind('LICENSE'), 'file');
  assert.equal(formatBytes(258), '258 B');
  assert.equal(formatBytes(1024), '1 KB');
  assert.equal(formatBytes(1331), '1.3 KB');
});

test('markdown preview parses front matter, headings, lists, and fences without HTML', () => {
  const blocks = parseMarkdown('---\nname: weed\ndescription: Use it\n---\n\n# Title\n\n1. One\n2. Two\n\n- a\n  continued\n\n````\n<script>x</script>\n```\n````\n\nPlain <b>text</b>');
  assert.deepEqual(blocks.map((b) => b.type), ['props', 'h', 'ol', 'ul', 'code', 'p']);
  assert.deepEqual(blocks[0].items, [{ key: 'name', value: 'weed' }, { key: 'description', value: 'Use it' }]);
  assert.deepEqual(blocks[3].items, ['a continued']);
  assert.equal(blocks[4].text, '<script>x</script>\n```');
  assert.equal(blocks[5].text, 'Plain <b>text</b>');
});

test('inline markdown keeps only https links', () => {
  assert.deepEqual(parseInline('see `a.md` and **b** at [x](https://x.ai/bot) or [y](javascript:alert(1))'), [
    { type: 'text', text: 'see ' },
    { type: 'code', text: 'a.md' },
    { type: 'text', text: ' and ' },
    { type: 'strong', text: 'b' },
    { type: 'text', text: ' at ' },
    { type: 'link', text: 'x', href: 'https://x.ai/bot' },
    { type: 'text', text: ' or ' },
    { type: 'text', text: 'y' },
    { type: 'text', text: ')' }
  ]);
});

test('hash routes open a Captain page, the install page, or the index', () => {
  assert.deepEqual(parseRoute('#/captain/dr-eggbot'), { view: 'captain', id: 'dr-eggbot' });
  assert.deepEqual(parseRoute('#/captain/%ED%85%8C'), { view: 'captain', id: '\uD14C' });
  assert.deepEqual(parseRoute('#/captain/%E0%A4%A'), { view: 'captain', id: '%E0%A4%A' });
  assert.deepEqual(parseRoute('#/install'), { view: 'install' });
  assert.deepEqual(parseRoute(''), { view: 'index' });
  assert.deepEqual(parseRoute('#/captain/a/b'), { view: 'index' });
});

test('every catalog Captain gets a distinct inline avatar', () => {
  const real = normalizeEntries(require('../catalog.js'));
  const svgs = real.map((entry, i) => avatarSvg(entry, i));
  assert.equal(new Set(svgs).size, real.length);
  svgs.forEach((svg) => {
    assert.match(svg, /^<svg class="face"/);
    assert.doesNotMatch(svg, /<(script|image|foreignObject)|href=/);
  });
});

const {
  normalizeAuthor,
  getAuthors,
  catalogStats,
  describeCatalog,
  groupByCategory,
  avatarTraits
} = require('../app.js');

const people = [
  {
    id: 'alpha',
    name: 'Alpha',
    category: 'Research',
    summary: 'Reads papers.',
    source: { label: 'alpha by Ada Byron (@ada)', url: 'https://example.com/alpha' },
    author: { name: 'Ada Byron', handle: '@ada', url: 'https://x.com/ada' },
    files: [{ path: 'AGENTS.md', content: '# Alpha\n' }]
  },
  {
    id: 'beta',
    name: 'Beta',
    category: 'Writing',
    summary: 'Edits drafts.',
    source: { label: 'beta by ada (@ada)', url: 'https://example.com/beta' },
    files: [{ path: 'AGENTS.md', content: '# Beta\n' }]
  },
  {
    id: 'gamma',
    name: 'Gamma',
    category: 'Research',
    summary: 'Checks sources.',
    source: { label: 'gamma by Grace Hopper (@grace)', url: 'https://example.com/gamma' },
    author: { name: 'Grace Hopper', handle: 'grace', url: 'http://insecure.example.com/grace' },
    files: [{ path: 'AGENTS.md', content: '# Gamma\n' }]
  },
  {
    id: 'delta',
    name: 'Delta',
    category: 'Games',
    summary: 'Runs quizzes.',
    source: { label: 'Delta, a public bot', url: 'https://example.com/delta' },
    files: [{ path: 'AGENTS.md', content: '# Delta\n' }]
  }
];

test('author normalization keeps explicit authors, strips @, drops non-https urls, and falls back to the source label', () => {
  assert.deepEqual(normalizeAuthor({ name: ' Ada Byron ', handle: '@ada', url: 'https://x.com/ada' }), { name: 'Ada Byron', handle: 'ada', url: 'https://x.com/ada', key: 'ada' });
  assert.equal(normalizeAuthor({ name: 'Grace', url: 'javascript:alert(1)' }).url, '');
  assert.equal(normalizeAuthor({ name: 'Bad Handle', handle: 'not a handle!' }).handle, '');
  assert.deepEqual(normalizeAuthor({ handle: 'solo' }), { name: 'solo', handle: 'solo', url: '', key: 'solo' });
  assert.deepEqual(normalizeAuthor(undefined, { label: 'dr eggbot by Lauren Tan (@poteto)' }), { name: 'Lauren Tan', handle: 'poteto', url: '', key: 'poteto' });
  assert.deepEqual(normalizeAuthor(null, { label: 'thing by Someone' }), { name: 'Someone', handle: '', url: '', key: 'someone' });
  assert.equal(normalizeAuthor(null, { label: 'No credit here' }), null);
  assert.equal(normalizeAuthor(null, null), null);

  const list = normalizeEntries(people);
  assert.equal(list[0].author.key, 'ada');
  assert.equal(list[1].author.name, 'ada');
  assert.equal(list[2].author.url, '');
  assert.equal(list[3].author, null);
});

test('authors group by handle, prefer the fuller name, and sort by count', () => {
  const authors = getAuthors(people);
  assert.deepEqual(authors.map((a) => [a.key, a.name, a.count]), [['ada', 'Ada Byron', 2], ['grace', 'Grace Hopper', 1]]);
  assert.equal(authors[0].url, 'https://x.com/ada');
  assert.deepEqual(getAuthors([]), []);
});

test('search matches author names and handles, and the author filter narrows by key', () => {
  assert.deepEqual(filterEntries(people, { query: 'hopper' }).map((e) => e.id), ['gamma']);
  assert.deepEqual(filterEntries(people, { query: '@ada' }).map((e) => e.id), ['alpha', 'beta']);
  assert.deepEqual(filterEntries(people, { query: 'ada research' }).map((e) => e.id), ['alpha']);
  assert.deepEqual(filterEntries(people, { author: 'ada' }).map((e) => e.id), ['alpha', 'beta']);
  assert.deepEqual(filterEntries(people, { author: 'ADA', category: 'Writing' }).map((e) => e.id), ['beta']);
  assert.equal(filterEntries(people, { author: 'all' }).length, 4);
  assert.deepEqual(filterEntries(people, { author: 'nobody' }), []);
});

test('counts and the lede are derived from the data, never hard-coded', () => {
  assert.deepEqual(catalogStats(people), { captains: 4, categories: 3, authors: 2 });
  assert.equal(describeCatalog(catalogStats(people)), '4 Captains adapted from public Grok Bots by 2 creators. Read every file, pick a few, and copy one prompt you paste into Capy yourself.');
  assert.match(describeCatalog({ captains: 1, authors: 1 }), /^1 Captain adapted from public Grok Bots\. /);
  assert.match(describeCatalog({ captains: 0, authors: 0 }), /^0 Captains /);

  const real = require('../catalog.js');
  const stats = catalogStats(real);
  assert.equal(stats.captains, normalizeEntries(real).length);
  assert.equal(stats.categories, getCategories(real).length);
  assert.ok(stats.authors >= 1);
  assert.ok(describeCatalog(stats).startsWith(stats.captains + ' Captains'));
  assert.doesNotMatch(describeCatalog(stats), /sixteen/i);
});

test('every real Captain has a credited author', () => {
  normalizeEntries(require('../catalog.js')).forEach((entry) => {
    assert.ok(entry.author && entry.author.name, entry.id + ' has no author');
  });
});

test('groups follow category order and keep catalog order inside each group', () => {
  const groups = groupByCategory(normalizeEntries(people));
  assert.deepEqual(groups.map((g) => g.category), ['Games', 'Research', 'Writing']);
  assert.deepEqual(groups[1].entries.map((e) => e.id), ['alpha', 'gamma']);
  assert.deepEqual(groupByCategory([]), []);
});

test('avatars stay distinct at catalog scale', () => {
  const key = (t) => [t.fur, t.expression, t.head, t.tone].join('/');
  const keys = new Set();
  for (let i = 0; i < 420; i += 1) keys.add(key(avatarTraits(i)));
  assert.equal(keys.size, 420);
  for (let i = 1; i < 420; i += 1) {
    const a = avatarTraits(i - 1);
    const b = avatarTraits(i);
    assert.ok(a.fur !== b.fur && a.expression !== b.expression && a.head !== b.head && a.tone !== b.tone);
  }
  const synthetic = Array.from({ length: 110 }, (_, i) => ({ id: 'bot-' + i, name: 'Bot ' + i, category: 'Cat ' + (i % 13) }));
  const svgs = normalizeEntries(synthetic).map((entry, i) => avatarSvg(entry, i));
  assert.equal(new Set(svgs).size, 110);
  svgs.forEach((svg) => assert.doesNotMatch(svg, /<(script|image|foreignObject)|href=/));
});

test('the share prompt asks for approval, removes personal data, lists the schema, and opens a pull request', () => {
  const { buildContributionPrompt } = require('../app.js');
  const prompt = buildContributionPrompt({ captain: 'Weekly Digest', categories: ['Sales', 'Design'] });
  assert.match(prompt, /Captain to share: "Weekly Digest"/);
  assert.match(prompt, /explicit approval/);
  assert.match(prompt, /Do not continue until I clearly say yes/);
  assert.match(prompt, /personal and private/i);
  for (const word of ['names', 'emails', 'companies', 'repository names', 'private or internal URLs', 'tokens', 'account and workspace ids', 'customer data', 'internal project']) {
    assert.ok(prompt.includes(word), 'mentions ' + word);
  }
  for (const field of ['id:', 'name:', 'category:', 'summary:', 'description:', 'source:', 'author:', 'files:', 'tags:', 'AGENTS.md', 'CREW.md', 'skills/<skill-slug>/SKILL.md', 'Use when', '110 characters']) {
    assert.ok(prompt.includes(field), 'mentions ' + field);
  }
  assert.match(prompt, /currently: Sales, Design/);
  assert.match(prompt, /pull request/);
  assert.match(prompt, /udit19199\/capy-doctor/);
  assert.match(prompt, /Never push to main/);
  assert.match(prompt, /github\.com\/udit19199\/capy-doctor\/fork/);
  assert.match(prompt, /maintainer reviews/);
  assert.match(buildContributionPrompt({}), /ask me which of my Captains/);
});

test('CONTRIBUTING.md carries the same share prompt as the site', () => {
  const { buildContributionPrompt } = require('../app.js');
  const doc = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'CONTRIBUTING.md'), 'utf8');
  assert.ok(doc.includes(buildContributionPrompt({})));
  assert.match(doc, /Review checklist/);
});

test('each hash route reports its own Web Analytics page view', () => {
  const { pageviewFor } = require('../app.js');
  assert.deepEqual(pageviewFor(parseRoute('#/')), { route: '/', path: '/' });
  assert.deepEqual(pageviewFor(parseRoute('#/captain/a%20b')), { route: '/captain/[id]', path: '/captain/a%20b' });
  assert.deepEqual(pageviewFor(parseRoute('#/share')), { route: '/share', path: '/share' });
});

test('the share route opens the share view', () => {
  assert.deepEqual(parseRoute('#/share'), { view: 'share' });
});

test('the share view shows four decorative step mocks, titled cards, and a collapsed prompt', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  const start = html.indexOf('id="view-share"');
  const view = html.slice(start, html.indexOf('</main>', start));
  assert.ok(start > 0);
  const cards = view.match(/<li class="share-card">/g) || [];
  assert.equal(cards.length, 4);
  assert.equal((view.match(/class="mock" aria-hidden="true"/g) || []).length, 4);
  const titles = [...view.matchAll(/<h2 class="share-card-title">([^<]+)<\/h2>/g)].map((m) => m[1]);
  assert.deepEqual(titles, ['Paste', 'Clean', 'Approve', 'Pull request']);
  assert.match(view, /<h1[^>]*id="share-title"[^>]*>Share your Captain<\/h1>/);
  assert.match(view, /id="copy-share"/);
  assert.match(view, /id="copy-share-foot"/);
  assert.match(view, /<label for="share-captain">/);
  assert.match(view, /<label for="share-prompt"/);
  assert.match(view, /<details class="share-prompt-box" id="share-details">[\s\S]*<textarea id="share-prompt" readonly/);
  assert.doesNotMatch(view, /<details[^>]* open/);
  assert.match(view, /Nothing installs\./);
});
