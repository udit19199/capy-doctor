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

  function groupFiles(files) {
    var groups = [
      { label: 'AGENTS.md', files: [] },
      { label: 'CREW.md', files: [] },
      { label: 'Skills', files: [] },
      { label: 'Other files', files: [] }
    ];
    files.forEach(function (file) {
      var path = file.path.replace(/^\.\//, '');
      var base = path.split('/').pop().toLowerCase();
      if (base === 'agents.md') groups[0].files.push(file);
      else if (base === 'crew.md') groups[1].files.push(file);
      else if (path.toLowerCase().indexOf('skills/') === 0) groups[2].files.push(file);
      else groups[3].files.push(file);
    });
    return groups.filter(function (group) {
      return group.files.length > 0;
    });
  }

  function init() {
    var doc = global.document;
    if (!doc) return;
    var byId = function (id) {
      return doc.getElementById(id);
    };

    var catalogEl = byId('catalog');
    if (!catalogEl) return;

    var searchEl = byId('search');
    var categoryEl = byId('category');
    var emptyEl = byId('empty');
    var resultCountEl = byId('result-count');
    var clearFiltersEl = byId('clear-filters');
    var selectionCountEl = byId('selection-count');
    var clearSelectionEl = byId('clear-selection');
    var openInstallEl = byId('open-install');
    var installDialog = byId('install-dialog');
    var installPromptEl = byId('install-prompt');
    var copyPromptEl = byId('copy-prompt');
    var closeInstallEl = byId('close-install');
    var projectEl = byId('project');
    var detailDialog = byId('detail-dialog');
    var detailContentEl = byId('detail-content');
    var closeDetailEl = byId('close-detail');
    var statusEl = byId('status');

    var entries = normalizeEntries(global.CREW_LIBRARY_CATALOG);
    var entryById = Object.create(null);
    entries.forEach(function (entry) {
      entryById[entry.id] = entry;
    });

    var state = {
      visible: entries.slice(),
      selection: new Set()
    };

    var statusTimer = null;
    var copyTimer = null;
    var copyPromptLabel = copyPromptEl ? copyPromptEl.textContent || 'Copy prompt' : 'Copy prompt';

    function setStatus(message) {
      if (!statusEl) return;
      statusEl.textContent = '';
      if (statusTimer) global.clearTimeout(statusTimer);
      statusTimer = global.setTimeout(function () {
        statusEl.textContent = message;
      }, 30);
    }

    function selectedEntries() {
      return entries.filter(function (entry) {
        return state.selection.has(entry.id);
      });
    }

    function describeCount(visible, total) {
      if (!total) return 'No templates available';
      return 'Showing ' + visible + ' of ' + total + ' template' + (total === 1 ? '' : 's');
    }

    function updateSelectionSummary() {
      var count = state.selection.size;
      if (selectionCountEl) {
        selectionCountEl.textContent = count === 0
          ? 'No templates selected'
          : count + ' template' + (count === 1 ? '' : 's') + ' selected';
      }
      if (clearSelectionEl) clearSelectionEl.disabled = count === 0;
      if (openInstallEl) {
        openInstallEl.disabled = count === 0;
        openInstallEl.setAttribute('aria-disabled', count === 0 ? 'true' : 'false');
      }
    }

    function buildCard(entry) {
      var selected = state.selection.has(entry.id);
      var card = el('article', 'catalog-item');
      card.setAttribute('data-crew-id', entry.id);
      if (selected) card.classList.add('selected');

      var checkbox = doc.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'catalog-checkbox';
      checkbox.checked = selected;
      checkbox.setAttribute('data-crew-id', entry.id);
      checkbox.setAttribute('aria-label', 'Select ' + entry.name);

      var icon = el('div', 'catalog-icon', initialsFor(entry.name));
      icon.setAttribute('aria-hidden', 'true');

      var copy = el('div', 'catalog-copy');
      var identity = el('div', 'catalog-identity');
      identity.append(el('h3', 'catalog-name', entry.name));

      var description = el('p', 'catalog-description', entry.summary || entry.description || 'No description provided.');

      var tags = el('ul', 'catalog-tags');
      tags.setAttribute('aria-label', 'Tags');
      tags.append(el('li', 'tag tag-category', entry.category));
      entry.tags.forEach(function (tag) {
        tags.append(el('li', 'tag', tag));
      });

      var trigger = el('button', 'detail-trigger', 'View details');
      trigger.type = 'button';
      trigger.setAttribute('data-crew-id', entry.id);
      trigger.setAttribute('aria-label', 'View details for ' + entry.name);

      copy.append(identity, description, tags, trigger);
      card.append(checkbox, icon, copy);
      return card;
    }

    function renderCatalog() {
      var fragment = doc.createDocumentFragment();
      state.visible.forEach(function (entry) {
        fragment.append(buildCard(entry));
      });
      catalogEl.replaceChildren(fragment);
      if (emptyEl) {
        emptyEl.hidden = state.visible.length !== 0;
        emptyEl.classList.toggle('visible', state.visible.length === 0);
      }
      if (resultCountEl) resultCountEl.textContent = describeCount(state.visible.length, entries.length);
      updateSelectionSummary();
    }

    function applyFilters() {
      state.visible = filterEntries(entries, {
        query: searchEl ? searchEl.value : '',
        category: categoryEl ? categoryEl.value : ALL_CATEGORIES
      });
      renderCatalog();
    }

    function renderCategories() {
      if (!categoryEl) return;
      var current = categoryEl.value || ALL_CATEGORIES;
      categoryEl.replaceChildren();
      var allOption = el('option', null, 'All categories');
      allOption.value = ALL_CATEGORIES;
      categoryEl.append(allOption);
      getCategories(entries).forEach(function (category) {
        var option = el('option', null, category);
        option.value = category;
        categoryEl.append(option);
      });
      categoryEl.value = getCategories(entries).indexOf(current) === -1 ? ALL_CATEGORIES : current;
    }

    function buildFileTabs(files) {
      var groups = groupFiles(files);
      var wrap = el('div', 'file-browser');
      var tablist = el('div', 'file-tabs');
      tablist.setAttribute('role', 'tablist');
      tablist.setAttribute('aria-label', 'Template files');
      var tabs = [];
      var panels = [];

      function activate(index, focusTab) {
        tabs.forEach(function (tab, tabIndex) {
          var active = tabIndex === index;
          tab.setAttribute('aria-selected', active ? 'true' : 'false');
          tab.tabIndex = active ? 0 : -1;
          if (active && focusTab) tab.focus();
        });
        panels.forEach(function (panel, panelIndex) {
          panel.hidden = panelIndex !== index;
        });
      }

      groups.forEach(function (group, index) {
        var tab = el('button', 'file-tab', group.label);
        tab.type = 'button';
        tab.id = 'detail-tab-' + index;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', 'detail-panel-' + index);
        tab.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
        tab.tabIndex = index === 0 ? 0 : -1;
        tab.addEventListener('click', function () {
          activate(index, false);
        });
        tab.addEventListener('keydown', function (event) {
          var next = null;
          if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
          else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
          else if (event.key === 'Home') next = 0;
          else if (event.key === 'End') next = tabs.length - 1;
          if (next != null) {
            event.preventDefault();
            activate(next, true);
          }
        });
        tabs.push(tab);
        tablist.append(tab);

        var panel = el('div', 'file-panel');
        panel.id = 'detail-panel-' + index;
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        panel.hidden = index !== 0;

        var list = el('div', 'file-list');
        var pre = el('pre', 'file-content');
        var code = doc.createElement('code');
        pre.append(code);
        var itemButtons = [];

        function showFile(file, activeButton) {
          code.textContent = file.content || '';
          itemButtons.forEach(function (button) {
            var current = button === activeButton;
            button.setAttribute('aria-current', current ? 'true' : 'false');
            button.classList.toggle('active', current);
          });
        }

        group.files.forEach(function (file) {
          var item = el('button', 'file-item', file.path);
          item.type = 'button';
          item.addEventListener('click', function () {
            showFile(file, item);
          });
          itemButtons.push(item);
          list.append(item);
        });

        if (group.files.length) showFile(group.files[0], itemButtons[0]);
        panel.append(list, pre);
        panels.push(panel);
        wrap.append(panel);
      });

      wrap.prepend(tablist);
      return wrap;
    }

    function buildDetail(entry) {
      var fragment = doc.createDocumentFragment();
      var head = el('div', 'detail-head');
      head.append(el('h2', 'detail-title', entry.name));
      head.append(el('span', 'tag tag-category', entry.category));
      fragment.append(head);

      var about = el('section', 'detail-about');
      about.append(el('h3', 'detail-section-title', 'About'));
      about.append(el('p', 'detail-description', entry.description || 'No description provided.'));
      if (entry.summary && entry.summary !== entry.description) {
        about.append(el('p', 'detail-summary', entry.summary));
      }
      if (entry.source) {
        var credit = el('p', 'detail-credit');
        credit.append(doc.createTextNode('Credit: '));
        if (entry.source.url) {
          var link = el('a', 'credit-link', entry.source.label);
          link.href = entry.source.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          credit.append(link);
        } else {
          credit.append(doc.createTextNode(entry.source.label));
        }
        about.append(credit);
      }
      if (entry.tags.length) {
        var tagList = el('ul', 'catalog-tags');
        tagList.setAttribute('aria-label', 'Tags');
        entry.tags.forEach(function (tag) {
          tagList.append(el('li', 'tag', tag));
        });
        about.append(tagList);
      }
      fragment.append(about);

      var filesSection = el('section', 'detail-files');
      filesSection.append(el('h3', 'detail-section-title', 'Files'));
      if (!entry.files.length) {
        filesSection.append(el('p', 'detail-note', 'No files are included with this template yet.'));
      } else {
        filesSection.append(buildFileTabs(entry.files));
      }
      fragment.append(filesSection);
      return fragment;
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
      if (target && typeof target.focus === 'function' && doc.contains(target)) target.focus();
    }

    function wireDialog(dialog) {
      if (!dialog) return;
      dialog.addEventListener('close', function () {
        restoreFocus(dialog);
      });
    }

    function openDetailFor(entry, opener) {
      if (!entry || !detailContentEl || !detailDialog) return;
      detailContentEl.replaceChildren(buildDetail(entry));
      if (!detailDialog.hasAttribute('aria-labelledby') && !detailDialog.hasAttribute('aria-label')) {
        detailDialog.setAttribute('aria-label', entry.name + ' details');
      }
      showDialog(detailDialog, opener);
    }

    function syncInstallPrompt() {
      if (!installPromptEl) return;
      installPromptEl.value = buildPrompt(selectedEntries(), {
        project: projectEl ? projectEl.value : ''
      });
    }

    function openInstall() {
      if (!state.selection.size) {
        setStatus('Select at least one template before building an install prompt.');
        return;
      }
      syncInstallPrompt();
      showDialog(installDialog, openInstallEl);
      if (installPromptEl && typeof installPromptEl.focus === 'function') {
        installPromptEl.focus();
        if (typeof installPromptEl.setSelectionRange === 'function') {
          try {
            installPromptEl.setSelectionRange(0, 0);
            installPromptEl.scrollTop = 0;
          } catch (error) {
            /* older engines cannot programmatically select a textarea range */
          }
        }
      }
      var projectName = projectEl ? projectEl.value.trim() : '';
      var where = projectName
        ? 'a new thread inside "' + projectName + '"'
        : 'a new thread that has no project (choose "No project" if your composer offers it)';
      setStatus('Install prompt ready for ' + state.selection.size + ' template' + (state.selection.size === 1 ? '' : 's') + '. Paste it into ' + where + '. Clipboard text only; nothing is provisioned yet.');
    }

    function legacyCopy(textarea) {
      if (!textarea) return false;
      textarea.focus();
      if (typeof textarea.select === 'function') textarea.select();
      try {
        return doc.execCommand('copy') === true;
      } catch (error) {
        return false;
      }
    }

    function copyPrompt() {
      if (!installPromptEl) return;
      var text = installPromptEl.value;
      if (!text) {
        setStatus('There is no install prompt to copy yet.');
        return;
      }
      var finish = function (copied) {
        if (copied) {
          var projectName = projectEl ? projectEl.value.trim() : '';
          setStatus('Install prompt copied (clipboard text only, nothing is installed yet). Paste it into ' + (projectName
            ? 'a new thread inside "' + projectName + '".'
            : 'a new thread that has no project, choosing "No project" only if your composer offers it.'));
          if (copyPromptEl) {
            if (copyTimer) global.clearTimeout(copyTimer);
            copyPromptEl.textContent = 'Copied';
            copyTimer = global.setTimeout(function () {
              copyPromptEl.textContent = copyPromptLabel;
            }, 2000);
          }
          return;
        }
        installPromptEl.focus();
        if (typeof installPromptEl.select === 'function') installPromptEl.select();
        else if (typeof installPromptEl.setSelectionRange === 'function') {
          try {
            installPromptEl.setSelectionRange(0, text.length);
          } catch (error) {
            /* ignore */
          }
        }
        setStatus('Clipboard unavailable. The prompt is selected: press Ctrl+C or Cmd+C to copy it.');
      };

      if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
        global.navigator.clipboard.writeText(text).then(
          function () {
            finish(true);
          },
          function () {
            finish(legacyCopy(installPromptEl));
          }
        );
        return;
      }
      finish(legacyCopy(installPromptEl));
    }

    function clearFilters() {
      if (searchEl) searchEl.value = '';
      if (categoryEl) categoryEl.value = ALL_CATEGORIES;
      applyFilters();
      if (searchEl) searchEl.focus();
      setStatus('Filters cleared.');
    }

    function clearSelection() {
      state.selection.clear();
      catalogEl.querySelectorAll('input[type="checkbox"][data-crew-id]').forEach(function (input) {
        input.checked = false;
      });
      catalogEl.querySelectorAll('.catalog-item.selected').forEach(function (card) {
        card.classList.remove('selected');
      });
      updateSelectionSummary();
      setStatus('Selection cleared.');
    }

    catalogEl.addEventListener('change', function (event) {
      var target = event.target;
      if (!target || target.type !== 'checkbox') return;
      var id = target.getAttribute('data-crew-id');
      if (!id || !entryById[id]) return;
      if (target.checked) state.selection.add(id);
      else state.selection.delete(id);
      var card = target.closest ? target.closest('.catalog-item') : null;
      if (card) card.classList.toggle('selected', target.checked);
      updateSelectionSummary();
    });

    catalogEl.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      var trigger = target.closest('.detail-trigger');
      if (!trigger) return;
      var entry = entryById[trigger.getAttribute('data-crew-id')];
      if (entry) openDetailFor(entry, trigger);
    });

    if (searchEl) searchEl.addEventListener('input', applyFilters);
    if (categoryEl) categoryEl.addEventListener('change', applyFilters);
    if (clearFiltersEl) clearFiltersEl.addEventListener('click', clearFilters);
    if (clearSelectionEl) {
      clearSelectionEl.addEventListener('click', function () {
        clearSelection();
        clearSelectionEl.blur();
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
    if (closeDetailEl) {
      closeDetailEl.addEventListener('click', function () {
        closeDialog(detailDialog);
      });
    }

    wireDialog(installDialog);
    wireDialog(detailDialog);

    if (installPromptEl && !installPromptEl.hasAttribute('aria-label') && !installPromptEl.hasAttribute('aria-labelledby')) {
      installPromptEl.setAttribute('aria-label', 'Install prompt');
    }

    renderCategories();
    applyFilters();
    updateSelectionSummary();
  }

  var api = {
    ALL_CATEGORIES: ALL_CATEGORIES,
    filterEntries: filterEntries,
    getCategories: getCategories,
    buildPrompt: buildPrompt,
    isHttpsUrl: isHttpsUrl,
    normalizeEntries: normalizeEntries,
    normalizeTemplatePath: normalizeTemplatePath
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
