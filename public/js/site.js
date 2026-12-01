(function () {
  var STORAGE_KEY = 'theclipmaker_lang';
  var LANGUAGES = [
    { code: 'en', name: 'English', rtl: false },
    { code: 'ur', name: 'Urdu', rtl: true },
    { code: 'hi', name: 'Hindi', rtl: false },
    { code: 'ar', name: 'Arabic', rtl: true },
    { code: 'es', name: 'Spanish', rtl: false },
    { code: 'fr', name: 'French', rtl: false },
    { code: 'tr', name: 'Turkish', rtl: false },
    { code: 'bn', name: 'Bengali', rtl: false },
    { code: 'pa', name: 'Punjabi', rtl: false }
  ];

  var cache = { en: {} };
  var currentLang = 'en';
  var currentDict = {};
  var origTitle = document.title;
  var origNodeStore = new WeakMap();
  var origRichStore = new WeakMap();
  var origAttrStore = new WeakMap();

  try {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (saved && LANGUAGES.some(function (l) { return l.code === saved; })) {
      currentLang = saved;
    }
  } catch (e) {}

  function applyDirection(code) {
    var langObj = LANGUAGES.find(function (l) { return l.code === code; }) || LANGUAGES[0];
    document.documentElement.lang = langObj.code;
    document.documentElement.dir = langObj.rtl ? 'rtl' : 'ltr';
  }

  applyDirection(currentLang);

  function norm(str) {
    return String(str || '').replace(/\s+/g, ' ').trim();
  }

  function t(key) {
    var k = norm(key);
    if (currentLang === 'en') return key;
    return (currentDict && currentDict[k]) ? currentDict[k] : key;
  }

  function isSkippedNode(el) {
    if (!el || el.nodeType !== 1) return true;
    var tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG' || tag === 'VIDEO' || tag === 'AUDIO' || tag === 'CANVAS' || tag === 'TEXTAREA' || tag === 'CODE' || tag === 'IFRAME') {
      return true;
    }
    if (el.id === 'lang-switcher' || el.id === 'container-203ed04cd2af762bf5864eded67e61d8' || (el.closest && (el.closest('#lang-switcher') || el.closest('.brand') || el.closest('.ad-slot') || el.closest('#container-203ed04cd2af762bf5864eded67e61d8')))) {
      return true;
    }
    return false;
  }

  function buildRichTemplate(el) {
    var links = [];
    var out = '';
    for (var i = 0; i < el.childNodes.length; i++) {
      var child = el.childNodes[i];
      if (child.nodeType === 3) {
        out += child.nodeValue;
      } else if (child.nodeType === 1) {
        if (child.id || /^(INPUT|SELECT|TEXTAREA|VIDEO|AUDIO|CANVAS|BUTTON|SVG|IMG)$/i.test(child.tagName)) {
          return null;
        }
        if (child.tagName === 'A') {
          var idx = links.length;
          links.push(child);
          out += '{{' + idx + ':' + norm(child.textContent) + '}}';
        } else if (child.tagName === 'STRONG') {
          if (child.querySelector('*')) return null;
          out += '[[' + norm(child.textContent) + ']]';
        } else {
          return null;
        }
      }
    }
    return { template: norm(out), links: links };
  }

  function renderRichTemplate(el, translatedStr, origEntry) {
    var frag = document.createDocumentFragment();
    var tokenRe = /(\{\{(\d+):([\s\S]*?)\}\}|\[\[([\s\S]*?)\]\])/g;
    var lastIdx = 0;
    var match;
    while ((match = tokenRe.exec(translatedStr)) !== null) {
      if (match.index > lastIdx) {
        frag.appendChild(document.createTextNode(translatedStr.slice(lastIdx, match.index)));
      }
      if (match[2] !== undefined) {
        var linkIdx = Number(match[2]);
        var origLink = origEntry.links[linkIdx];
        if (origLink) {
          var clonedA = origLink.cloneNode(false);
          clonedA.textContent = match[3];
          frag.appendChild(clonedA);
        } else {
          frag.appendChild(document.createTextNode(match[3]));
        }
      } else if (match[4] !== undefined) {
        var strongEl = document.createElement('strong');
        strongEl.textContent = match[4];
        frag.appendChild(strongEl);
      }
      lastIdx = tokenRe.lastIndex;
    }
    if (lastIdx < translatedStr.length) {
      frag.appendChild(document.createTextNode(translatedStr.slice(lastIdx)));
    }
    while (el.firstChild) el.removeChild(el.firstChild);
    el.appendChild(frag);
  }

  function translateTree(root, dict, isEnglish) {
    if (!root) return;

    // 1. Placeholders
    var phEls = root.querySelectorAll('input[placeholder], textarea[placeholder]');
    for (var p = 0; p < phEls.length; p++) {
      var phEl = phEls[p];
      if (!origAttrStore.has(phEl)) {
        origAttrStore.set(phEl, phEl.getAttribute('placeholder'));
      }
      var origPh = origAttrStore.get(phEl);
      phEl.setAttribute('placeholder', isEnglish ? origPh : (dict[norm(origPh)] || origPh));
    }

    // 2. Rich blocks (p, li, h1, h2, h3) that contain inline <a> or <strong>
    var richEls = root.querySelectorAll('p, li, h1, h2, h3');
    for (var r = 0; r < richEls.length; r++) {
      var rel = richEls[r];
      if (isSkippedNode(rel) || rel.id === 'shorts-duration-label' || rel.id === 'shorts-status') continue;
      if (!origRichStore.has(rel)) {
        if (rel.children.length > 0) {
          var built = buildRichTemplate(rel);
          if (built && built.template) {
            origRichStore.set(rel, {
              nodes: Array.prototype.slice.call(rel.childNodes).map(function (n) { return n.cloneNode(true); }),
              template: built.template,
              links: built.links.map(function (a) { return a.cloneNode(true); })
            });
          }
        }
      }
      var entry = origRichStore.get(rel);
      if (entry) {
        if (isEnglish) {
          while (rel.firstChild) rel.removeChild(rel.firstChild);
          entry.nodes.forEach(function (n) { rel.appendChild(n.cloneNode(true)); });
        } else {
          var trTpl = dict[entry.template];
          if (trTpl) {
            renderRichTemplate(rel, trTpl, entry);
          } else {
            while (rel.firstChild) rel.removeChild(rel.firstChild);
            entry.nodes.forEach(function (n) { rel.appendChild(n.cloneNode(true)); });
          }
        }
      }
    }

    // 3. Remaining leaf text nodes (skips already-replaced rich containers by checking origRichStore)
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var parent = node.parentElement;
        if (!parent || isSkippedNode(parent)) return NodeFilter.FILTER_REJECT;
        var richParent = parent.closest('p, li, h1, h2, h3');
        if (richParent && origRichStore.has(richParent)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    var textNodes = [];
    var cur;
    while ((cur = walker.nextNode())) textNodes.push(cur);

    for (var i = 0; i < textNodes.length; i++) {
      var tn = textNodes[i];
      if (!origNodeStore.has(tn)) {
        origNodeStore.set(tn, tn.nodeValue);
      }
      var origVal = origNodeStore.get(tn);
      var key = norm(origVal);
      if (!key) continue;

      if (isEnglish) {
        tn.nodeValue = origVal;
      } else {
        var matchVal = dict[key];
        if (!matchVal && /^Total:\s*/i.test(key)) {
          matchVal = (dict['Total:'] || 'Total:') + ' ' + key.replace(/^Total:\s*/i, '');
        } else if (!matchVal && /^Short\s+(\d+)$/i.test(key)) {
          matchVal = key.replace(/^Short\s+(\d+)$/i, (dict['Short'] || 'Short') + ' $1');
        }
        if (matchVal) {
          var lead = origVal.match(/^\s*/)[0];
          var trail = origVal.match(/\s*$/)[0];
          tn.nodeValue = lead + matchVal + trail;
        } else {
          tn.nodeValue = origVal;
        }
      }
    }
  }

  function applyLanguage(code) {
    currentLang = code;
    try { localStorage.setItem(STORAGE_KEY, code); } catch (e) {}
    applyDirection(code);
    updateDropdownActive(code);

    if (code === 'en') {
      currentDict = {};
      document.title = origTitle;
      translateTree(document.body, {}, true);
      if (window.TCM_ON_LANG_CHANGE) window.TCM_ON_LANG_CHANGE(code);
      return;
    }

    var applyDict = function (dict) {
      currentDict = dict || {};
      var titleTrans = currentDict[norm(origTitle)];
      document.title = titleTrans || origTitle;
      translateTree(document.body, currentDict, false);
      if (window.TCM_ON_LANG_CHANGE) window.TCM_ON_LANG_CHANGE(code);
    };

    if (cache[code]) {
      applyDict(cache[code]);
      return;
    }

    fetch('/i18n/' + code + '.json')
      .then(function (res) {
        if (!res.ok) throw new Error('Failed to load language');
        return res.json();
      })
      .then(function (data) {
        cache[code] = data || {};
        if (currentLang === code) applyDict(cache[code]);
      })
      .catch(function () {});
  }

  function updateDropdownActive(code) {
    document.querySelectorAll('.lang-option').forEach(function (btn) {
      var active = btn.getAttribute('data-lang') === code;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    });
  }

  function mountLanguageSwitcher() {
    var headerInner = document.querySelector('.header-inner');
    if (!headerInner || document.getElementById('lang-switcher')) return;

    var wrap = document.createElement('div');
    wrap.id = 'lang-switcher';
    wrap.className = 'lang-switcher';

    var btn = document.createElement('button');
    btn.id = 'lang-toggle';
    btn.type = 'button';
    btn.className = 'lang-btn';
    btn.setAttribute('aria-haspopup', 'true');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', 'Language');
    btn.setAttribute('title', 'Language');
    btn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10"></circle>' +
      '<line x1="2" y1="12" x2="22" y2="12"></line>' +
      '<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>' +
      '</svg>';

    var menu = document.createElement('div');
    menu.id = 'lang-dropdown';
    menu.className = 'lang-dropdown';
    menu.setAttribute('role', 'menu');

    LANGUAGES.forEach(function (lang) {
      var opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'lang-option';
      opt.setAttribute('role', 'menuitemradio');
      opt.setAttribute('data-lang', lang.code);
      opt.textContent = lang.name;
      opt.addEventListener('click', function () {
        menu.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
        applyLanguage(lang.code);
      });
      menu.appendChild(opt);
    });

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = menu.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('click', function (e) {
      if (!wrap.contains(e.target)) {
        menu.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        menu.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });

    wrap.appendChild(btn);
    wrap.appendChild(menu);
    headerInner.appendChild(wrap);
    updateDropdownActive(currentLang);
  }

  window.TCM_I18N = {
    t: t,
    getLang: function () { return currentLang; },
    apply: function () {
      if (currentLang !== 'en' && cache[currentLang]) {
        translateTree(document.body, cache[currentLang], false);
      }
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    var toggle = document.getElementById('nav-toggle');
    var menu = document.getElementById('nav-menu');
    if (toggle && menu) {
      toggle.addEventListener('click', function () {
        var expanded = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', String(!expanded));
        menu.classList.toggle('open');
      });
    }

    mountLanguageSwitcher();
    if (currentLang !== 'en') {
      applyLanguage(currentLang);
    }
  });
})();
