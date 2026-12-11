(function (global) {
  'use strict';

  var ALL_CATEGORIES = 'all';

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function asString(value) {
    return typeof value === 'string' ? value : '';
  }

  function asStringArray(value) {
    if (!Array.isArray(value)) return [];
    var out = [];
    for (var i = 0; i < value.length; i += 1) {
      if (typeof value[i] === 'string' && value[i].trim()) out.push(value[i].trim());
    }
    return out;
  }

  function isHttpsUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return false;
    try {
      var url = new URL(value.trim());
      return url.protocol === 'https:' && !!url.hostname;
    } catch (error) {
      return false;
    }
  }

  function normalizeSource(source) {
    if (!source || typeof source !== 'object') return null;
    var url = asString(source.url).trim();
    var label = asString(source.label).trim();
    if (!url && !label) return null;
    return { label: label || url, url: isHttpsUrl(url) ? url : '' };
  }

  function normalizeTemplatePath(value) {
    var path = asString(value).trim();
    if (!path) return '';
    if (path.indexOf('\\') !== -1) return '';
    if (/[\u0000-\u001f]/.test(path)) return '';
    while (path.indexOf('./') === 0) path = path.slice(2);
    if (!path || path.charAt(0) === '/') return '';
    if (/^[A-Za-z]:/.test(path)) return '';
    var segments = path.split('/');
    for (var i = 0; i < segments.length; i += 1) {
      if (!segments[i] || segments[i] === '.' || segments[i] === '..') return '';
    }
    return path;
  }

  function normalizeHandle(value) {
    var handle = asString(value).trim().replace(/^@+/, '');
    return /^[A-Za-z0-9_.-]{1,64}$/.test(handle) ? handle : '';
  }

  function authorKey(author) {
    return (author.handle || author.name).toLowerCase();
  }

  function normalizeAuthor(author, source) {
    var name = '';
    var handle = '';
    var url = '';
    if (author && typeof author === 'object') {
      handle = normalizeHandle(author.handle);
      name = asString(author.name).trim() || handle;
      url = isHttpsUrl(author.url) ? asString(author.url).trim() : '';
    }
    if (!name && source && source.label) {
      var m = /\sby\s+(.+?)\s*\(@([A-Za-z0-9_.-]+)\)\s*$/.exec(source.label);
      if (m) {
        name = m[1].trim();
        handle = normalizeHandle(m[2]);
      } else {
        m = /\sby\s+(.+?)\s*$/.exec(source.label);
        if (m) name = m[1].trim();
      }
    }
    if (!name) return null;
    var out = { name: name, handle: handle, url: url };
    out.key = authorKey(out);
    return out;
  }

  function safeDriveId(value, fallback) {
    var id = asString(value).trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) || id.indexOf('..') !== -1) return fallback;
    return id;
  }

  function normalizeEntry(entry, index) {
    if (!entry || typeof entry !== 'object') return null;
    var name = asString(entry.name).trim();
    if (!name) return null;
    var id = safeDriveId(entry.id, 'template-' + index);
    var files = [];
    if (Array.isArray(entry.files)) {
      for (var i = 0; i < entry.files.length; i += 1) {
        var file = entry.files[i];
        if (!file || typeof file !== 'object') continue;
        var path = normalizeTemplatePath(file.path);
        if (!path) continue;
        files.push({ path: path, content: typeof file.content === 'string' ? file.content : '' });
      }
    }
    var source = normalizeSource(entry.source);
    return {
      id: id,
      name: name,
      category: asString(entry.category).trim() || 'Uncategorized',
      description: asString(entry.description).trim(),
      summary: asString(entry.summary).trim(),
      source: source,
      author: normalizeAuthor(entry.author, source),
      files: files,
      tags: asStringArray(entry.tags)
    };
  }

  function normalizeEntries(list) {
    if (!Array.isArray(list)) return [];
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < list.length; i += 1) {
      var entry = normalizeEntry(list[i], i);
      if (!entry || seen[entry.id]) continue;
      seen[entry.id] = true;
      out.push(entry);
    }
    return out;
  }

  function searchTokens(query) {
    return asString(query).toLowerCase().split(/\s+/).filter(Boolean);
  }

  function haystackFor(entry) {
    var parts = [entry.name, entry.category, entry.description, entry.summary].concat(entry.tags);
    if (entry.author) parts.push(entry.author.name, entry.author.handle ? '@' + entry.author.handle : '');
    for (var i = 0; i < entry.files.length; i += 1) parts.push(entry.files[i].path);
    return parts.join(' ').toLowerCase();
  }

  function filterEntries(entries, options) {
    var list = normalizeEntries(entries);
    var opts = options || {};
    var tokens = searchTokens(opts.query);
    var category = asString(opts.category).trim();
    var author = asString(opts.author).trim().toLowerCase();
    return list.filter(function (entry) {
      if (category && category !== ALL_CATEGORIES && entry.category !== category) return false;
      if (author && author !== ALL_CATEGORIES && (!entry.author || entry.author.key !== author)) return false;
      if (!tokens.length) return true;
      var haystack = haystackFor(entry);
      for (var i = 0; i < tokens.length; i += 1) {
        if (haystack.indexOf(tokens[i]) === -1) return false;
      }
      return true;
    });
  }

  function getCategories(entries) {
    var seen = Object.create(null);
    var out = [];
    var list = normalizeEntries(entries);
    for (var i = 0; i < list.length; i += 1) {
      var category = list[i].category;
      if (!seen[category]) {
        seen[category] = true;
        out.push(category);
      }
    }
    return out.sort(function (a, b) {
      return a.localeCompare(b);
    });
  }

  function getAuthors(entries) {
    var byKey = Object.create(null);
    var out = [];
    var list = normalizeEntries(entries);
    for (var i = 0; i < list.length; i += 1) {
      var a = list[i].author;
      if (!a) continue;
      var item = byKey[a.key];
      if (!item) {
        item = byKey[a.key] = { key: a.key, name: a.name, handle: a.handle, url: a.url, count: 0 };
        out.push(item);
      }
      item.count += 1;
      if (a.name.length > item.name.length) item.name = a.name;
      if (!item.url && a.url) item.url = a.url;
    }
    return out.sort(function (a, b) {
      return b.count - a.count || a.name.localeCompare(b.name);
    });
  }

  function catalogStats(entries) {
    var list = normalizeEntries(entries);
    return {
      captains: list.length,
      categories: getCategories(list).length,
      authors: getAuthors(list).length
    };
  }

  function plural(n, word, many) {
    return n + ' ' + (n === 1 ? word : many || word + 's');
  }

  function describeCatalog(stats) {
    var s = stats || {};
    var n = Math.max(0, Number(s.captains) || 0);
    var a = Math.max(0, Number(s.authors) || 0);
    var lead = plural(n, 'Captain') + ' adapted from public Grok Bots' + (a > 1 ? ' by ' + a + ' creators' : '') + '.';
    return lead + ' Read every file, pick a few, and copy one prompt you paste into Capy yourself.';
  }

  function groupByCategory(entries) {
    var groups = [];
    var byName = Object.create(null);
    (Array.isArray(entries) ? entries : []).forEach(function (entry) {
      var g = byName[entry.category];
      if (!g) {
        g = byName[entry.category] = { category: entry.category, entries: [] };
        groups.push(g);
      }
      g.entries.push(entry);
    });
    return groups.sort(function (a, b) { return a.category.localeCompare(b.category); });
  }

  function fenceFor(content) {
    var longest = 0;
    var runs = asString(content).match(/`+/g);
    if (runs) {
      for (var i = 0; i < runs.length; i += 1) longest = Math.max(longest, runs[i].length);
    }
    return '`'.repeat(Math.max(3, longest + 1));
  }

  function buildPrompt(entries, options) {
    var list = normalizeEntries(entries);
    if (!list.length) return '';
    var opts = options || {};
    var project = asString(opts.project).trim();
    var lines = [];

    lines.push('# Install crew templates from the Crew Library');
    lines.push('');
    lines.push(project
      ? 'Target project: ' + project
      : 'Target project: none (no project)');
    lines.push('');
    lines.push('This bundle is self-contained. Do not fetch, clone, or download anything from the network: every file you need is included below.');
    lines.push('This prompt is a plan, not an installation: no Captain or file exists until the steps below are carried out and confirmed.');
    lines.push('');
    lines.push('## Where to run this');
    lines.push('');
    if (project) {
      lines.push('- Open a thread inside the "' + project + '" project and paste this entire prompt there.');
      lines.push("- Before creating anything, confirm the thread's project is \"" + project + '". If it is not, stop and ask me; do not create anything in another project.');
    } else {
      lines.push('- Paste this entire prompt into a new thread that has no project (choose "No project" if your composer offers it).');
      lines.push('- A new thread started inside a project still inherits that project.');
      lines.push('- Before creating anything, confirm the target project selection. If no target is named and the thread you are in belongs to a project, stop and ask me; do not assume that project.');
      lines.push('- If no projectless thread is available, choose the intended project or stop; do not silently fall back to another project.');
    }
    lines.push('- Paste the whole prompt as one message; do not trim the purpose briefs or file blocks.');
    lines.push('');
    lines.push('## How to provision');
    lines.push('');
    lines.push("- Create Captains only with Capy's normal Captain creation flow. Do not call the public Capy API, use an API key, or script provisioning.");
    lines.push('- Create one Captain per template below, with the exact name and the purpose/first brief block marked BEGIN and END. Create only the Captains listed; never overwrite, rename, or reuse an existing Captain.');
    lines.push('- Template ids are identifiers only. They are not Drive paths or folder names: never create a Drive folder named after an id.');
    lines.push("- Before creating a Captain, check for an existing Captain with the same name using Capy's normal read-only Captain lookup in the intended project when available. Do not use the public API or any key. If the lookup is unavailable, ambiguous, or you lack permission, do not proceed for that name; stop and tell me.");
    lines.push('- Never overwrite an existing Captain, its purpose, or its files. If a Captain with the same name already exists, stop for that name and report it.');
    lines.push("- Create first, then confirm separately: (1) Capy reports the Captain with the intended name and purpose, and (2) the Captain's readback shows every listed file at its Drive root with matching content. Do not call it installed from creation alone or from the brief alone.");
    lines.push('- Do not launch jobs, automations, integrations, or scheduled runs from the originating thread.');
    lines.push('- Do not call the Capy API for anything else or use implicit lookups to find projects, Captains, or files; use only what this prompt contains.');
    lines.push('');
    lines.push('## Captains to create');
    lines.push('');

    list.forEach(function (entry, index) {
      lines.push(index + 1 + '. ' + entry.name + ' (' + entry.category + ') - template id "' + entry.id + '" (identifier only)');
    });

    lines.push('');
    lines.push('## Templates');

    list.forEach(function (entry) {
      lines.push('');
      lines.push('### ' + entry.name + ' (' + entry.category + ')');
      lines.push('');
      lines.push('- Template id: ' + entry.id + ' (identifier only; not a Drive path or folder name)');
      if (entry.source) {
        lines.push('- Source: ' + entry.source.label + (entry.source.url ? ' <' + entry.source.url + '>' : ''));
      }
      if (entry.tags.length) lines.push('- Tags: ' + entry.tags.join(', '));
      lines.push('- Existing-Captain check: look up "' + entry.name + '" using Capy\'s normal read-only Captain lookup in the intended project when available. If one exists, the lookup cannot be performed, or the result is ambiguous, stop for this name and report it.');
      lines.push('');
      if (entry.summary) {
        lines.push(entry.summary);
        lines.push('');
      }
      if (entry.description) {
        lines.push(entry.description);
        lines.push('');
      }
      lines.push('#### Purpose / first brief for "' + entry.name + '"');
      lines.push('');
      lines.push('Paste everything between the markers below as this Captain\'s purpose and first brief.');
      lines.push('');
      lines.push('===== BEGIN CREW LIBRARY BRIEF: ' + entry.name + ' =====');
      lines.push('You are the Captain "' + entry.name + '".');
      lines.push('');
      lines.push('Purpose:');
      if (entry.summary) lines.push(entry.summary);
      if (entry.description) lines.push(entry.description);
      if (!entry.summary && !entry.description) lines.push('Maintain the files below as your own working crew template.');
      lines.push('');
      lines.push('First brief:');
      if (entry.files.length) {
        lines.push('1. Write the files below into your own Captain Drive root (the top level of your Captain Drive): ' + entry.files.map(function (file) { return file.path; }).join(', ') + '.');
        lines.push('   - Do not write into any repository, project folder, or a subfolder named "' + entry.id + '"; use your Captain Drive root only.');
        lines.push('   - If a file with the same name already exists in your Drive, stop and ask before overwriting it.');
        lines.push('2. Read each file back from your Captain Drive root and confirm the content matches exactly.');
        lines.push('3. Report the exact paths you wrote and read, plus any missing or mismatched file.');
        lines.push('4. Then stay idle: do not launch jobs, automations, integrations, or scheduled runs, and do not claim any automation works until it has been tested.');
      } else {
        lines.push('1. No files are included with this template. Create nothing beyond this Captain.');
        lines.push('2. Report that no files were provided.');
        lines.push('3. Then stay idle: do not launch jobs, automations, integrations, or scheduled runs, and do not claim any automation works until it has been tested.');
      }
      lines.push('');
      lines.push('Files (write verbatim at your Captain Drive root; this brief contains only these files):');
      if (!entry.files.length) {
        lines.push('');
        lines.push('_No files are included with this template._');
      }
      entry.files.forEach(function (file) {
        var fence = fenceFor(file.content);
        lines.push('');
        lines.push('#### ' + file.path);
        lines.push('');
        lines.push(fence);
        lines.push(file.content.replace(/\s+$/, ''));
        lines.push(fence);
      });
      lines.push('');
      lines.push('===== END CREW LIBRARY BRIEF: ' + entry.name + ' =====');
    });

    lines.push('');
    lines.push('## Final verification');
    lines.push('');
    lines.push('- For each Captain, confirm creation and readback separately: Capy reports the Captain with the intended name and purpose, and the Captain itself reports every listed file present in its Drive root with matching content.');
    lines.push('- Confirm the Captains match exactly the list above: one each, no extra, no renamed.');
    lines.push('- Report the verified file list, plus any missing, extra, renamed, or failed writes and any Captain that could not be checked, before claiming the install is complete.');
    lines.push('');
    return lines.join('\n');
  }


  var REPO = 'udit19199/capy-doctor';
  var REPO_URL = 'https://github.com/' + REPO;

  function buildContributionPrompt(options) {
    var opts = options || {};
    var captain = asString(opts.captain).trim();
    var categories = asStringArray(opts.categories);
    var lines = [];
    lines.push('# Share a Captain with the Crew Library');
    lines.push('');
    lines.push(captain
      ? 'Captain to share: "' + captain + '"'
      : 'Captain to share: ask me which of my Captains to share before doing anything else.');
    lines.push('');
    lines.push('This prepares one public submission to the Crew Library, an unofficial community catalog. Nothing is published until I approve the cleaned files here and a maintainer reviews and merges the pull request. Nothing installs or runs anywhere because of it.');
    lines.push('');
    lines.push('## 1. Read the files');
    lines.push('');
    lines.push("- Read the Captain's AGENTS.md, CREW.md and exactly one skill (skills/<skill-slug>/SKILL.md) from its Captain Drive. If it has several skills, ask me which one. If a file is missing, say so; do not invent one.");
    lines.push('- Do not fetch anything from the network except what step 5 needs to open the pull request.');
    lines.push('');
    lines.push('## 2. Remove personal and private details');
    lines.push('');
    lines.push("- Strip or generalize everything personal or private: people's names, emails, phone numbers, companies and clients, repository names, private or internal URLs, tokens, API keys, passwords, account and workspace ids, customer data, internal project and product names, and machine-specific paths.");
    lines.push('- Replace them with generic wording such as "your team", "the repository" or "your CRM" so the Captain still makes sense to a stranger.');
    lines.push('- Remove any instruction aimed at reviewers, maintainers or other agents, and anything that tells a reader to fetch, download or run remote code.');
    lines.push('');
    lines.push('## 3. Show me and wait for approval');
    lines.push('');
    lines.push('- Show me the cleaned AGENTS.md, CREW.md and SKILL.md in full, then list every removal or change you made.');
    lines.push('- Ask for my explicit approval. Do not continue until I clearly say yes. If I ask for changes, make them and show the files again.');
    lines.push('');
    lines.push('## 4. Format one catalog entry');
    lines.push('');
    lines.push('Write a single JavaScript object for the CATALOG array in crew-library/catalog.js with exactly these fields:');
    lines.push('');
    lines.push("- id: lowercase kebab-case slug, unique (not already used in crew-library/catalog.js).");
    lines.push('- name: the Captain name.');
    lines.push('- category: one category that already exists in crew-library/catalog.js' + (categories.length ? ' (currently: ' + categories.join(', ') + ')' : '') + '. Pick the closest and tell me which you chose.');
    lines.push('- summary: one line, at most 110 characters.');
    lines.push('- description: 2 to 4 sentences on what it does and what it will not do.');
    lines.push("- source: { label: '<Captain name> by <your name> (@handle)', url: a public https page for the original bot, or my public profile if there is none }.");
    lines.push("- author: { name, handle (optional, no @), url (optional, a public https profile) }.");
    lines.push("- files: [ { path: 'AGENTS.md', content }, { path: 'CREW.md', content }, { path: 'skills/<skill-slug>/SKILL.md', content } ]. The skill starts with frontmatter whose name matches the folder and whose description starts with \"Use when\".");
    lines.push('- tags: 2 to 5 short lowercase tags.');
    lines.push('');
    lines.push('Show me the finished entry before step 5.');
    lines.push('');
    lines.push('## 5. Open a pull request');
    lines.push('');
    lines.push('- Target the public GitHub repository ' + REPO + '. If you cannot push to it, fork it to my account first.');
    lines.push('- Create a new branch named crew/<id>. Never push to main or to any existing branch.');
    lines.push('- Add the entry to the end of the CATALOG array in crew-library/catalog.js, keep the file\'s formatting, and change nothing else.');
    lines.push('- Open a pull request titled "Add Captain: <name>" against the default branch. In its body, say what the Captain does, link the source, and confirm that personal details were removed and I approved the files.');
    lines.push('- If this thread cannot open the pull request, stop and give me the finished entry plus the fork link ' + REPO_URL + '/fork and the compare link ' + REPO_URL + '/compare so I can submit it myself.');
    lines.push('');
    lines.push('## What happens next');
    lines.push('');
    lines.push('Submissions are public pull requests. A maintainer reviews every file as untrusted text before anything appears in the library, and nothing installs automatically.');
    return lines.join('\n');
  }

  function compareNames(a, b) {
    var x = a.toLowerCase();
    var y = b.toLowerCase();
    if (x < y) return -1;
    if (x > y) return 1;
    return 0;
  }

  function buildFileTree(files) {
    var nodes = Object.create(null);
    var roots = [];
    function add(node) {
      nodes[node.key] = node;
      if (node.parent) nodes[node.parent].children.push(node.key);
      else roots.push(node.key);
    }
    (Array.isArray(files) ? files : []).forEach(function (file) {
      var path = normalizeTemplatePath(file && file.path);
      if (!path || nodes[path]) return;
      var segments = path.split('/');
      var parent = null;
      for (var i = 0; i < segments.length - 1; i += 1) {
        var dirKey = segments.slice(0, i + 1).join('/') + '/';
        if (!nodes[dirKey]) {
          add({ key: dirKey, name: segments[i], type: 'dir', parent: parent, depth: i + 1, children: [], path: dirKey.slice(0, -1) });
        }
        parent = dirKey;
      }
      add({
        key: path,
        name: segments[segments.length - 1],
        type: 'file',
        parent: parent,
        depth: segments.length,
        children: [],
        path: path,
        content: typeof file.content === 'string' ? file.content : ''
      });
    });
    function order(keys) {
      return keys.sort(function (a, b) {
        var na = nodes[a];
        var nb = nodes[b];
        if (na.type !== nb.type) return na.type === 'dir' ? -1 : 1;
        return compareNames(na.name, nb.name);
      });
    }
    order(roots);
    Object.keys(nodes).forEach(function (key) {
      order(nodes[key].children);
    });
    return { nodes: nodes, roots: roots };
  }

  function visibleTreeKeys(tree, expanded) {
    var out = [];
    var open = expanded || { has: function () { return true; } };
    function walk(keys) {
      keys.forEach(function (key) {
        out.push(key);
        var node = tree.nodes[key];
        if (node.type === 'dir' && open.has(key)) walk(node.children);
      });
    }
    walk(tree.roots);
    return out;
  }

  function fileKind(path) {
    var base = asString(path).split('/').pop().toLowerCase();
    var dot = base.lastIndexOf('.');
    var ext = dot === -1 ? '' : base.slice(dot + 1);
    if (ext === 'md' || ext === 'markdown') return 'md';
    if (ext === 'js' || ext === 'mjs' || ext === 'cjs') return 'js';
    if (ext === 'ts' || ext === 'tsx') return 'ts';
    if (ext === 'sh' || ext === 'bash' || ext === 'zsh') return 'sh';
    if (ext === 'json') return 'json';
    return 'file';
  }

  function byteLength(text) {
    var value = asString(text);
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value).length;
    return unescape(encodeURIComponent(value)).length;
  }

  function formatBytes(bytes) {
    var n = Math.max(0, Number(bytes) || 0);
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace(/\.0$/, '') + ' KB';
    return (n / (1024 * 1024)).toFixed(1).replace(/\.0$/, '') + ' MB';
  }

  function parseInline(text) {
    var source = asString(text);
    var out = [];
    var pattern = /(\x60+)([^\x60]|[^\x60][\s\S]*?[^\x60])\1(?!\x60)|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
    var last = 0;
    var match;
    while ((match = pattern.exec(source))) {
      if (match.index > last) out.push({ type: 'text', text: source.slice(last, match.index) });
      if (match[1]) out.push({ type: 'code', text: match[2] });
      else if (match[3]) out.push({ type: 'strong', text: match[3] });
      else if (isHttpsUrl(match[5])) out.push({ type: 'link', text: match[4], href: match[5].trim() });
      else out.push({ type: 'text', text: match[4] });
      last = pattern.lastIndex;
    }
    if (last < source.length) out.push({ type: 'text', text: source.slice(last) });
    return out;
  }

  function parseMarkdown(text) {
    var lines = asString(text).replace(/\r\n?/g, '\n').split('\n');
    var blocks = [];
    var paragraph = [];
    var list = null;
    var i = 0;

    function flushParagraph() {
      if (paragraph.length) blocks.push({ type: 'p', text: paragraph.join(' ') });
      paragraph = [];
    }
    function flushList() {
      if (list) blocks.push(list);
      list = null;
    }
    function flush() {
      flushParagraph();
      flushList();
    }

    if (lines[0] === '---') {
      var end = lines.indexOf('---', 1);
      if (end > 0) {
        var props = [];
        for (var p = 1; p < end; p += 1) {
          var kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(lines[p]);
          if (kv) props.push({ key: kv[1], value: kv[2] });
        }
        blocks.push({ type: 'props', items: props });
        i = end + 1;
      }
    }

    for (; i < lines.length; i += 1) {
      var line = lines[i];
      var fence = /^\s*(\x60{3,}|~{3,})(.*)$/.exec(line);
      if (fence) {
        flush();
        var marker = fence[1];
        var body = [];
        i += 1;
        while (i < lines.length) {
          var close = /^\s*(\x60{3,}|~{3,})\s*$/.exec(lines[i]);
          if (close && close[1].charAt(0) === marker.charAt(0) && close[1].length >= marker.length) break;
          body.push(lines[i]);
          i += 1;
        }
        blocks.push({ type: 'code', text: body.join('\n'), lang: fence[2].trim() });
        continue;
      }
      if (!line.trim()) {
        flush();
        continue;
      }
      var heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (heading) {
        flush();
        blocks.push({ type: 'h', level: heading[1].length, text: heading[2] });
        continue;
      }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
        flush();
        blocks.push({ type: 'hr' });
        continue;
      }
      var bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
      var number = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
      if (bullet || number) {
        flushParagraph();
        var kind = bullet ? 'ul' : 'ol';
        if (!list || list.type !== kind) {
          flushList();
          list = { type: kind, items: [], start: number ? parseInt(number[1], 10) : 1 };
        }
        list.items.push(bullet ? bullet[1] : number[2]);
        continue;
      }
      if (list && /^\s{2,}\S/.test(line)) {
        list.items[list.items.length - 1] += ' ' + line.trim();
        continue;
      }
      var quote = /^>\s?(.*)$/.exec(line);
      if (quote) {
        flush();
        blocks.push({ type: 'quote', text: quote[1] });
        continue;
      }
      flushList();
      paragraph.push(line.trim());
    }
    flush();
    return blocks;
  }
  var FEATURED_IDS = ['dr-eggbot-v2', 'account-book', 'distro-bot', 'critiquito'];
  var STORAGE_KEY = 'crew-library:selection';
  var GROUP_MIN = 20;

  var FILE_ROLES = {
    'AGENTS.md': "The Captain's own rules. Crew threads don't read it",
    'CREW.md': 'Rules every crew thread reads on every turn'
  };

  function fileRole(path) {
    if (FILE_ROLES[path]) return FILE_ROLES[path];
    if (/^skills\/[^/]+\/SKILL\.md$/.test(path)) return 'A procedure the Captain and its crew follow';
    return 'Template file';
  }

  function hashString(value) {
    var h = 2166136261;
    var s = asString(value);
    for (var i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  var INK = '#24160e';
  var FURS = [
    ['#9a6440', '#6e4529', '#c98f68'],
    ['#b5793f', '#7f5128', '#dca577'],
    ['#7a5236', '#523521', '#a97a5a'],
    ['#c08a55', '#8a5c33', '#e2b48a'],
    ['#8c5a46', '#5e3a2c', '#b98473']
  ];
  var HEADS = [
    { x: 26, y: 30, w: 68, h: 60, r: 20 },
    { x: 23, y: 33, w: 74, h: 56, r: 22 },
    { x: 29, y: 27, w: 62, h: 64, r: 18 }
  ];
  var EXPRESSIONS = 7;
  var TONES = 4;
  var PROPS = {
    headset: '<path d="M27 64a33 33 0 0 1 66 0" fill="none" stroke="#24160e" stroke-width="4.5" stroke-linecap="round"/><rect x="20" y="56" width="11" height="17" rx="4" fill="#a85448"/><rect x="89" y="56" width="11" height="17" rx="4" fill="#a85448"/><path d="M26 72q2 14 20 15" fill="none" stroke="#24160e" stroke-width="3" stroke-linecap="round"/><circle cx="47" cy="87" r="3.6" fill="#24160e"/>',
    gradcap: '<path d="M34 30 60 19l26 11-26 11z" fill="#24160e"/><path d="M45 35v7c0 4 30 4 30 0v-7" fill="#24160e"/><path d="M84 31v12" stroke="#e9a93a" stroke-width="2.5" stroke-linecap="round"/><circle cx="84" cy="45" r="2.6" fill="#e9a93a"/>',
    pencil: '<g transform="rotate(-30 94 92)"><rect x="89" y="68" width="10" height="7" rx="2" fill="#a85448"/><rect x="89" y="74" width="10" height="26" fill="#e9a93a"/><path d="M89 100h10l-5 10z" fill="#f1d8cb"/><path d="M92.4 106.8 94 110l1.6-3.2z" fill="#24160e"/></g>',
    wrench: '<g transform="rotate(35 94 92)"><path d="M94 112V86" stroke="#5b5048" stroke-width="7" stroke-linecap="round"/><path d="M86 70v5a8 8 0 0 0 16 0v-5" fill="none" stroke="#5b5048" stroke-width="6.5" stroke-linecap="round"/></g>',
    megaphone: '<path d="M82 88 104 76v30L82 94z" fill="#a85448" stroke="#24160e" stroke-width="2.5" stroke-linejoin="round"/><rect x="75" y="86" width="9" height="10" rx="2.5" fill="#24160e"/><path d="M85 95l3 10" stroke="#24160e" stroke-width="3" stroke-linecap="round"/><path d="M109 82q5 9 0 18" fill="none" stroke="#24160e" stroke-width="2.5" stroke-linecap="round"/>',
    clipboard: '<g transform="rotate(8 92 94)"><rect x="80" y="78" width="25" height="32" rx="3.5" fill="#a85448"/><rect x="83.5" y="82" width="18" height="25" rx="1.5" fill="#f8efe4"/><rect x="87" y="75" width="11" height="7" rx="2.5" fill="#24160e"/><path d="M87 89h11M87 94h11M87 99h7" stroke="#8c8277" stroke-width="2" stroke-linecap="round"/></g>',
    badge: '<path d="M84 70l8 12 8-12" fill="none" stroke="#a85448" stroke-width="3" stroke-linejoin="round"/><rect x="80" y="82" width="24" height="28" rx="3.5" fill="#f8efe4" stroke="#24160e" stroke-width="2.5"/><circle cx="92" cy="92" r="4.5" fill="#a85448"/><path d="M86 102h12" stroke="#24160e" stroke-width="2.5" stroke-linecap="round"/>',
    coin: '<circle cx="93" cy="95" r="13" fill="#e9a93a" stroke="#24160e" stroke-width="2.5"/><circle cx="93" cy="95" r="8.5" fill="none" stroke="#a85448" stroke-width="2"/><path d="M93 90v10" stroke="#a85448" stroke-width="2.5" stroke-linecap="round"/>',
    magnifier: '<circle cx="90" cy="88" r="10" fill="#f8efe4" fill-opacity=".55" stroke="#24160e" stroke-width="4"/><path d="M97.5 95.5 107 105" stroke="#24160e" stroke-width="5.5" stroke-linecap="round"/>',
    book: '<g transform="rotate(-8 92 96)"><rect x="78" y="84" width="30" height="22" rx="2.5" fill="#a85448"/><rect x="80" y="86" width="12" height="18" fill="#f8efe4"/><rect x="94" y="86" width="12" height="18" fill="#f8efe4"/><path d="M93 84v22" stroke="#24160e" stroke-width="2"/></g>',
    camera: '<rect x="78" y="84" width="30" height="22" rx="4" fill="#24160e"/><rect x="84" y="80" width="10" height="6" rx="2" fill="#24160e"/><circle cx="93" cy="95" r="7" fill="#f8efe4"/><circle cx="93" cy="95" r="3.6" fill="#a85448"/>',
    heart: '<path d="M93 110c-11-7-16-12-16-19a8 8 0 0 1 16-4 8 8 0 0 1 16 4c0 7-5 12-16 19z" fill="#a85448" stroke="#24160e" stroke-width="2.5" stroke-linejoin="round"/>',
    star: '<path d="m93 78 4.6 9.4 10.4 1.5-7.5 7.3 1.8 10.3-9.3-4.9-9.3 4.9 1.8-10.3-7.5-7.3 10.4-1.5z" fill="#e9a93a" stroke="#24160e" stroke-width="2.5" stroke-linejoin="round"/>',
    chat: '<path d="M80 78h26a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H94l-8 7v-7h-6a4 4 0 0 1-4-4V82a4 4 0 0 1 4-4z" fill="#f8efe4" stroke="#24160e" stroke-width="2.5" stroke-linejoin="round"/><circle cx="86" cy="89" r="2.2" fill="#24160e"/><circle cx="93" cy="89" r="2.2" fill="#24160e"/><circle cx="100" cy="89" r="2.2" fill="#24160e"/>',
    mug: '<path d="M80 84h20v18a6 6 0 0 1-6 6h-8a6 6 0 0 1-6-6z" fill="#f8efe4" stroke="#24160e" stroke-width="2.5" stroke-linejoin="round"/><path d="M100 88h3a5 5 0 0 1 0 10h-3" fill="none" stroke="#24160e" stroke-width="2.5"/><rect x="81.3" y="90" width="17.4" height="4" fill="#a85448"/><path d="M86 79q-2-4 1-7M93 79q-2-4 1-7" fill="none" stroke="#a85448" stroke-width="2.2" stroke-linecap="round"/>',
    gamepad: '<rect x="76" y="86" width="34" height="18" rx="9" fill="#24160e"/><path d="M85 91v8M81 95h8" stroke="#f8efe4" stroke-width="2.4" stroke-linecap="round"/><circle cx="100" cy="93" r="2.2" fill="#e9a93a"/><circle cx="104" cy="97" r="2.2" fill="#a85448"/>',
    pin: '<path d="M93 112s-12-13-12-22a12 12 0 0 1 24 0c0 9-12 22-12 22z" fill="#a85448" stroke="#24160e" stroke-width="2.5"/><circle cx="93" cy="90" r="4.5" fill="#f8efe4"/>',
    note: '<path d="M90 104V80l16-4v24" fill="none" stroke="#24160e" stroke-width="3" stroke-linejoin="round"/><ellipse cx="86" cy="104" rx="5" ry="4" fill="#24160e"/><ellipse cx="102" cy="100" rx="5" ry="4" fill="#24160e"/>'
  };
  var HEAD_PROPS = { headset: true, gradcap: true };
  var PROP_RULES = [
    [/sales|support|customer|success/i, 'headset'],
    [/recruit|hiring|talent|people/i, 'badge'],
    [/design|art|brand/i, 'pencil'],
    [/engineer|coding|dev|code|tech|software/i, 'wrench'],
    [/market|growth|social|ads|seo/i, 'megaphone'],
    [/business|ops|operation|admin/i, 'clipboard'],
    [/financ|money|invest|crypto|budget/i, 'coin'],
    [/educat|learn|study|school|tutor/i, 'gradcap'],
    [/research|science|analy|data/i, 'magnifier'],
    [/writ|blog|copy/i, 'book'],
    [/creator|content|media|video|photo/i, 'camera'],
    [/personal|life|home|family|health|fitness|wellness/i, 'heart'],
    [/product/i, 'star'],
    [/agent|automation|bot/i, 'chat'],
    [/productiv|assistant|plan/i, 'mug'],
    [/game|fun|entertain/i, 'gamepad'],
    [/travel|trip/i, 'pin'],
    [/music|audio|podcast/i, 'note']
  ];
  var PROP_POOL = ['star', 'chat', 'mug', 'note', 'pin', 'book', 'magnifier', 'coin'];

  function propFor(category) {
    var c = asString(category);
    if (!c) return '';
    for (var i = 0; i < PROP_RULES.length; i += 1) {
      if (PROP_RULES[i][0].test(c)) return PROP_RULES[i][1];
    }
    return PROP_POOL[hashString(c) % PROP_POOL.length];
  }

  function avatarTraits(index) {
    var i = Math.floor(Math.abs(Number(index) || 0));
    return { fur: i % FURS.length, expression: i % EXPRESSIONS, head: i % HEADS.length, tone: i % TONES };
  }

  function avatarTone(index) {
    return String(avatarTraits(index).tone);
  }

  function r1(n) {
    return Math.round(n * 10) / 10;
  }

  function eyesSvg(kind, lx, rx, ey) {
    function one(x, k) {
      if (k === 1) return '<path d="M' + r1(x - 4.2) + ' ' + r1(ey - 0.5) + 'q4.2 3.4 8.4 0" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>';
      if (k === 2) return '<path d="M' + r1(x - 4.2) + ' ' + r1(ey + 1.5) + 'q4.2-5 8.4 0" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>';
      if (k === 3) return '<circle cx="' + r1(x) + '" cy="' + r1(ey) + '" r="4.8" fill="#fff8ee"/><circle cx="' + r1(x) + '" cy="' + r1(ey + 0.6) + '" r="2.8" fill="' + INK + '"/><circle cx="' + r1(x + 1) + '" cy="' + r1(ey - 0.6) + '" r="1" fill="#fff8ee"/>';
      if (k === 5) return '<path d="M' + r1(x - 4) + ' ' + r1(ey + 0.5) + 'h8" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>';
      if (k === 6) return '<ellipse cx="' + r1(x) + '" cy="' + r1(ey) + '" rx="4.2" ry="4.4" fill="#fff8ee"/><circle cx="' + r1(x + 1.6) + '" cy="' + r1(ey + 0.4) + '" r="2.4" fill="' + INK + '"/>';
      return '<ellipse cx="' + r1(x) + '" cy="' + r1(ey) + '" rx="2.6" ry="3.4" fill="' + INK + '"/>';
    }
    if (kind === 4) return one(lx, 0) + one(rx, 2);
    return one(lx, kind) + one(rx, kind);
  }

  function avatarSvg(entry, index) {
    var t = avatarTraits(typeof index === 'number' && index >= 0 ? index : hashString(entry.id));
    var h = hashString(entry.id);
    var fur = FURS[t.fur];
    var hd = HEADS[t.head];
    var prop = propFor(entry.category);
    var onHead = !!HEAD_PROPS[prop];
    var extra = (h >>> 3) % 5;
    if (extra === 2 && onHead) extra = 0;
    var tilt = [-7, 0, 7][(h >>> 7) % 3] + ((h >>> 11) % 5) - 2;
    var ey = hd.y + hd.h * 0.32;
    var lx = 60 - hd.w * 0.27;
    var rx = 60 + hd.w * 0.27;
    var mw = hd.w * 0.8;
    var mh = hd.h * 0.5;
    var my = hd.y + hd.h * 0.44;
    var earL = hd.x + hd.w * 0.13;
    var earR = hd.x + hd.w * 0.87;
    function ear(cx, side) {
      return '<g class="cb-ear cb-ear-' + side + '"><circle cx="' + r1(cx) + '" cy="' + r1(hd.y + 4) + '" r="5.8" fill="' + fur[0] + '"/><circle cx="' + r1(cx) + '" cy="' + r1(hd.y + 4.6) + '" r="2.8" fill="' + fur[1] + '"/></g>';
    }
    var face = '<rect x="' + hd.x + '" y="' + hd.y + '" width="' + hd.w + '" height="' + hd.h + '" rx="' + hd.r + '" fill="' + fur[0] + '"/>' +
      '<rect x="' + r1(60 - mw / 2) + '" y="' + r1(my) + '" width="' + r1(mw) + '" height="' + r1(mh) + '" rx="' + r1(mh / 2) + '" fill="' + fur[1] + '"/>' +
      '<ellipse cx="53" cy="' + r1(my + mh * 0.3) + '" rx="1.8" ry="3" fill="' + INK + '"/><ellipse cx="67" cy="' + r1(my + mh * 0.3) + '" rx="1.8" ry="3" fill="' + INK + '"/>' +
      '<path d="M60 ' + r1(my + mh * 0.5) + 'v4M54 ' + r1(my + mh * 0.62) + 'q3 3 6 0q3 3 6 0" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
    var extras = '';
    if (extra === 1) extras = '<ellipse cx="' + r1(lx - 4) + '" cy="' + r1(ey + 9) + '" rx="5" ry="3" fill="#e0896b" opacity=".6"/><ellipse cx="' + r1(rx + 4) + '" cy="' + r1(ey + 9) + '" rx="5" ry="3" fill="#e0896b" opacity=".6"/>';
    else if (extra === 2) extras = '<circle cx="60" cy="' + r1(hd.y - 4) + '" r="7.5" fill="#e9a93a" stroke="' + INK + '" stroke-width="2"/><path d="M60 ' + r1(hd.y - 11) + 'q4-5 9-3q-3 5-9 3z" fill="#7d8a3c"/>';
    else if (extra === 3) extras = '<g fill="' + fur[1] + '"><circle cx="' + r1(lx - 5) + '" cy="' + r1(ey + 8) + '" r="1.3"/><circle cx="' + r1(lx - 1) + '" cy="' + r1(ey + 10) + '" r="1.3"/><circle cx="' + r1(rx + 5) + '" cy="' + r1(ey + 8) + '" r="1.3"/><circle cx="' + r1(rx + 1) + '" cy="' + r1(ey + 10) + '" r="1.3"/></g>';
    else if (extra === 4) extras = '<path d="M55 ' + r1(hd.y + 2) + 'q1-7 4-2M60 ' + r1(hd.y + 1) + 'q2-8 5-1" fill="none" stroke="' + fur[1] + '" stroke-width="2.4" stroke-linecap="round"/>';
    var head = '<g transform="rotate(' + tilt + ' 60 88)">' + ear(earL, 'l') + ear(earR, 'r') + face + extras +
      '<g class="cb-eyes">' + eyesSvg(t.expression, lx, rx, ey) + '</g>' + (onHead ? PROPS[prop] : '') + '</g>';
    var body = '<path d="M22 112c0-19 16-29 38-29s38 10 38 29z" fill="' + fur[0] + '"/><path d="M46 112c0-9 6-14 14-14s14 5 14 14z" fill="' + fur[2] + '"/>';
    return '<svg class="face" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<ellipse cx="60" cy="113" rx="34" ry="4" fill="#000" opacity=".12"/>' +
      '<g class="cb-bob">' + body + head + (onHead || !prop ? '' : '<g class="cb-prop">' + PROPS[prop] + '</g>') + '</g></svg>';
  }
  var ICONS = {
    file: '<path d="M4.5 2.5h4.5l3 3v8h-7.5z"/><path d="M9 2.5v3h3"/>',
    copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>',
    back: '<path d="M10 4 6 8l4 4"/>',
    next: '<path d="M6 4l4 4-4 4"/>',
    out: '<path d="M6 3.5H3.5v9h9V10"/><path d="M9 3.5h3.5V7M12.5 3.5 7.5 8.5"/>',
    check: '<path d="M4 8.25 6.75 11 12 5"/>',
    plus: '<path d="M8 3.5v9M3.5 8h9"/>',
    x: '<path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/>'
  };

  function icon(name) {
    return '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + ICONS[name] + '</svg>';
  }

  function parseRoute(hash) {
    var h = asString(hash).replace(/^#/, '');
    var m = /^\/captain\/([^/?#]+)$/.exec(h);
    if (m) {
      var id;
      try {
        id = decodeURIComponent(m[1]);
      } catch (error) {
        id = m[1];
      }
      return { view: 'captain', id: id };
    }
    if (h === '/install') return { view: 'install' };
    if (h === '/share') return { view: 'share' };
    return { view: 'index' };
  }

  function captainHref(id) {
    return '#/captain/' + encodeURIComponent(id);
  }

  function pageviewFor(route) {
    var path = route.view === 'index' ? '/' : route.view === 'captain' ? captainHref(route.id).slice(1) : '/' + route.view;
    return { route: route.view === 'captain' ? '/captain/[id]' : path, path: path };
  }

  function init() {
    var doc = global.document;
    var entries = normalizeEntries(global.CREW_LIBRARY_CATALOG);
    var byId = Object.create(null);
    var orderOf = Object.create(null);
    entries.forEach(function (entry, i) {
      byId[entry.id] = entry;
      orderOf[entry.id] = i;
    });
    var featuredIds = FEATURED_IDS.filter(function (id) { return byId[id]; });
    var authors = getAuthors(entries);
    var authorByKey = Object.create(null);
    authors.forEach(function (a) { authorByKey[a.key] = a; });
    var multiAuthor = authors.length > 1;
    var stats = catalogStats(entries);

    var state = {
      query: '',
      category: ALL_CATEGORIES,
      author: ALL_CATEGORIES,
      selection: loadSelection(),
      route: { view: 'index' },
      indexScroll: 0,
      lastCaptain: ''
    };

    var $ = function (id) { return doc.getElementById(id); };
    var views = { index: $('view-index'), captain: $('view-captain'), install: $('view-install'), share: $('view-share') };
    var searchEl = $('search');
    var categoryEl = $('category');
    var authorEl = $('author');
    var featuredEl = $('featured');
    var featuredBlock = $('featured-block');
    var rowsEl = $('rows');
    var emptyEl = $('empty');
    var countEl = $('result-count');
    var catalogTitle = $('catalog-title');
    var trayEl = $('tray');
    var trayCount = $('tray-count');
    var trayFaces = $('tray-faces');
    var projectEl = $('project');
    var promptEl = $('install-prompt');
    var statusEl = $('status');
    var toastEl = $('toast');
    var toastTimer = 0;
    var statusTimer = 0;

    function loadSelection() {
      var set = new Set();
      try {
        var raw = global.sessionStorage && global.sessionStorage.getItem(STORAGE_KEY);
        var list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) list.forEach(function (id) { if (byId[id]) set.add(id); });
      } catch (error) {
        return set;
      }
      return set;
    }

    function saveSelection() {
      try {
        if (global.sessionStorage) global.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(selectedIds()));
      } catch (error) {
        return;
      }
    }

    function selectedIds() {
      return Array.from(state.selection).sort(function (a, b) { return orderOf[a] - orderOf[b]; });
    }

    function selectedEntries() {
      return selectedIds().map(function (id) { return byId[id]; });
    }

    function setStatus(text) {
      clearTimeout(statusTimer);
      statusEl.textContent = '';
      statusTimer = setTimeout(function () { statusEl.textContent = text; }, 40);
    }

    function toast(title, detail) {
      toastEl.replaceChildren(el('strong', null, title));
      if (detail) toastEl.append(el('span', null, detail));
      toastEl.hidden = false;
      toastEl.removeAttribute('aria-hidden');
      void toastEl.offsetWidth;
      toastEl.classList.add('show');
      setStatus(title + (detail ? '. ' + detail : ''));
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toastEl.classList.remove('show');
        toastEl.setAttribute('aria-hidden', 'true');
        toastTimer = setTimeout(function () { toastEl.hidden = true; }, 220);
      }, 3200);
    }

    function filesLabel(entry) {
      return plural(entry.files.length, 'file');
    }

    function makePick(entry) {
      var label = el('label', 'pick');
      var box = el('input');
      box.type = 'checkbox';
      box.dataset.id = entry.id;
      box.checked = state.selection.has(entry.id);
      box.setAttribute('aria-label', 'Select ' + entry.name);
      label.append(box);
      return label;
    }

    function makeArt(entry, className) {
      var a = el('a', className);
      a.href = captainHref(entry.id);
      a.setAttribute('aria-label', 'Open ' + entry.name);
      a.tabIndex = -1;
      a.dataset.open = entry.id;
      a.dataset.tone = avatarTone(orderOf[entry.id]);
      a.innerHTML = avatarSvg(entry, orderOf[entry.id]);
      return a;
    }

    function makeName(entry, tag) {
      var h = el(tag, 'name');
      var a = el('a', null, entry.name);
      a.href = captainHref(entry.id);
      a.dataset.open = entry.id;
      h.append(a);
      return h;
    }

    function authorName(entry) {
      if (!entry.author) return '';
      var a = authorByKey[entry.author.key];
      return a ? a.name : entry.author.name;
    }

    function authorLine(entry) {
      var name = authorName(entry);
      return name ? 'by ' + name : '';
    }

    function renderCard(entry) {
      var li = el('li', 'card');
      li.dataset.id = entry.id;
      var body = el('div', 'card-body');
      var meta = entry.category + ' · ' + (multiAuthor && entry.author ? authorLine(entry) : filesLabel(entry));
      body.append(makeName(entry, 'h3'), el('p', 'meta', meta), el('p', 'summary', entry.summary || entry.description));
      li.append(makeArt(entry, 'art'), body, makePick(entry));
      return li;
    }

    function renderRow(entry, grouped) {
      var li = el('li', 'row');
      li.dataset.id = entry.id;
      var body = el('div', 'row-body');
      var head = el('div', 'row-head');
      var metaText = multiAuthor && entry.author ? authorLine(entry) : entry.category;
      if (multiAuthor && !grouped) metaText = entry.category + (entry.author ? ' · ' + authorLine(entry) : '');
      if (grouped && !multiAuthor) metaText = '';
      head.append(makeName(entry, grouped ? 'h4' : 'h3'));
      if (metaText) head.append(el('span', 'meta', metaText));
      body.append(head, el('p', 'summary', entry.summary || entry.description));
      li.append(makeArt(entry, 'art sm'), body, makePick(entry));
      return li;
    }

    function syncPicked(root) {
      (root || doc).querySelectorAll('[data-id]').forEach(function (node) {
        var on = state.selection.has(node.dataset.id);
        if (node.tagName === 'INPUT') node.checked = on;
        else node.classList.toggle('is-selected', on);
      });
    }

    function renderCategories() {
      getCategories(entries).forEach(function (category) {
        var count = entries.filter(function (e) { return e.category === category; }).length;
        var option = el('option', null, category + ' (' + count + ')');
        option.value = category;
        categoryEl.append(option);
      });
      authorEl.closest('.pick-category').hidden = !multiAuthor;
      $('finder').classList.toggle('has-author', multiAuthor);
      if (!multiAuthor) return;
      authors.forEach(function (a) {
        var option = el('option', null, a.name + ' (' + a.count + ')');
        option.value = a.key;
        authorEl.append(option);
      });
    }

    function renderIntro() {
      var text = describeCatalog(stats);
      $('lede').textContent = text;
      var meta = doc.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute('content', 'An independent, community-made catalog of ' + text.charAt(0).toLowerCase() + text.slice(1));
    }

    function filterQuery() {
      return { query: state.query, category: state.category, author: state.author };
    }

    function isFiltering() {
      return !!state.query.trim() || state.category !== ALL_CATEGORIES || state.author !== ALL_CATEGORIES;
    }

    function renderGroup(group, showHead) {
      var section = el('section', 'group');
      if (showHead) {
        var head = el('h3', 'group-head');
        head.append(el('span', null, group.category), el('span', 'group-count tnum', String(group.entries.length)));
        section.append(head);
      }
      var ul = el('ul', 'rows');
      ul.setAttribute('role', 'list');
      ul.append.apply(ul, group.entries.map(function (entry) { return renderRow(entry, showHead); }));
      section.append(ul);
      return section;
    }

    function emptyMessage() {
      var parts = ['No Captain matches'];
      if (state.query.trim()) parts.push('\u201c' + state.query.trim() + '\u201d');
      if (state.category !== ALL_CATEGORIES) parts.push('in ' + state.category);
      if (state.author !== ALL_CATEGORIES && authorByKey[state.author]) parts.push('by ' + authorByKey[state.author].name);
      return parts.join(' ') + '.';
    }

    function applyFilters() {
      var filtering = isFiltering();
      var matches = filterEntries(entries, filterQuery());
      featuredBlock.hidden = filtering;
      if (!filtering) {
        featuredEl.replaceChildren.apply(featuredEl, featuredIds.map(function (id) { return renderCard(byId[id]); }));
      }
      var listed = filtering ? matches : matches.filter(function (e) { return featuredIds.indexOf(e.id) === -1; });
      var groups = groupByCategory(listed);
      var showHeads = groups.length > 1 && listed.length >= GROUP_MIN && listed.length >= groups.length * 3;
      rowsEl.classList.toggle('is-grouped', showHeads);
      rowsEl.replaceChildren.apply(rowsEl, groups.map(function (g) { return renderGroup(g, showHeads); }));
      catalogTitle.textContent = filtering ? 'Results' : (featuredIds.length ? 'The rest of the crew' : 'All Captains');
      countEl.textContent = filtering
        ? plural(matches.length, 'Captain') + ' of ' + entries.length + (showHeads ? ' · ' + plural(groups.length, 'category', 'categories') : '')
        : listed.length + ' more · ' + entries.length + ' in all · ' + plural(stats.categories, 'category', 'categories') + (multiAuthor ? ' · ' + plural(stats.authors, 'creator') : '');
      $('empty-text').textContent = emptyMessage();
      emptyEl.hidden = matches.length > 0;
      rowsEl.hidden = matches.length === 0;
      syncPicked(views.index);
    }

    function renderTray() {
      var n = state.selection.size;
      var show = n > 0 && state.route.view !== 'install' && state.route.view !== 'share';
      trayCount.textContent = plural(n, 'Captain') + ' selected';
      var faces = selectedIds().slice(0, 4).map(function (id) {
        var s = el('span', 'tray-face');
        s.dataset.tone = avatarTone(orderOf[id]);
        s.innerHTML = avatarSvg(byId[id], orderOf[id]);
        return s;
      });
      trayFaces.replaceChildren.apply(trayFaces, faces);
      if (show && trayEl.hidden) {
        trayEl.hidden = false;
        void trayEl.offsetWidth;
        trayEl.classList.add('show');
      } else if (!show && !trayEl.hidden) {
        trayEl.classList.remove('show');
        trayEl.hidden = true;
      }
      doc.body.classList.toggle('has-tray', show);
    }

    function setSelected(id, on) {
      if (!byId[id]) return;
      if (on) state.selection.add(id);
      else state.selection.delete(id);
      saveSelection();
      syncPicked();
      renderTray();
      syncDetailAction();
      if (state.route.view === 'install') renderInstall();
    }

    function clearSelection() {
      state.selection.clear();
      saveSelection();
      syncPicked();
      renderTray();
      syncDetailAction();
      if (state.route.view === 'install') renderInstall();
      setStatus('Selection cleared');
    }

    function renderInline(parent, text) {
      parseInline(text).forEach(function (part) {
        if (part.type === 'code') parent.append(el('code', null, part.text));
        else if (part.type === 'strong') parent.append(el('strong', null, part.text));
        else if (part.type === 'link') {
          var a = el('a', null, part.text);
          a.href = part.href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          parent.append(a);
        } else parent.append(doc.createTextNode(part.text));
      });
    }

    function renderMarkdown(text) {
      var wrap = el('div', 'md');
      parseMarkdown(text).forEach(function (block) {
        var node;
        if (block.type === 'h') {
          node = el('h' + Math.min(6, block.level + 3), 'md-h md-h' + block.level);
          renderInline(node, block.text);
        } else if (block.type === 'p' || block.type === 'quote') {
          node = el(block.type === 'p' ? 'p' : 'blockquote');
          renderInline(node, block.text);
        } else if (block.type === 'ul' || block.type === 'ol') {
          node = el(block.type);
          if (block.type === 'ol' && block.start !== 1) node.start = block.start;
          block.items.forEach(function (itemText) {
            var li = el('li');
            renderInline(li, itemText);
            node.append(li);
          });
        } else if (block.type === 'code') {
          node = el('pre', 'md-code');
          node.append(el('code', null, block.text));
        } else if (block.type === 'hr') {
          node = el('hr');
        } else if (block.type === 'props') {
          node = el('dl', 'md-props');
          block.items.forEach(function (prop) {
            node.append(el('dt', null, prop.key), el('dd', null, prop.value));
          });
        }
        if (node) wrap.append(node);
      });
      return wrap;
    }

    function syncDetailAction() {
      var btn = views.captain.querySelector('[data-action="toggle"]');
      if (!btn) return;
      var on = state.selection.has(btn.dataset.target);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.innerHTML = icon(on ? 'check' : 'plus') + '<span>' + (on ? 'Selected' : 'Add to selection') + '</span>';
    }

    function creatorNode(entry) {
      var a = authorByKey[entry.author.key] || entry.author;
      var label = a.name + (a.handle ? ' (@' + a.handle + ')' : '');
      if (!a.url) return label;
      var link = el('a', null, label);
      link.href = a.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return link;
    }

    function renderCaptain(id) {
      var entry = byId[id];
      var root = views.captain;
      root.replaceChildren();
      var wrap = el('div', 'wrap detail');
      var crumbs = el('p', 'crumbs');
      var back = el('a', 'back');
      back.href = '#/';
      back.innerHTML = icon('back') + '<span>All Captains</span>';
      crumbs.append(back);
      wrap.append(crumbs);
      if (!entry) {
        var missing = el('div', 'empty boxed');
        var h = el('h1', 'display sm', 'Captain not found');
        h.tabIndex = -1;
        missing.append(h, el('p', null, 'This link does not match any Captain in the library.'));
        wrap.append(missing);
        root.append(wrap);
        doc.title = 'Not found · Crew Library';
        return;
      }
      doc.title = entry.name + ' · Crew Library';

      var hero = el('header', 'detail-hero');
      var art = el('div', 'detail-art');
      art.dataset.tone = avatarTone(orderOf[entry.id]);
      art.innerHTML = avatarSvg(entry, orderOf[entry.id]);
      var intro = el('div', 'detail-intro');
      var title = el('h1', 'display', entry.name);
      title.tabIndex = -1;
      var actions = el('div', 'actions');
      var toggle = el('button', 'btn primary');
      toggle.type = 'button';
      toggle.dataset.action = 'toggle';
      toggle.dataset.target = entry.id;
      var copyOne = el('button', 'btn');
      copyOne.type = 'button';
      copyOne.dataset.action = 'copy-one';
      copyOne.dataset.target = entry.id;
      copyOne.innerHTML = icon('copy') + '<span>Copy its prompt</span>';
      actions.append(toggle, copyOne);
      intro.append(el('p', 'eyebrow', entry.category + ' / ' + filesLabel(entry)), title, el('p', 'lede left', entry.summary || entry.description), actions);
      if (entry.source) {
        var credit = el('p', 'credit');
        credit.append(doc.createTextNode('Adapted from '));
        if (entry.source.url) {
          var link = el('a', null, entry.source.label);
          link.href = entry.source.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.insertAdjacentHTML('beforeend', icon('out'));
          credit.append(link);
        } else credit.append(doc.createTextNode(entry.source.label));
        intro.append(credit);
      }
      hero.append(art, intro);

      var overview = el('section', 'detail-section');
      overview.setAttribute('aria-labelledby', 'ov-title');
      var ovHead = el('h2', 'heading', 'Overview');
      ovHead.id = 'ov-title';
      var ovGrid = el('div', 'ov-grid');
      var ovText = el('div', 'ov-text');
      ovText.append(el('p', null, entry.description || entry.summary));
      if (entry.tags.length) {
        var tags = el('ul', 'tags');
        tags.setAttribute('role', 'list');
        tags.setAttribute('aria-label', 'Tags');
        entry.tags.forEach(function (t) { tags.append(el('li', null, t)); });
        ovText.append(tags);
      }
      var facts = el('dl', 'facts');
      var total = entry.files.reduce(function (sum, f) { return sum + byteLength(f.content); }, 0);
      var factRows = [['Category', entry.category]];
      if (entry.author) factRows.push(['Creator', creatorNode(entry)]);
      factRows.push(['Files', filesLabel(entry) + ' · ' + formatBytes(total)], ['Runs', 'Manual. Drafts only'], ['Status', 'Unofficial adaptation']);
      factRows.forEach(function (pair) {
        var row = el('div');
        var dd = el('dd');
        if (typeof pair[1] === 'string') dd.textContent = pair[1];
        else dd.append(pair[1]);
        row.append(el('dt', null, pair[0]), dd);
        facts.append(row);
      });
      ovGrid.append(ovText, facts);
      overview.append(ovHead, ovGrid);

      var files = el('section', 'detail-section');
      files.setAttribute('aria-labelledby', 'files-title');
      var fHead = el('div', 'block-head');
      var fTitle = el('h2', 'heading', 'Files');
      fTitle.id = 'files-title';
      fHead.append(fTitle, el('p', 'block-note', "What lands in the Captain's Drive"));
      var list = el('div', 'files');
      entry.files.forEach(function (file, i) {
        var d = el('details', 'file');
        if (i === 0) d.open = true;
        var sum = el('summary');
        var label = el('span', 'file-path');
        label.innerHTML = icon('file');
        label.append(el('code', null, file.path));
        sum.append(label, el('span', 'file-role', fileRole(file.path)), el('span', 'file-size tnum', formatBytes(byteLength(file.content))));
        var bodyWrap = el('div', 'file-body');
        var tools = el('div', 'file-tools');
        var copy = el('button', 'btn sm');
        copy.type = 'button';
        copy.dataset.action = 'copy-file';
        copy.dataset.target = entry.id;
        copy.dataset.path = file.path;
        copy.innerHTML = icon('copy') + '<span>Copy ' + file.path.split('/').pop() + '</span>';
        tools.append(copy);
        bodyWrap.append(tools, renderMarkdown(file.content));
        d.append(sum, bodyWrap);
        list.append(d);
      });
      files.append(fHead, list);

      var source = el('section', 'detail-section source-box');
      source.setAttribute('aria-labelledby', 'src-title');
      var sTitle = el('h2', 'heading', 'Source and credit');
      sTitle.id = 'src-title';
      var sText = el('p');
      var by = entry.author ? authorName(entry) + (entry.author.handle ? ' (@' + entry.author.handle + ')' : '') : 'its creator';
      sText.textContent = 'An independent Capy adaptation of a public bot by ' + by + '. It is not their configuration, and neither they nor Capy reviewed or endorses it. Templates that lose a capability in the move say so in their skill.';
      source.append(sTitle, sText);
      var more = entry.author && multiAuthor && authorByKey[entry.author.key];
      if (more && more.count > 1) {
        var moreBtn = el('button', 'btn');
        moreBtn.type = 'button';
        moreBtn.dataset.action = 'by-author';
        moreBtn.dataset.author = more.key;
        moreBtn.textContent = 'More by ' + more.name + ' (' + more.count + ')';
        source.append(moreBtn);
      }
      if (entry.source && entry.source.url) {
        var sLink = el('a', 'btn', 'Open the original');
        sLink.href = entry.source.url;
        sLink.target = '_blank';
        sLink.rel = 'noopener noreferrer';
        sLink.insertAdjacentHTML('beforeend', icon('out'));
        source.append(sLink);
      }

      var i = orderOf[entry.id];
      var pager = el('nav', 'pager');
      pager.setAttribute('aria-label', 'More Captains');
      [[entries[(i - 1 + entries.length) % entries.length], 'Previous', 'back'], [entries[(i + 1) % entries.length], 'Next', 'next']].forEach(function (p) {
        var a = el('a', 'pager-link ' + p[2]);
        a.href = captainHref(p[0].id);
        var face = el('span', 'pager-face');
        face.dataset.tone = avatarTone(orderOf[p[0].id]);
        face.innerHTML = avatarSvg(p[0], orderOf[p[0].id]);
        var text = el('span', 'pager-text');
        text.append(el('span', 'eyebrow', p[1]), el('span', 'pager-name', p[0].name));
        a.append(face, text);
        pager.append(a);
      });

      wrap.append(hero, overview, files, source, pager);
      root.append(wrap);
      syncDetailAction();
    }

    function renderInstall() {
      var list = selectedEntries();
      $('install-empty').hidden = list.length > 0;
      $('install-body').hidden = list.length === 0;
      $('install-title').textContent = list.length ? 'Your crew of ' + list.length : 'Your crew';
      var picked = $('picked');
      picked.replaceChildren.apply(picked, list.map(function (entry) {
        var li = el('li', 'chip');
        var face = el('span', 'chip-face');
        face.dataset.tone = avatarTone(orderOf[entry.id]);
        face.innerHTML = avatarSvg(entry, orderOf[entry.id]);
        var name = el('a', null, entry.name);
        name.href = captainHref(entry.id);
        var rm = el('button', 'chip-x');
        rm.type = 'button';
        rm.dataset.action = 'remove';
        rm.dataset.target = entry.id;
        rm.setAttribute('aria-label', 'Remove ' + entry.name);
        rm.innerHTML = icon('x');
        li.append(face, name, rm);
        return li;
      }));
      var text = buildPrompt(list, { project: projectEl.value });
      promptEl.value = text;
      $('prompt-size').textContent = text ? formatBytes(byteLength(text)) + ' · ' + text.split('\n').length + ' lines' : '';
    }

    function renderShare() {
      var text = buildContributionPrompt({ captain: $('share-captain').value, categories: getCategories(entries) });
      $('share-prompt').value = text;
      $('share-size').textContent = formatBytes(byteLength(text)) + ' · ' + text.split('\n').length + ' lines';
      var who = $('share-captain').value.trim();
      $('share-mock-name').textContent = who || 'ask me';
      if (!$('share-avatar').firstChild) $('share-avatar').innerHTML = avatarSvg({ id: 'you', category: '' }, 3);
    }

    function whereToPaste() {
      var projectName = projectEl.value.trim();
      return projectName ? 'Paste it into a new thread inside "' + projectName + '"' : 'Paste it into a thread with no project';
    }

    function legacyCopyText(text) {
      var area = el('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      doc.body.append(area);
      area.select();
      var ok = false;
      try {
        ok = doc.execCommand('copy') === true;
      } catch (error) {
        ok = false;
      }
      area.remove();
      return ok;
    }

    function copyText(text, done) {
      if (!text) {
        done(false);
        return;
      }
      if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
        global.navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(legacyCopyText(text)); });
        return;
      }
      done(legacyCopyText(text));
    }

    function copyPrompt(list) {
      if (!list.length) {
        setStatus('Select at least one Captain first');
        return;
      }
      copyText(buildPrompt(list, { project: projectEl.value }), function (ok) {
        if (ok) toast('Install prompt copied', plural(list.length, 'Captain') + '. ' + whereToPaste() + '. Nothing is installed yet');
        else if (state.route.view === 'install') {
          promptEl.focus();
          promptEl.select();
          toast('Copy was blocked', 'The prompt is selected. Press Ctrl or Cmd C');
        } else toast('Copy was blocked', 'Open Review prompt and copy it from there');
      });
    }

    function show(view) {
      Object.keys(views).forEach(function (key) {
        var on = key === view;
        views[key].hidden = !on;
        if (on) {
          views[key].classList.remove('enter');
          void views[key].offsetWidth;
          views[key].classList.add('enter');
        }
      });
    }

    function route() {
      var prev = state.route;
      var next = parseRoute(global.location.hash);
      if (prev.view === 'index' && next.view !== 'index') state.indexScroll = global.scrollY || 0;
      state.route = next;
      global.va('pageview', pageviewFor(next));
      show(next.view);
      if (next.view === 'captain') {
        state.lastCaptain = next.id;
        renderCaptain(next.id);
        global.scrollTo(0, 0);
        focusQuiet(views.captain.querySelector('h1'));
      } else if (next.view === 'share') {
        doc.title = 'Share a Captain · Crew Library';
        renderShare();
        global.scrollTo(0, 0);
        focusQuiet($('share-title'));
      } else if (next.view === 'install') {
        doc.title = 'Install prompt · Crew Library';
        renderInstall();
        global.scrollTo(0, 0);
        focusQuiet($('install-title'));
      } else {
        doc.title = 'Crew Library · Captain templates';
        syncPicked(views.index);
        if (prev.view !== 'index') {
          global.scrollTo(0, state.indexScroll);
          var target = state.lastCaptain && views.index.querySelector('.name a[data-open="' + cssEscape(state.lastCaptain) + '"]');
          if (target) focusQuiet(target);
        }
      }
      renderTray();
    }

    function cssEscape(value) {
      return global.CSS && global.CSS.escape ? global.CSS.escape(value) : String(value).replace(/["\\]/g, '\\$&');
    }

    function focusQuiet(node) {
      if (!node) return;
      try {
        node.focus({ preventScroll: true });
      } catch (error) {
        node.focus();
      }
    }

    function setQuery(value) {
      state.query = value;
      applyFilters();
    }

    function announceResults() {
      var n = filterEntries(entries, filterQuery()).length;
      setStatus(n ? plural(n, 'Captain') + ' shown' : 'No Captains match');
    }

    doc.addEventListener('change', function (event) {
      var t = event.target;
      if (t && t.matches && t.matches('input[type="checkbox"][data-id]')) {
        setSelected(t.dataset.id, t.checked);
        setStatus((t.checked ? 'Selected ' : 'Removed ') + byId[t.dataset.id].name + '. ' + plural(state.selection.size, 'Captain') + ' selected');
      }
    });

    doc.addEventListener('click', function (event) {
      var btn = event.target.closest && event.target.closest('[data-action]');
      if (!btn) return;
      var id = btn.dataset.target;
      var action = btn.dataset.action;
      if (action === 'toggle') {
        var on = !state.selection.has(id);
        setSelected(id, on);
        setStatus((on ? 'Selected ' : 'Removed ') + byId[id].name + '. ' + plural(state.selection.size, 'Captain') + ' selected');
      } else if (action === 'copy-one') {
        copyPrompt([byId[id]]);
      } else if (action === 'copy-file') {
        var file = byId[id].files.filter(function (f) { return f.path === btn.dataset.path; })[0];
        copyText(file && file.content, function (ok) {
          if (ok) toast('Copied ' + file.path.split('/').pop(), formatBytes(byteLength(file.content)) + ' from ' + byId[id].name);
          else toast('Copy was blocked', 'Select the text in the file instead');
        });
      } else if (action === 'by-author') {
        state.query = '';
        searchEl.value = '';
        state.category = ALL_CATEGORIES;
        categoryEl.value = ALL_CATEGORIES;
        state.author = btn.dataset.author;
        authorEl.value = state.author;
        state.indexScroll = 0;
        state.lastCaptain = '';
        applyFilters();
        global.location.hash = '#/';
        global.scrollTo(0, 0);
        announceResults();
      } else if (action === 'remove') {
        var name = byId[id].name;
        setSelected(id, false);
        setStatus('Removed ' + name);
        var nextX = $('picked').querySelector('.chip-x');
        focusQuiet(nextX || $('install-title'));
      }
    });

    searchEl.addEventListener('input', function () {
      setQuery(searchEl.value);
      clearTimeout(searchEl._t);
      searchEl._t = setTimeout(announceResults, 350);
    });
    searchEl.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && searchEl.value) {
        event.preventDefault();
        searchEl.value = '';
        setQuery('');
        announceResults();
      }
    });
    categoryEl.addEventListener('change', function () {
      state.category = categoryEl.value;
      applyFilters();
      announceResults();
    });
    authorEl.addEventListener('change', function () {
      state.author = authorEl.value;
      applyFilters();
      announceResults();
    });
    $('clear-filters').addEventListener('click', function () {
      searchEl.value = '';
      categoryEl.value = ALL_CATEGORIES;
      authorEl.value = ALL_CATEGORIES;
      state.query = '';
      state.category = ALL_CATEGORIES;
      state.author = ALL_CATEGORIES;
      applyFilters();
      searchEl.focus();
      setStatus('Filters cleared');
    });
    $('tray-clear').addEventListener('click', clearSelection);
    $('tray-copy').addEventListener('click', function () { copyPrompt(selectedEntries()); });
    $('copy-prompt').addEventListener('click', function () { copyPrompt(selectedEntries()); });
    projectEl.addEventListener('input', renderInstall);
    $('share-captain').addEventListener('input', renderShare);
    function copyShare() {
      var text = $('share-prompt').value;
      copyText(text, function (ok) {
        if (ok) toast('Share prompt copied', 'Paste it into a Capy thread that can read your Captain');
        else {
          $('share-details').open = true;
          $('share-prompt').focus();
          $('share-prompt').select();
          toast('Copy was blocked', 'The prompt is selected. Press Ctrl or Cmd C');
        }
      });
    }
    $('copy-share').addEventListener('click', copyShare);
    $('copy-share-foot').addEventListener('click', copyShare);

    doc.addEventListener('keydown', function (event) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      var t = event.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      event.preventDefault();
      if (state.route.view !== 'index') global.location.hash = '#/';
      searchEl.focus();
      searchEl.select();
    });

    global.addEventListener('hashchange', route);
    global.addEventListener('pageshow', function () {
      state.selection = loadSelection();
      syncPicked();
      renderTray();
    });

    renderIntro();
    renderCategories();
    applyFilters();
    route();
    doc.body.classList.add('ready');
  }

  var api = {
    ALL_CATEGORIES: ALL_CATEGORIES,
    filterEntries: filterEntries,
    getCategories: getCategories,
    getAuthors: getAuthors,
    catalogStats: catalogStats,
    describeCatalog: describeCatalog,
    groupByCategory: groupByCategory,
    normalizeAuthor: normalizeAuthor,
    avatarTraits: avatarTraits,
    buildPrompt: buildPrompt,
    buildContributionPrompt: buildContributionPrompt,
    isHttpsUrl: isHttpsUrl,
    normalizeEntries: normalizeEntries,
    normalizeTemplatePath: normalizeTemplatePath,
    buildFileTree: buildFileTree,
    visibleTreeKeys: visibleTreeKeys,
    fileKind: fileKind,
    formatBytes: formatBytes,
    byteLength: byteLength,
    parseMarkdown: parseMarkdown,
    parseInline: parseInline,
    parseRoute: parseRoute,
    pageviewFor: pageviewFor,
    avatarSvg: avatarSvg
  };

  global.CrewLibrary = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
