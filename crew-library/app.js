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

  function initialsFor(name) {
    var words = asString(name).split(/\s+/).filter(Boolean).slice(0, 2);
    var initials = '';
    for (var i = 0; i < words.length; i += 1) initials += words[i].charAt(0).toUpperCase();
    return initials || 'CL';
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

  var ICONS = {
    check: '<path d="M4 8.25 6.75 11 12 5"/>',
    chevron: '<path d="M6 4l4 4-4 4"/>',
    chevronDown: '<path d="M4.5 6.5 8 10l3.5-3.5"/>',
    folder: '<path d="M2 4.5a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/>',
    file: '<path d="M4.5 2.5h4.5l3 3v8h-7.5z"/><path d="M9 2.5v3h3"/>',
    link: '<path d="M7 9a2.5 2.5 0 0 0 3.5 0l2-2A2.5 2.5 0 0 0 9 3.5l-.5.5"/><path d="M9 7a2.5 2.5 0 0 0-3.5 0l-2 2A2.5 2.5 0 0 0 7 12.5l.5-.5"/>'
  };

  function init() {
    var doc = global.document;
    if (!doc) return;
    var byId = function (id) {
      return doc.getElementById(id);
    };

    var catalogEl = byId('catalog');
    if (!catalogEl) return;

    var appEl = doc.querySelector('.app');
    var searchEl = byId('search');
    var categoryEl = byId('category');
    var categoryNavEl = byId('category-nav');
    var allNavEl = doc.querySelector('.sidebar [data-category="all"]');
    var emptyEl = byId('empty');
    var resultCountEl = byId('result-count');
    var clearFiltersEl = byId('clear-filters');
    var bulkBarEl = byId('bulk-bar');
    var selectionCountEl = byId('selection-count');
    var selectVisibleEl = byId('select-visible');
    var copySelectedEl = byId('copy-selected');
    var clearSelectionEl = byId('clear-selection');
    var openInstallEl = byId('open-install');
    var installDialog = byId('install-dialog');
    var installPromptEl = byId('install-prompt');
    var copyPromptEl = byId('copy-prompt');
    var closeInstallEl = byId('close-install');
    var projectEl = byId('project');
    var treeEl = byId('file-tree');
    var previewEl = byId('preview');
    var filePathEl = byId('file-path');
    var fileSizeEl = byId('file-size');
    var modeEl = byId('preview-mode');
    var copyFileEl = byId('copy-file');
    var backEl = byId('back-to-list');
    var statusEl = byId('status');
    var toastEl = byId('toast');
    var tabs = Array.prototype.slice.call(doc.querySelectorAll('.page-head [role="tab"]'));

    var entries = normalizeEntries(global.CREW_LIBRARY_CATALOG);
    var entryById = Object.create(null);
    entries.forEach(function (entry) {
      entryById[entry.id] = entry;
    });
    var categories = getCategories(entries);

    var state = {
      visible: entries.slice(),
      order: [],
      selection: new Set(),
      anchor: null,
      activeId: entries.length ? entries[0].id : null,
      category: ALL_CATEGORIES,
      collapsed: new Set(),
      fileKey: '',
      treeFocus: '',
      collapsedDirs: new Set(),
      mode: 'preview'
    };
    var tree = null;
    var statusTimer = null;
    var toastTimer = null;
    var copyTimer = null;
    var typeBuffer = '';
    var typeTimer = null;
    var narrowQuery = global.matchMedia ? global.matchMedia('(max-width: 899px)') : null;

    function svg(paths, className) {
      var node = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      node.setAttribute('viewBox', '0 0 16 16');
      node.setAttribute('width', '16');
      node.setAttribute('height', '16');
      node.setAttribute('fill', 'none');
      node.setAttribute('stroke', 'currentColor');
      node.setAttribute('stroke-width', '1.5');
      node.setAttribute('stroke-linecap', 'round');
      node.setAttribute('stroke-linejoin', 'round');
      node.setAttribute('aria-hidden', 'true');
      if (className) node.setAttribute('class', className);
      node.innerHTML = paths;
      return node;
    }

    function fileIcon(path) {
      var kind = fileKind(path);
      var badge = el('span', 'ficon ficon-' + kind);
      badge.setAttribute('aria-hidden', 'true');
      if (kind === 'md') {
        badge.append(svg('<path d="M1.75 11.5v-7l2.75 3.25 2.75-3.25v7"/><path d="M11.75 4.5v7M9.5 9.25l2.25 2.25 2.25-2.25"/>'));
      } else if (kind === 'js' || kind === 'ts') {
        badge.textContent = kind.toUpperCase();
      } else if (kind === 'sh') {
        badge.textContent = '$_';
      } else if (kind === 'json') {
        badge.textContent = '{}';
      } else {
        badge.append(svg(ICONS.file));
      }
      return badge;
    }

    function isNarrow() {
      return !!(narrowQuery && narrowQuery.matches);
    }

    function setStatus(message) {
      if (statusEl) {
        statusEl.textContent = '';
        if (statusTimer) global.clearTimeout(statusTimer);
        statusTimer = global.setTimeout(function () {
          statusEl.textContent = message;
        }, 30);
      }
    }

    function toast(title, body) {
      setStatus(body ? title + '. ' + body : title);
      if (!toastEl) return;
      toastEl.replaceChildren();
      var icon = svg(ICONS.check);
      var text = el('div', 'toast-body');
      text.append(el('strong', null, title));
      if (body) text.append(el('span', null, body));
      toastEl.append(icon, text);
      toastEl.hidden = false;
      toastEl.classList.remove('leaving');
      if (toastTimer) global.clearTimeout(toastTimer);
      toastTimer = global.setTimeout(function () {
        toastEl.hidden = true;
      }, 3200);
    }

    function selectedEntries() {
      return entries.filter(function (entry) {
        return state.selection.has(entry.id);
      });
    }

    function plural(n, word) {
      return n + ' ' + word + (n === 1 ? '' : 's');
    }

    function updateHash() {
      if (!global.history || typeof global.history.replaceState !== 'function') return;
      var hash = state.activeId ? '#' + state.activeId + (state.fileKey ? '/' + state.fileKey : '') : '';
      try {
        global.history.replaceState(null, '', hash || global.location.pathname + global.location.search);
      } catch (error) {
        /* file:// and sandboxed frames can refuse replaceState */
      }
    }

    function readHash() {
      var raw = '';
      try {
        raw = decodeURIComponent(asString(global.location && global.location.hash).replace(/^#/, ''));
      } catch (error) {
        return;
      }
      if (!raw) return;
      var slash = raw.indexOf('/');
      var id = slash === -1 ? raw : raw.slice(0, slash);
      var path = slash === -1 ? '' : normalizeTemplatePath(raw.slice(slash + 1));
      if (!entryById[id]) return;
      state.activeId = id;
      state.fileKey = path && entryById[id].files.some(function (f) { return f.path === path; }) ? path : '';
    }

    /* ---------- categories ---------- */

    function countFor(category) {
      if (category === ALL_CATEGORIES) return entries.length;
      return entries.filter(function (entry) {
        return entry.category === category;
      }).length;
    }

    function renderCategories() {
      if (categoryNavEl) {
        var fragment = doc.createDocumentFragment();
        categories.forEach(function (category) {
          var button = el('button', 'nav-item');
          button.type = 'button';
          button.setAttribute('data-category', category);
          button.append(el('span', 'cat-dot', ''), el('span', 'label', category), el('span', 'count tnum', String(countFor(category))));
          button.firstChild.setAttribute('aria-hidden', 'true');
          fragment.append(button);
        });
        categoryNavEl.replaceChildren(fragment);
      }
      var allCount = doc.querySelector('[data-count="all"]');
      if (allCount) allCount.textContent = String(entries.length);
      if (categoryEl) {
        categoryEl.replaceChildren();
        var allOption = el('option', null, 'All categories');
        allOption.value = ALL_CATEGORIES;
        categoryEl.append(allOption);
        categories.forEach(function (category) {
          var option = el('option', null, category);
          option.value = category;
          categoryEl.append(option);
        });
      }
      syncCategoryControls();
    }

    function syncCategoryControls() {
      doc.querySelectorAll('.sidebar [data-category]').forEach(function (button) {
        button.setAttribute('aria-pressed', button.getAttribute('data-category') === state.category ? 'true' : 'false');
      });
      if (categoryEl) categoryEl.value = state.category;
    }

    function setCategory(category) {
      state.category = categories.indexOf(category) === -1 ? ALL_CATEGORIES : category;
      syncCategoryControls();
      applyFilters();
    }

    /* ---------- list ---------- */

    function describeCount(visible, total) {
      if (!total) return 'No templates';
      if (visible === total) return plural(total, 'Captain');
      return visible + ' of ' + total;
    }

    function rowFor(id) {
      return catalogEl.querySelector('[role="option"][data-id="' + id + '"]');
    }

    function buildRow(entry) {
      var row = el('div', 'row');
      row.setAttribute('role', 'option');
      row.id = 'captain-' + entry.id;
      row.setAttribute('data-id', entry.id);
      row.setAttribute('aria-label', entry.name + ', ' + entry.category + ', ' + plural(entry.files.length, 'file'));

      var check = el('span', 'check');
      check.setAttribute('data-role', 'check');
      check.setAttribute('aria-hidden', 'true');
      check.title = 'Select';
      check.append(svg(ICONS.check));

      var avatar = el('span', 'avatar', initialsFor(entry.name));
      avatar.setAttribute('aria-hidden', 'true');

      var main = el('span', 'row-main');
      main.append(el('span', 'row-title', entry.name));
      main.append(el('span', 'row-sub', entry.summary || entry.description || 'No description provided'));

      var meta = el('span', 'row-meta tnum', String(entry.files.length));
      meta.setAttribute('aria-hidden', 'true');

      row.append(check, avatar, main, meta);
      return row;
    }

    function renderList() {
      var fragment = doc.createDocumentFragment();
      var groups = Object.create(null);
      state.visible.forEach(function (entry) {
        (groups[entry.category] = groups[entry.category] || []).push(entry);
      });
      state.order = [];
      categories.forEach(function (category, index) {
        var list = groups[category];
        if (!list) return;
        var group = el('div', 'group');
        group.setAttribute('role', 'group');
        var bandId = 'band-' + index;
        group.setAttribute('aria-labelledby', bandId);
        var collapsed = state.collapsed.has(category);
        var band = el('button', 'band');
        band.type = 'button';
        band.id = bandId;
        band.tabIndex = -1;
        band.setAttribute('data-band', category);
        band.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        band.append(svg(ICONS.chevronDown, 'band-chevron'), el('span', 'band-label', category), el('span', 'band-count tnum', String(list.length)));
        group.append(band);
        if (!collapsed) {
          list.forEach(function (entry) {
            group.append(buildRow(entry));
            state.order.push(entry.id);
          });
        }
        fragment.append(group);
      });
      catalogEl.replaceChildren(fragment);
      if (emptyEl) emptyEl.hidden = state.visible.length !== 0;
      if (resultCountEl) resultCountEl.textContent = describeCount(state.visible.length, entries.length);
      syncRows();
    }

    function syncRows() {
      var focusable = state.order.indexOf(state.activeId) !== -1 ? state.activeId : state.order[0];
      catalogEl.querySelectorAll('[role="option"]').forEach(function (row) {
        var id = row.getAttribute('data-id');
        var selected = state.selection.has(id);
        row.setAttribute('aria-selected', selected ? 'true' : 'false');
        row.classList.toggle('active', id === state.activeId);
        if (id === state.activeId) row.setAttribute('aria-current', 'true');
        else row.removeAttribute('aria-current');
        row.tabIndex = id === focusable ? 0 : -1;
      });
      updateSelectionSummary();
    }

    function updateSelectionSummary() {
      var count = state.selection.size;
      if (selectionCountEl) selectionCountEl.textContent = count ? count + ' selected' : 'No Captains selected';
      if (bulkBarEl) {
        var wasHidden = bulkBarEl.hidden;
        bulkBarEl.hidden = count === 0;
        if (wasHidden && count) bulkBarEl.classList.add('entering');
      }
      doc.body.classList.toggle('has-selection', count > 0);
      if (clearSelectionEl) clearSelectionEl.disabled = count === 0;
      if (openInstallEl) openInstallEl.disabled = count === 0;
      if (copySelectedEl) copySelectedEl.disabled = count === 0;
      if (selectVisibleEl) {
        var allShown = state.order.length > 0 && state.order.every(function (id) { return state.selection.has(id); });
        selectVisibleEl.disabled = allShown;
      }
      var entry = entryById[state.activeId];
      var toggle = previewEl && previewEl.querySelector('[data-action="toggle-select"]');
      if (toggle && entry) {
        var on = state.selection.has(entry.id);
        toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
        toggle.lastChild.textContent = on ? 'Selected' : 'Select';
      }
    }

    function applyFilters() {
      state.visible = filterEntries(entries, {
        query: searchEl ? searchEl.value : '',
        category: state.category
      });
      renderList();
    }

    function focusRow(id) {
      var row = rowFor(id);
      if (!row) return;
      row.focus({ preventScroll: true });
      if (typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'nearest' });
    }

    function activate(id, options) {
      var opts = options || {};
      if (!entryById[id]) return;
      if (state.activeId !== id) {
        state.activeId = id;
        state.fileKey = opts.fileKey || '';
        state.collapsedDirs = new Set();
        renderInspector();
      } else if (opts.fileKey != null && opts.fileKey !== state.fileKey) {
        state.fileKey = opts.fileKey;
        renderInspector();
      }
      syncRows();
      updateHash();
      if (opts.focus) focusRow(id);
      if (opts.open && isNarrow()) showDetail();
    }

    function toggleSelect(id) {
      if (state.selection.has(id)) state.selection.delete(id);
      else state.selection.add(id);
      state.anchor = id;
      syncRows();
    }

    function selectRange(fromId, toId) {
      var a = state.order.indexOf(fromId);
      var b = state.order.indexOf(toId);
      if (a === -1) a = b;
      if (b === -1) return;
      var lo = Math.min(a, b);
      var hi = Math.max(a, b);
      for (var i = lo; i <= hi; i += 1) state.selection.add(state.order[i]);
      syncRows();
    }

    function selectShown() {
      state.order.forEach(function (id) {
        state.selection.add(id);
      });
      syncRows();
      setStatus(state.selection.size + ' selected');
    }

    function toggleAllShown() {
      var all = state.order.length && state.order.every(function (id) { return state.selection.has(id); });
      if (all) {
        state.order.forEach(function (id) {
          state.selection.delete(id);
        });
        syncRows();
        setStatus('Selection cleared');
      } else {
        selectShown();
      }
    }

    function clearSelection() {
      if (!state.selection.size) return;
      state.selection.clear();
      state.anchor = null;
      syncRows();
      setStatus('Selection cleared');
    }

    function typeahead(key, labels, current) {
      typeBuffer += key.toLowerCase();
      if (typeTimer) global.clearTimeout(typeTimer);
      typeTimer = global.setTimeout(function () {
        typeBuffer = '';
      }, 500);
      var single = typeBuffer.length === 1 || typeBuffer.split('').every(function (c) { return c === typeBuffer.charAt(0); });
      var query = single ? typeBuffer.charAt(0) : typeBuffer;
      var start = single ? current + 1 : Math.max(current, 0);
      for (var n = 0; n < labels.length; n += 1) {
        var index = (start + n) % labels.length;
        if (labels[index].toLowerCase().indexOf(query) === 0) return index;
      }
      return -1;
    }

    function isTypeKey(event) {
      return event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey;
    }

    catalogEl.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      var band = target.closest('.band');
      if (band) {
        var category = band.getAttribute('data-band');
        if (state.collapsed.has(category)) state.collapsed.delete(category);
        else state.collapsed.add(category);
        renderList();
        var again = catalogEl.querySelector('[data-band="' + category.replace(/"/g, '\\"') + '"]');
        if (again) again.focus();
        return;
      }
      var row = target.closest('[role="option"]');
      if (!row) return;
      var id = row.getAttribute('data-id');
      if (event.shiftKey && state.anchor) {
        selectRange(state.anchor, id);
        activate(id, { focus: true });
        return;
      }
      if (target.closest('[data-role="check"]') || event.metaKey || event.ctrlKey) {
        toggleSelect(id);
        row.focus({ preventScroll: true });
        return;
      }
      state.anchor = id;
      activate(id, { focus: true, open: true });
    });

    catalogEl.addEventListener('keydown', function (event) {
      var row = event.target && event.target.closest ? event.target.closest('[role="option"]') : null;
      var band = event.target && event.target.closest ? event.target.closest('.band') : null;
      if (band) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (state.order.length) activate(state.activeId && state.order.indexOf(state.activeId) !== -1 ? state.activeId : state.order[0], { focus: true });
        }
        return;
      }
      if (!row) return;
      var id = row.getAttribute('data-id');
      var index = state.order.indexOf(id);
      var next = null;
      if (event.key === 'ArrowDown') next = Math.min(index + 1, state.order.length - 1);
      else if (event.key === 'ArrowUp') next = Math.max(index - 1, 0);
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = state.order.length - 1;
      if (next != null) {
        event.preventDefault();
        var nextId = state.order[next];
        if (event.shiftKey) {
          if (!state.anchor) state.anchor = id;
          selectRange(state.anchor, nextId);
        } else {
          state.anchor = nextId;
        }
        activate(nextId, { focus: true });
        return;
      }
      if (event.key === ' ') {
        event.preventDefault();
        toggleSelect(id);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && (event.key === 'a' || event.key === 'A')) {
        event.preventDefault();
        toggleAllShown();
        return;
      }
      if (event.key === 'Escape' && state.selection.size) {
        event.preventDefault();
        clearSelection();
        return;
      }
      if (event.key === 'Enter' || event.key === 'ArrowRight') {
        event.preventDefault();
        activate(id, { open: true });
        focusTree();
        return;
      }
      if (isTypeKey(event)) {
        var labels = state.order.map(function (key) { return entryById[key].name; });
        var hit = typeahead(event.key, labels, index);
        if (hit !== -1) {
          event.preventDefault();
          state.anchor = state.order[hit];
          activate(state.order[hit], { focus: true });
        }
      }
    });

    /* ---------- inspector ---------- */

    function showDetail() {
      if (appEl) appEl.setAttribute('data-view', 'detail');
    }

    function showList() {
      if (appEl) appEl.setAttribute('data-view', 'list');
      if (state.activeId) focusRow(state.activeId);
    }

    function treeKeys() {
      if (!tree) return [''];
      return [''].concat(state.collapsedDirs.has('') ? [] : visibleTreeKeys(tree, { has: function (key) { return !state.collapsedDirs.has(key); } }));
    }

    function renderTree() {
      var entry = entryById[state.activeId];
      treeEl.replaceChildren();
      if (!entry) return;
      tree = buildFileTree(entry.files);
      var keys = treeKeys();
      if (keys.indexOf(state.treeFocus) === -1) state.treeFocus = state.fileKey && keys.indexOf(state.fileKey) !== -1 ? state.fileKey : '';
      var fragment = doc.createDocumentFragment();
      keys.forEach(function (key) {
        var item = el('li', 'tnode');
        item.setAttribute('role', 'treeitem');
        item.setAttribute('data-key', key);
        item.tabIndex = key === state.treeFocus ? 0 : -1;
        var level;
        var siblings;
        var label = el('span', 'tlabel');
        if (key === '') {
          level = 1;
          siblings = [''];
          item.classList.add('troot');
          item.setAttribute('aria-expanded', state.collapsedDirs.has('') ? 'false' : 'true');
          var avatar = el('span', 'avatar sm', initialsFor(entry.name));
          avatar.setAttribute('aria-hidden', 'true');
          label.textContent = entry.name;
          item.append(avatar, label, el('span', 'tmeta tnum', String(entry.files.length)));
        } else {
          var node = tree.nodes[key];
          level = node.depth + 1;
          siblings = node.parent ? tree.nodes[node.parent].children : tree.roots;
          var guides = el('span', 'guides');
          guides.setAttribute('aria-hidden', 'true');
          for (var g = 0; g < node.depth; g += 1) guides.append(el('span', 'tguide'));
          item.append(guides);
          label.textContent = node.name;
          if (node.type === 'dir') {
            item.classList.add('tdir');
            item.setAttribute('aria-expanded', state.collapsedDirs.has(key) ? 'false' : 'true');
            var folder = el('span', 'ficon ficon-dir');
            folder.setAttribute('aria-hidden', 'true');
            folder.append(svg(ICONS.folder));
            item.append(folder, label);
          } else {
            item.append(fileIcon(node.path), label);
            if (/^skills\/[^/]+\/SKILL\.md$/i.test(node.path)) item.append(el('span', 'tmeta', 'Skill'));
          }
        }
        item.setAttribute('aria-level', String(level));
        item.setAttribute('aria-posinset', String(siblings.indexOf(key) + 1));
        item.setAttribute('aria-setsize', String(siblings.length));
        if (key === state.fileKey) item.setAttribute('aria-selected', 'true');
        else if (key === '' || tree.nodes[key].type === 'file') item.setAttribute('aria-selected', 'false');
        fragment.append(item);
      });
      treeEl.append(fragment);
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
          node = el('h' + Math.min(6, block.level + 1));
          node.className = 'md-h md-h' + block.level;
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

    function renderOverview(entry) {
      var wrap = el('div', 'overview');
      var head = el('div', 'ov-head');
      var avatar = el('span', 'avatar lg', initialsFor(entry.name));
      avatar.setAttribute('aria-hidden', 'true');
      var titles = el('div', 'ov-titles');
      titles.append(el('h2', 'ov-title', entry.name));
      var meta = el('p', 'ov-meta');
      meta.append(el('span', null, entry.category), el('span', 'dot-sep', '·'), el('span', 'tnum', plural(entry.files.length, 'file')));
      titles.append(meta);
      head.append(avatar, titles);
      wrap.append(head);

      var actions = el('div', 'ov-actions');
      var toggle = el('button', 'btn ghost');
      toggle.type = 'button';
      toggle.setAttribute('data-action', 'toggle-select');
      toggle.setAttribute('aria-pressed', state.selection.has(entry.id) ? 'true' : 'false');
      var box = el('span', 'check');
      box.setAttribute('aria-hidden', 'true');
      box.append(svg(ICONS.check));
      toggle.append(box, el('span', null, state.selection.has(entry.id) ? 'Selected' : 'Select'));
      var copy = el('button', 'btn solid');
      copy.type = 'button';
      copy.setAttribute('data-action', 'copy-one');
      copy.append(svg('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>'), el('span', null, 'Copy install prompt'));
      actions.append(toggle, copy);
      wrap.append(actions);

      var props = el('dl', 'ov-props');
      function prop(label, value) {
        var dd = el('dd');
        if (typeof value === 'string') dd.textContent = value;
        else dd.append(value);
        props.append(el('dt', null, label), dd);
      }
      if (entry.summary) prop('Job', entry.summary);
      prop('Category', entry.category);
      if (entry.source) {
        if (entry.source.url) {
          var link = el('a', null, entry.source.label);
          link.href = entry.source.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          prop('Credit', link);
        } else prop('Credit', entry.source.label);
      }
      if (entry.tags.length) {
        var chips = el('span', 'chips');
        entry.tags.forEach(function (tag) {
          chips.append(el('span', 'chip', tag));
        });
        prop('Tags', chips);
      }
      wrap.append(props);
      if (entry.description) wrap.append(el('p', 'ov-desc', entry.description));
      wrap.append(el('p', 'ov-note', 'Independent adaptation of a public description. Not the original configuration, and not endorsed by its author or by Capy'));
      return wrap;
    }

    function currentFile() {
      var entry = entryById[state.activeId];
      if (!entry || !state.fileKey) return null;
      for (var i = 0; i < entry.files.length; i += 1) {
        if (entry.files[i].path === state.fileKey) return entry.files[i];
      }
      return null;
    }

    function renderPreview() {
      var entry = entryById[state.activeId];
      previewEl.replaceChildren();
      filePathEl.replaceChildren();
      if (!entry) {
        previewEl.append(el('p', 'empty', 'Choose a Captain to see its files'));
        fileSizeEl.textContent = '';
        return;
      }
      var file = currentFile();
      if (!file) {
        filePathEl.append(el('span', 'path-dir', entry.name), el('span', 'path-sep', '/'), el('span', 'path-base', 'Overview'));
        fileSizeEl.textContent = plural(entry.files.length, 'file');
        if (modeEl) modeEl.hidden = true;
        if (copyFileEl) copyFileEl.setAttribute('aria-label', 'Copy install prompt for ' + entry.name);
        previewEl.append(renderOverview(entry));
        previewEl.setAttribute('aria-label', entry.name + ' overview');
        return;
      }
      var cut = file.path.lastIndexOf('/');
      filePathEl.append(fileIcon(file.path));
      if (cut !== -1) filePathEl.append(el('span', 'path-dir', file.path.slice(0, cut + 1)));
      filePathEl.append(el('span', 'path-base', file.path.slice(cut + 1)));
      fileSizeEl.textContent = formatBytes(byteLength(file.content));
      if (modeEl) {
        modeEl.hidden = fileKind(file.path) !== 'md';
        modeEl.querySelectorAll('button').forEach(function (button) {
          button.setAttribute('aria-pressed', button.getAttribute('data-mode') === state.mode ? 'true' : 'false');
        });
      }
      if (copyFileEl) copyFileEl.setAttribute('aria-label', 'Copy ' + file.path);
      previewEl.setAttribute('aria-label', file.path + ' preview');
      if (state.mode === 'source' || fileKind(file.path) !== 'md') {
        var pre = el('pre', 'source');
        pre.append(el('code', null, file.content));
        previewEl.append(pre);
      } else {
        previewEl.append(renderMarkdown(file.content));
      }
      previewEl.scrollTop = 0;
    }

    function renderInspector() {
      renderTree();
      renderPreview();
    }

    function openTreeKey(key) {
      if (key === '' || (tree && tree.nodes[key] && tree.nodes[key].type === 'file')) {
        state.fileKey = key;
        state.treeFocus = key;
        renderInspector();
        updateHash();
        return true;
      }
      return false;
    }

    function focusTree(key) {
      var target = key != null ? key : state.treeFocus;
      var item = treeEl.querySelector('[data-key="' + target.replace(/"/g, '\\"') + '"]') || treeEl.querySelector('[role="treeitem"]');
      if (!item) return;
      treeEl.querySelectorAll('[role="treeitem"]').forEach(function (node) {
        node.tabIndex = node === item ? 0 : -1;
      });
      state.treeFocus = item.getAttribute('data-key');
      item.focus({ preventScroll: true });
      if (typeof item.scrollIntoView === 'function') item.scrollIntoView({ block: 'nearest' });
    }

    function toggleDir(key, open) {
      var isOpen = !state.collapsedDirs.has(key);
      var want = open == null ? !isOpen : open;
      if (want === isOpen) return false;
      if (want) state.collapsedDirs.delete(key);
      else state.collapsedDirs.add(key);
      state.treeFocus = key;
      renderTree();
      focusTree(key);
      return true;
    }

    treeEl.addEventListener('click', function (event) {
      var item = event.target && event.target.closest ? event.target.closest('[role="treeitem"]') : null;
      if (!item) return;
      var key = item.getAttribute('data-key');
      if (key !== '' && tree.nodes[key] && tree.nodes[key].type === 'dir') {
        toggleDir(key);
        return;
      }
      openTreeKey(key);
      focusTree(key);
    });

    treeEl.addEventListener('keydown', function (event) {
      var item = event.target && event.target.closest ? event.target.closest('[role="treeitem"]') : null;
      if (!item) return;
      var key = item.getAttribute('data-key');
      var keys = treeKeys();
      var index = keys.indexOf(key);
      var node = key === '' ? null : tree.nodes[key];
      var isDir = key === '' || (node && node.type === 'dir');
      var next = null;
      if (event.key === 'ArrowDown') next = Math.min(index + 1, keys.length - 1);
      else if (event.key === 'ArrowUp') next = Math.max(index - 1, 0);
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = keys.length - 1;
      if (next != null) {
        event.preventDefault();
        var nk = keys[next];
        if (nk === '' || tree.nodes[nk].type === 'file') openTreeKey(nk);
        focusTree(nk);
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (isDir && state.collapsedDirs.has(key)) toggleDir(key, true);
        else if (isDir && keys[index + 1] != null && index + 1 < keys.length) {
          var child = keys[index + 1];
          if (tree.nodes[child].type === 'file') openTreeKey(child);
          focusTree(child);
        }
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (isDir && key !== '' && !state.collapsedDirs.has(key)) toggleDir(key, false);
        else if (key === '') {
          if (isNarrow()) showList();
          else focusRow(state.activeId);
        } else {
          var parent = node.parent || '';
          if (parent === '') openTreeKey('');
          focusTree(parent);
        }
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (key !== '' && isDir) toggleDir(key);
        else {
          openTreeKey(key);
          focusTree(key);
          if (event.key === 'Enter' && previewEl) previewEl.focus();
        }
        return;
      }
      if (event.key === 'Escape' && isNarrow()) {
        event.preventDefault();
        showList();
        return;
      }
      if (isTypeKey(event)) {
        var labels = keys.map(function (k) { return k === '' ? entryById[state.activeId].name : tree.nodes[k].name; });
        var hit = typeahead(event.key, labels, index);
        if (hit !== -1) {
          event.preventDefault();
          var hk = keys[hit];
          if (hk === '' || tree.nodes[hk].type === 'file') openTreeKey(hk);
          focusTree(hk);
        }
      }
    });

    if (modeEl) {
      modeEl.addEventListener('click', function (event) {
        var button = event.target && event.target.closest ? event.target.closest('button[data-mode]') : null;
        if (!button) return;
        state.mode = button.getAttribute('data-mode');
        renderPreview();
      });
    }

    previewEl.addEventListener('click', function (event) {
      var action = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
      if (!action) return;
      var entry = entryById[state.activeId];
      if (!entry) return;
      if (action.getAttribute('data-action') === 'toggle-select') {
        toggleSelect(entry.id);
      } else if (action.getAttribute('data-action') === 'copy-one') {
        copyText(buildPrompt([entry], { project: projectEl ? projectEl.value : '' }), function (ok) {
          if (ok) toast('Install prompt copied', 'For ' + entry.name + '. Paste it into a Capy thread; nothing is installed yet');
          else toast('Could not copy', 'Your browser blocked the clipboard. Use Install prompt to select it by hand');
        });
      }
    });

    previewEl.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' || (event.key === 'ArrowLeft' && event.target === previewEl)) {
        event.preventDefault();
        focusTree();
      }
    });

    if (copyFileEl) {
      copyFileEl.addEventListener('click', function () {
        var entry = entryById[state.activeId];
        if (!entry) return;
        var file = currentFile();
        var text = file ? file.content : buildPrompt([entry], { project: projectEl ? projectEl.value : '' });
        copyText(text, function (ok) {
          if (!ok) {
            toast('Could not copy', 'Your browser blocked the clipboard. Switch to Source and select the text');
            return;
          }
          toast(file ? 'Copied ' + file.path.split('/').pop() : 'Install prompt copied', file ? formatBytes(byteLength(file.content)) + ' from ' + entry.name : 'For ' + entry.name + '. Nothing is installed yet');
        });
      });
    }

    if (backEl) backEl.addEventListener('click', showList);

    /* ---------- clipboard and dialog ---------- */

    function legacyCopyText(text) {
      var area = doc.createElement('textarea');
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
        global.navigator.clipboard.writeText(text).then(
          function () {
            done(true);
          },
          function () {
            done(legacyCopyText(text));
          }
        );
        return;
      }
      done(legacyCopyText(text));
    }

    function dialogOpen(dialog) {
      return !!dialog && (dialog.open || dialog.hasAttribute('open'));
    }

    function showDialog(dialog, opener) {
      if (!dialog) return;
      dialog.__crewReturnFocus = opener || doc.activeElement;
      if (typeof dialog.showModal === 'function') {
        if (!dialogOpen(dialog)) {
          try {
            dialog.showModal();
          } catch (error) {
            dialog.setAttribute('open', '');
          }
        }
      } else {
        dialog.setAttribute('open', '');
      }
    }

    function closeDialog(dialog) {
      if (!dialog) return;
      if (typeof dialog.close === 'function' && dialogOpen(dialog)) {
        dialog.close();
        return;
      }
      dialog.removeAttribute('open');
      restoreFocus(dialog);
    }

    function restoreFocus(dialog) {
      if (!dialog) return;
      var target = dialog.__crewReturnFocus;
      dialog.__crewReturnFocus = null;
      if (target && typeof target.focus === 'function' && doc.contains(target) && !target.disabled) target.focus();
      else if (state.activeId) focusRow(state.activeId);
    }

    function wireDialog(dialog) {
      if (!dialog) return;
      dialog.addEventListener('close', function () {
        restoreFocus(dialog);
      });
    }

    function syncInstallPrompt() {
      if (!installPromptEl) return;
      installPromptEl.value = buildPrompt(selectedEntries(), {
        project: projectEl ? projectEl.value : ''
      });
    }

    function whereToPaste() {
      var projectName = projectEl ? projectEl.value.trim() : '';
      return projectName
        ? 'Paste it into a new thread inside "' + projectName + '"'
        : 'Paste it into a thread with no project';
    }

    function openInstall() {
      if (!state.selection.size) {
        setStatus('Select at least one Captain before building an install prompt');
        return;
      }
      syncInstallPrompt();
      showDialog(installDialog, openInstallEl);
      if (installPromptEl && typeof installPromptEl.focus === 'function') {
        installPromptEl.focus();
        try {
          installPromptEl.setSelectionRange(0, 0);
          installPromptEl.scrollTop = 0;
        } catch (error) {
          /* older engines cannot programmatically select a textarea range */
        }
      }
      setStatus('Install prompt ready for ' + plural(state.selection.size, 'Captain') + '. ' + whereToPaste() + '. Clipboard text only; nothing is provisioned yet');
    }

    function copyPrompt() {
      if (!installPromptEl) return;
      var text = installPromptEl.value;
      if (!text) {
        setStatus('There is no install prompt to copy yet');
        return;
      }
      copyText(text, function (copied) {
        if (copied) {
          toast('Install prompt copied', whereToPaste() + '. Nothing is installed yet');
          var label = copyPromptEl && copyPromptEl.querySelector('.label');
          if (label) {
            if (copyTimer) global.clearTimeout(copyTimer);
            label.textContent = 'Copied';
            copyTimer = global.setTimeout(function () {
              label.textContent = 'Copy prompt';
            }, 2000);
          }
          return;
        }
        installPromptEl.focus();
        installPromptEl.select();
        setStatus('Copy did not work in this browser. The prompt is selected; press Control or Command C to copy it');
      });
    }

    function copySelected() {
      var list = selectedEntries();
      if (!list.length) return;
      copyText(buildPrompt(list, { project: projectEl ? projectEl.value : '' }), function (ok) {
        if (ok) toast('Install prompt copied', plural(list.length, 'Captain') + '. ' + whereToPaste() + '; nothing is installed yet');
        else openInstall();
      });
    }

    /* ---------- tabs, search, global keys ---------- */

    function selectTab(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var panel = byId(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      if (focus) tab.focus();
    }

    tabs.forEach(function (tab, index) {
      tab.addEventListener('click', function () {
        selectTab(tab, false);
      });
      tab.addEventListener('keydown', function (event) {
        var next = null;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        if (next != null) {
          event.preventDefault();
          selectTab(tabs[next], true);
        }
      });
    });

    if (searchEl) {
      searchEl.addEventListener('input', applyFilters);
      searchEl.addEventListener('keydown', function (event) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          if (state.order.length) activate(state.order.indexOf(state.activeId) !== -1 ? state.activeId : state.order[0], { focus: true });
        } else if (event.key === 'Escape') {
          if (searchEl.value) {
            event.preventDefault();
            searchEl.value = '';
            applyFilters();
          } else if (state.activeId) {
            focusRow(state.activeId);
          }
        } else if (event.key === 'Enter') {
          event.preventDefault();
          if (state.order.length) activate(state.order[0], { focus: true, open: true });
        }
      });
    }

    doc.addEventListener('keydown', function (event) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      var t = event.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (dialogOpen(installDialog) || !searchEl) return;
      event.preventDefault();
      selectTab(tabs[0], false);
      if (isNarrow()) showList();
      searchEl.focus();
      searchEl.select();
    });

    if (categoryEl) {
      categoryEl.addEventListener('change', function () {
        setCategory(categoryEl.value);
      });
    }
    doc.querySelectorAll('.sidebar').forEach(function (sidebar) {
      sidebar.addEventListener('click', function (event) {
        var button = event.target && event.target.closest ? event.target.closest('[data-category]') : null;
        if (button) setCategory(button.getAttribute('data-category'));
      });
    });
    if (clearFiltersEl) {
      clearFiltersEl.addEventListener('click', function () {
        if (searchEl) searchEl.value = '';
        setCategory(ALL_CATEGORIES);
        if (searchEl) searchEl.focus();
        setStatus('Filters cleared');
      });
    }
    if (selectVisibleEl) selectVisibleEl.addEventListener('click', selectShown);
    if (copySelectedEl) copySelectedEl.addEventListener('click', copySelected);
    if (clearSelectionEl) {
      clearSelectionEl.addEventListener('click', function () {
        clearSelection();
        if (state.activeId) focusRow(state.activeId);
      });
    }
    if (bulkBarEl) {
      bulkBarEl.addEventListener('animationend', function () {
        bulkBarEl.classList.remove('entering');
      });
    }
    if (openInstallEl) openInstallEl.addEventListener('click', openInstall);
    if (copyPromptEl) copyPromptEl.addEventListener('click', copyPrompt);
    if (projectEl) {
      projectEl.addEventListener('input', function () {
        if (dialogOpen(installDialog)) syncInstallPrompt();
      });
    }
    if (closeInstallEl) {
      closeInstallEl.addEventListener('click', function () {
        closeDialog(installDialog);
      });
    }
    wireDialog(installDialog);

    if (narrowQuery && typeof narrowQuery.addEventListener === 'function') {
      narrowQuery.addEventListener('change', function () {
        if (!isNarrow() && appEl) appEl.setAttribute('data-view', 'list');
      });
    }

    readHash();
    renderCategories();
    applyFilters();
    renderInspector();
    var initialRow = rowFor(state.activeId);
    if (initialRow && typeof initialRow.scrollIntoView === 'function') initialRow.scrollIntoView({ block: 'nearest' });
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
    parseInline: parseInline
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
