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
    return {
      id: id,
      name: name,
      category: asString(entry.category).trim() || 'Uncategorized',
      description: asString(entry.description).trim(),
      summary: asString(entry.summary).trim(),
      source: normalizeSource(entry.source),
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
    for (var i = 0; i < entry.files.length; i += 1) parts.push(entry.files[i].path);
    return parts.join(' ').toLowerCase();
  }

  function filterEntries(entries, options) {
    var list = normalizeEntries(entries);
    var opts = options || {};
    var tokens = searchTokens(opts.query);
    var category = asString(opts.category).trim();
    return list.filter(function (entry) {
      if (category && category !== ALL_CATEGORIES && entry.category !== category) return false;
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
  var FEATURED_IDS = ['dr-eggbot-v2', 'samwise', 'engineering-lead', 'koala'];
  var STORAGE_KEY = 'crew-library:selection';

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

  var BODIES = [
    '<circle cx="60" cy="64" r="34"/>',
    '<rect x="27" y="31" width="66" height="66" rx="20"/>',
    '<path d="M60 22c17 19 35 33 35 52a35 35 0 0 1-70 0c0-19 18-33 35-52z"/>',
    '<rect x="36" y="24" width="48" height="78" rx="24"/>',
    '<path d="M60 26 93 45v38L60 102 27 83V45z" stroke="#000" stroke-width="8" stroke-linejoin="round"/>',
    '<rect x="24" y="38" width="72" height="54" rx="27" transform="rotate(-10 60 65)"/>'
  ];
  var EYES = [
    '<circle cx="50" cy="64" r="5.5" fill="#fff"/><circle cx="71" cy="64" r="5.5" fill="#fff"/>',
    '<rect x="46" y="55" width="8" height="18" rx="4" fill="#fff"/><rect x="66" y="55" width="8" height="18" rx="4" fill="#fff"/>',
    '<circle cx="60" cy="63" r="12" fill="#fff"/><circle cx="63" cy="63" r="5" fill="#000"/>',
    '<rect x="40" y="57" width="40" height="13" rx="6.5" fill="#fff"/><rect x="62" y="60" width="12" height="7" rx="3.5" fill="#000"/>'
  ];
  var MARKS = {
    'Agent design': '<path d="M60 10v14M53 17h14" stroke="#000" stroke-width="4" stroke-linecap="round"/>',
    Engineering: '<path d="M60 27V14" stroke="#000" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="11" r="5"/>',
    Personal: '<path d="M60 26c-5-9-17-6-13 3 2 4 13 9 13 9s11-5 13-9c4-9-8-12-13-3z"/>',
    Product: '<path d="m60 8 4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z"/>',
    'Business ops': '<rect x="40" y="19" width="40" height="9" rx="2"/><rect x="48" y="10" width="24" height="12" rx="3"/>'
  };

  function avatarSvg(entry, index) {
    var i = typeof index === 'number' && index >= 0 ? index : hashString(entry.id);
    var body = BODIES[i % BODIES.length];
    var eyes = EYES[Math.floor(i / BODIES.length) % EYES.length];
    var tilt = (hashString(entry.id) % 13) - 6;
    var mark = MARKS[entry.category] || '';
    return '<svg class="face" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<ellipse cx="60" cy="108" rx="26" ry="4" fill="#000" opacity=".14"/>' +
      '<g transform="rotate(' + tilt + ' 60 64)" fill="#000">' + (mark && '<g class="mark">' + mark + '</g>') + body + eyes + '</g></svg>';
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
    return { view: 'index' };
  }

  function captainHref(id) {
    return '#/captain/' + encodeURIComponent(id);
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

    var state = {
      query: '',
      category: ALL_CATEGORIES,
      selection: loadSelection(),
      route: { view: 'index' },
      indexScroll: 0,
      lastCaptain: ''
    };

    var $ = function (id) { return doc.getElementById(id); };
    var views = { index: $('view-index'), captain: $('view-captain'), install: $('view-install') };
    var searchEl = $('search');
    var categoryEl = $('category');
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

    function plural(n, word) {
      return n + ' ' + word + (n === 1 ? '' : 's');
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
      a.dataset.tone = String(orderOf[entry.id] % 4);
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

    function renderCard(entry) {
      var li = el('li', 'card');
      li.dataset.id = entry.id;
      var body = el('div', 'card-body');
      body.append(makeName(entry, 'h3'), el('p', 'meta', entry.category + ' · ' + filesLabel(entry)), el('p', 'summary', entry.summary || entry.description));
      li.append(makeArt(entry, 'art'), body, makePick(entry));
      return li;
    }

    function renderRow(entry) {
      var li = el('li', 'row');
      li.dataset.id = entry.id;
      var body = el('div', 'row-body');
      var head = el('div', 'row-head');
      head.append(makeName(entry, 'h3'), el('span', 'meta', entry.category));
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
    }

    function applyFilters() {
      var filtering = !!state.query.trim() || state.category !== ALL_CATEGORIES;
      var matches = filterEntries(entries, { query: state.query, category: state.category });
      featuredBlock.hidden = filtering;
      if (!filtering) {
        featuredEl.replaceChildren.apply(featuredEl, featuredIds.map(function (id) { return renderCard(byId[id]); }));
      }
      var listed = filtering ? matches : matches.filter(function (e) { return featuredIds.indexOf(e.id) === -1; });
      rowsEl.replaceChildren.apply(rowsEl, listed.map(renderRow));
      catalogTitle.textContent = filtering ? 'Results' : 'The rest of the crew';
      countEl.textContent = filtering
        ? plural(matches.length, 'Captain') + ' of ' + entries.length
        : listed.length + ' more · ' + entries.length + ' in all';
      emptyEl.hidden = matches.length > 0;
      rowsEl.hidden = matches.length === 0;
      syncPicked(views.index);
    }

    function renderTray() {
      var n = state.selection.size;
      var show = n > 0 && state.route.view !== 'install';
      trayCount.textContent = plural(n, 'Captain') + ' selected';
      var faces = selectedIds().slice(0, 4).map(function (id) {
        var s = el('span', 'tray-face');
        s.dataset.tone = String(orderOf[id] % 4);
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
      art.dataset.tone = String(orderOf[entry.id] % 4);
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
      [['Category', entry.category], ['Files', filesLabel(entry) + ' · ' + formatBytes(total)], ['Runs', 'Manual. Drafts only'], ['Status', 'Unofficial adaptation']].forEach(function (pair) {
        var row = el('div');
        row.append(el('dt', null, pair[0]), el('dd', null, pair[1]));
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
      sText.textContent = 'An independent Capy adaptation of a public bot by Lauren Tan (@poteto). It is not her configuration, and neither she nor Capy reviewed or endorses it. Templates that lose a capability in the move say so in their skill.';
      source.append(sTitle, sText);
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
        face.dataset.tone = String(orderOf[p[0].id] % 4);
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
        face.dataset.tone = String(orderOf[entry.id] % 4);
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
      show(next.view);
      if (next.view === 'captain') {
        state.lastCaptain = next.id;
        renderCaptain(next.id);
        global.scrollTo(0, 0);
        focusQuiet(views.captain.querySelector('h1'));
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
      var n = filterEntries(entries, { query: state.query, category: state.category }).length;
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
    $('clear-filters').addEventListener('click', function () {
      searchEl.value = '';
      categoryEl.value = ALL_CATEGORIES;
      state.query = '';
      state.category = ALL_CATEGORIES;
      applyFilters();
      searchEl.focus();
      setStatus('Search cleared');
    });
    $('tray-clear').addEventListener('click', clearSelection);
    $('tray-copy').addEventListener('click', function () { copyPrompt(selectedEntries()); });
    $('copy-prompt').addEventListener('click', function () { copyPrompt(selectedEntries()); });
    projectEl.addEventListener('input', renderInstall);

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

    renderCategories();
    applyFilters();
    route();
    doc.body.classList.add('ready');
  }

  var api = {
    ALL_CATEGORIES: ALL_CATEGORIES,
    filterEntries: filterEntries,
    getCategories: getCategories,
    buildPrompt: buildPrompt,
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
