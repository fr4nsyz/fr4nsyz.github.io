(function() {
      var gutter = document.getElementById('gutter');
      var cursorEl = document.getElementById('cursor');
      if (!gutter || !cursorEl) return;

      // Mobile URL-bar show/hide fires resize, which made centerView() jump the page.
      var touchOnly = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
      if (touchOnly) cursorEl.style.display = 'none';

      var lh, pt, bufTop;
      var cursorLine = 1, cursorCol = 0;
      var contentLines = 1;

      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

      var keysHud = document.getElementById('keys-hud');
      var activeKeys = new Set();

      function normalizeKey(e) {
        if (e.key === ' ') return 'SPACE';
        if (e.key === 'Control') return 'CTRL';
        if (e.key === 'Shift') return 'SHIFT';
        if (e.key === 'Alt') return 'ALT';
        if (e.key === 'Meta') return 'CMD';
        if (e.key === 'Escape') return 'ESC';
        if (e.key === 'ArrowUp') return '↑';
        if (e.key === 'ArrowDown') return '↓';
        if (e.key === 'ArrowLeft') return '←';
        if (e.key === 'ArrowRight') return '→';

        return e.key.length === 1 ? e.key.toUpperCase() : e.key.toUpperCase();
      }

      function renderKeys() {
        if (!keysHud) return;

        if (activeKeys.size === 0) {
          keysHud.textContent = '[ --- ]';
          return;
        }

        keysHud.textContent = '[ ' + Array.from(activeKeys).join(' + ') + ' ]';
      }

      document.addEventListener('keydown', function (e) {
        if (e.repeat) return;

        activeKeys.add(normalizeKey(e));
        renderKeys();
      });

      document.addEventListener('keyup', function (e) {
        activeKeys.delete(normalizeKey(e));
        renderKeys();
      });

      window.addEventListener('blur', function () {
        activeKeys.clear();
        renderKeys();
      });


      var audio = (function() {
        var ctx = null;
        function getCtx() {
          if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
          return ctx;
        }
        function beep(freq, dur, type, vol) {
          try {
            var c = getCtx();
            var o = c.createOscillator();
            var g = c.createGain();
            o.type = type || 'square';
            o.frequency.value = freq;
            g.gain.setValueAtTime(vol || 0.03, c.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
            o.connect(g);
            g.connect(c.destination);
            o.start();
            o.stop(c.currentTime + dur);
          } catch(e) {}
        }
        return {
          move: function() { beep(880, 0.04, 'square', 0.025); },
          scroll: function() { beep(440, 0.06, 'sawtooth', 0.025); },
          menu: function() { beep(1100, 0.035, 'square', 0.02); },
          edge: function() { beep(220, 0.08, 'sawtooth', 0.03); }
        };
      })();

      function clickLinkAtCursor() {
        var cr = cursorEl.getBoundingClientRect();
        var x = cr.left + cr.width / 2;
        var y = cr.top + cr.height / 2;
        var el = document.elementFromPoint(x, y);
        while (el) {
          if (el.tagName === 'A') {
            audio.menu();
            var href = el.getAttribute('href');
            var target = el.getAttribute('target');
            if (target === '_blank' || !href || href.startsWith('http') || href.startsWith('//')) {
              if (href && href !== '#') window.open(href, target || '_blank');
            } else if (href.startsWith('#')) {
              el.click();
            } else {
              el.dispatchEvent(new MouseEvent('click', {bubbles:true,cancelable:true}));
            }
            return true;
          }
          el = el.parentElement;
        }
        return false;
      }

      var hintEl = document.getElementById('hint');
      function setupHints() {
        document.querySelectorAll('a').forEach(function(a) {
          a.addEventListener('mouseenter', function() {
            var href = this.getAttribute('href');
            if (href) hintEl.textContent = '\2192 ' + href;
            hintEl.classList.add('active');
          });
          a.addEventListener('mouseleave', function() {
            hintEl.textContent = '';
            hintEl.classList.remove('active');
          });
        });
      }

      function loadMetrics() {
        var buf = document.querySelector('.buffer');
        var cs = getComputedStyle(buf);
        lh = parseFloat(cs.lineHeight) || 12.8;
        pt = parseFloat(cs.paddingTop) || 0;
      }

      function getContentLines() {
        var main = document.querySelector('main');
        return Math.max(1, Math.ceil((main ? main.offsetHeight : 1) / lh));
      }

      function getBufTop() {
        var buf = document.querySelector('.buffer');
        return buf.getBoundingClientRect().top + window.scrollY;
      }

      function refreshGutter() {
        var buf = document.querySelector('.buffer');
        var vh = window.innerHeight;
        var totalHeight = Math.max(buf.scrollHeight, vh);
        var totalLines = Math.ceil(totalHeight / lh) + 2;
        contentLines = getContentLines();

        var out = [];
        for (var i = 1; i <= totalLines; i++) {
          out.push(i <= contentLines ? i : '~');
        }
        gutter.textContent = out.join('\n');
      }

      var chPx = 0;
      function measureCh() {
        var el = document.createElement('span');
        el.style.cssText = 'font:inherit;visibility:hidden;position:fixed;white-space:pre;';
        el.textContent = '0'.repeat(50);
        var buf = document.querySelector('.buffer');
        buf.appendChild(el);
        chPx = el.offsetWidth / 50;
        buf.removeChild(el);
      }

      function fitWhoamiArt() {
        var bio = document.querySelector('.whoami-bio');
        var art = document.querySelector('.whoami-art');
        if (!bio || !art) return;
        art.style.fontSize = '';
        if (window.innerWidth <= 720) return;
        var lines = art.textContent.split('\n').length;
        if (!lines) return;
        var cs = getComputedStyle(art);
        var lhRatio = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize);
        if (!isFinite(lhRatio) || lhRatio <= 0) lhRatio = 1.1;
        var target = bio.getBoundingClientRect().height;
        if (!target) return;
        art.style.fontSize = (target / (lines * lhRatio)).toFixed(2) + 'px';
      }

      function maxCursorCol() {
        var buf = document.querySelector('.buffer');
        var avail = buf.clientWidth - parseFloat(getComputedStyle(buf).paddingLeft) - 8;
        return Math.max(0, Math.floor(avail / chPx) - 1);
      }

      function placeCursor() {
        cursorLine = Math.min(cursorLine, contentLines);
        var maxCol = maxCursorCol();
        var col = cursorCol;
        if (col > maxCol) col = maxCol;
        var buf = document.querySelector('.buffer');
        var padLeft = parseFloat(getComputedStyle(buf).paddingLeft) || 0;
        cursorEl.style.top = ((cursorLine - 1) * lh) + 'px';
        cursorEl.style.left = (padLeft + col * chPx) + 'px';
      }

      function centerView() {
        if (touchOnly) return;
        var vh = window.innerHeight;
        var dh = document.body.scrollHeight;
        var bufTop = getBufTop();
        var cursorY = bufTop + (cursorLine - 1) * lh + pt;
        var target = cursorY - vh / 2 + lh / 2;
        target = Math.max(0, Math.min(target, dh - vh));
        var rounded = Math.round(target);
        if (rounded !== Math.round(window.scrollY)) {
          programmaticScroll = true;
          window.scrollTo({ top: rounded });
        }
      }

      function normPath(p) {
        p = p || window.location.pathname || '/';
        if (p.length > 1 && p.charAt(p.length - 1) === '/') p = p.slice(0, -1);
        return p || '/';
      }

      function saveScrollState(path) {
        try {
          sessionStorage.setItem('kh:scroll:' + normPath(path), JSON.stringify({
            y: window.scrollY,
            line: cursorLine,
            col: cursorCol
          }));
        } catch (e) {}
      }

      function restoreScrollState(path) {
        try {
          var raw = sessionStorage.getItem('kh:scroll:' + normPath(path));
          if (!raw) return false;
          var s = JSON.parse(raw);
          var maxY = Math.max(0, document.body.scrollHeight - window.innerHeight);
          if (typeof s.y === 'number') {
            programmaticScroll = true;
            window.scrollTo({ top: Math.min(s.y, maxY) });
          }
          if (typeof s.line === 'number') cursorLine = s.line;
          if (typeof s.col === 'number') cursorCol = s.col;
          placeCursor();
          return true;
        } catch (e) { return false; }
      }

      function resetCursor() {
        var viewLines = Math.floor(window.innerHeight / lh);
        cursorLine = Math.min(Math.floor(viewLines / 2), contentLines);
        if (cursorLine < 1) cursorLine = 1;
        cursorCol = 0;
        placeCursor();
      }

      function move(delta) {
        var next = cursorLine + delta;
        if (next < 1 || next > contentLines || next === cursorLine) return;
        cursorLine = next;
        placeCursor();
        centerView();
      }

      function gotoLine(n) {
        n = Math.max(1, Math.min(n, contentLines));
        if (n === cursorLine) return;
        cursorLine = n;
        placeCursor();
        centerView();
      }

      function isWordChar(ch) {
        return typeof ch === 'string' && /[A-Za-z0-9_]/.test(ch);
      }

      function caretAt(x, y) {
        if (document.caretPositionFromPoint) {
          var p = document.caretPositionFromPoint(x, y);
          return p ? { node: p.offsetNode, offset: p.offset } : null;
        }
        if (document.caretRangeFromPoint) {
          var r = document.caretRangeFromPoint(x, y);
          return r ? { node: r.startContainer, offset: r.startOffset } : null;
        }
        return null;
      }

      function offsetInBlock(block, caret) {
        var r = document.createRange();
        r.setStart(block, 0);
        r.setEnd(caret.node, caret.offset);
        return r.toString().length;
      }

      function lineTextAt(x, y) {
        var c = caretAt(x, y);
        if (!c) return null;
        var el = c.node.nodeType === 1 ? c.node : c.node.parentNode;
        var block = el;
        while (block && block !== document.body) {
          var cs = getComputedStyle(block);
          if (cs.display === 'block' || cs.display === 'list-item') break;
          block = block.parentNode;
        }
        if (!block || block === document.body) return null;
        var range = document.createRange();
        range.selectNodeContents(block);
        var rects = range.getClientRects();
        var rect = null;
        for (var i = 0; i < rects.length; i++) {
          var rr = rects[i];
          if (rr.width > 0 && y >= rr.top && y <= rr.bottom) { rect = rr; break; }
        }
        if (!rect) return null;
        var s = caretAt(rect.left + 1, y);
        var en = caretAt(rect.right - 1, y);
        if (!s || !en) return null;
        var text = block.textContent;
        var start = Math.max(0, Math.min(offsetInBlock(block, s), text.length));
        var end = Math.max(start, Math.min(offsetInBlock(block, en), text.length));
        return { text: text.slice(start, end), rect: rect };
      }

      function nextWordStart(text, col) {
        var n = text.length;
        var i = col;
        if (i < n && isWordChar(text[i])) {
          while (i < n && isWordChar(text[i])) i++;
        }
        while (i < n && !isWordChar(text[i])) i++;
        return i < n ? i : col;
      }

      function prevWordStart(text, col) {
        var i = col - 1;
        while (i >= 0 && !isWordChar(text[i])) i--;
        if (i < 0) return null;
        while (i >= 0 && isWordChar(text[i])) i--;
        return i + 1;
      }

      function wordEnd(text, col) {
        var n = text.length;
        var i = col;
        if (i < n && !isWordChar(text[i])) {
          while (i < n && !isWordChar(text[i])) i++;
          if (i >= n) return col;
          while (i < n && isWordChar(text[i])) i++;
          return i - 1;
        }
        var j = i;
        while (j < n && isWordChar(text[j])) j++;
        if (j - 1 > col) return j - 1;
        while (j < n && !isWordChar(text[j])) j++;
        if (j >= n) return col;
        while (j < n && isWordChar(text[j])) j++;
        return j - 1;
      }

      function placeCursorAt(newX, newY) {
        var buf = document.querySelector('.buffer');
        var bufRect = buf.getBoundingClientRect();
        var padLeft = parseFloat(getComputedStyle(buf).paddingLeft) || 0;
        var topPx = (newY + window.scrollY) - getBufTop() - pt;
        var line = Math.floor(topPx / lh) + 1;
        cursorLine = Math.max(1, Math.min(line, contentLines));
        var col = Math.round((newX - bufRect.left - padLeft) / chPx);
        cursorCol = Math.max(0, Math.min(col, maxCursorCol()));
        placeCursor();
        centerView();
      }

      function textModel(root) {
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
          acceptNode: function(node) {
            var el = node.parentElement;
            while (el && el !== root) {
              if (el.hidden || el.tagName === 'SCRIPT' || el.tagName === 'STYLE' ||
                  el.tagName === 'NOSCRIPT' || el.tagName === 'TEMPLATE') {
                return NodeFilter.FILTER_REJECT;
              }
              el = el.parentElement;
            }
            return NodeFilter.FILTER_ACCEPT;
          }
        });
        var nodes = [];
        var text = '';
        var node;
        while ((node = walker.nextNode())) {
          var val = node.nodeValue || '';
          nodes.push({ node: node, start: text.length, len: val.length });
          text += val;
        }
        return { text: text, nodes: nodes };
      }

      function offsetInModel(model, caret) {
        for (var i = 0; i < model.nodes.length; i++) {
          var rec = model.nodes[i];
          if (rec.node === caret.node) {
            return rec.start + Math.min(caret.offset, rec.len);
          }
        }
        return null;
      }

      function pointAtOffset(model, target) {
        for (var i = 0; i < model.nodes.length; i++) {
          var rec = model.nodes[i];
          if (target <= rec.start + rec.len) {
            return {
              node: rec.node,
              offset: Math.max(0, Math.min(rec.len, target - rec.start))
            };
          }
        }
        return null;
      }

      function rectAtOffset(model, target) {
        var a = pointAtOffset(model, target);
        if (!a) return null;
        var b = pointAtOffset(model, target + 1);
        var r = document.createRange();
        if (b) {
          r.setStart(a.node, a.offset);
          r.setEnd(b.node, b.offset);
        } else {
          var prev = pointAtOffset(model, target - 1);
          if (!prev) return null;
          r.setStart(prev.node, prev.offset);
          r.setEnd(a.node, a.offset);
          var rects = r.getClientRects();
          var last = rects.length ? rects[rects.length - 1] : r.getBoundingClientRect();
          return { left: last.right, top: last.top, height: last.height };
        }
        var found = r.getClientRects();
        return found.length ? found[0] : r.getBoundingClientRect();
      }

      function caretOnCursorLine(root) {
        var buf = document.querySelector('.buffer');
        var bufRect = buf.getBoundingClientRect();
        var padLeft = parseFloat(getComputedStyle(buf).paddingLeft) || 0;
        var left = bufRect.left + padLeft;
        var right = bufRect.right - 4;
        var cr = cursorEl.getBoundingClientRect();
        var y = cr.top + cr.height / 2;
        var start = Math.max(left, cr.left + 1);
        var step = Math.max(2, chPx / 2);
        var x;
        for (x = start; x <= right; x += step) {
          var c = caretAt(x, y);
          if (c && root.contains(c.node)) return c;
        }
        for (x = start - step; x >= left; x -= step) {
          var back = caretAt(x, y);
          if (back && root.contains(back.node)) return back;
        }
        return null;
      }

      function wordMotion(dir) {
        var root = document.querySelector('main');
        if (!root) return false;
        var cr = cursorEl.getBoundingClientRect();
        var c = caretOnCursorLine(root);
        if (!c) return false;
        var model = textModel(root);
        var text = model.text;
        var col = offsetInModel(model, c);
        if (col == null) return false;
        var before = false;
        if (dir === 1) {
          var startRect = rectAtOffset(model, col);
          before = startRect && startRect.left > cr.left + chPx;
        }
        var newCol;
        if (dir === 1) newCol = before ? col : nextWordStart(text, col);
        else if (dir === -1) newCol = prevWordStart(text, col);
        else newCol = wordEnd(text, col);
        if (newCol == null) return false;
        if (!before && newCol === col) return false;
        var rect = rectAtOffset(model, newCol);
        if (!rect) return false;
        placeCursorAt(rect.left + 0.5, rect.top + rect.height / 2);
        return true;
      }

      function init() {
        loadMetrics();
        setupHints();
        measureCh();
        fitWhoamiArt();
        refreshGutter();
        resetCursor();
        if (!restoreScrollState()) centerView();
        if (document.fonts) {
          document.fonts.ready.then(function() {
            fitWhoamiArt();
            measureCh();
            placeCursor();
          });
        }
        if (typeof ResizeObserver !== 'undefined') {
          var mainObs = new ResizeObserver(function() {
            refreshGutter();
            placeCursor();
          });
          mainObs.observe(document.querySelector('main'));
        } else {
          document.querySelectorAll('main img').forEach(function(img) {
            if (img.complete) return;
            img.addEventListener('load', function() {
              refreshGutter();
              placeCursor();
            });
          });
        }
      }

      // --- Music Player ---
      var musicTracks = [
        "/music/u_199xuihodk-celestial-butterfly-496427.mp3"
      ];
      var musicEl = document.getElementById('bg-music');
      var audioEnabled = getCookie('fr4nsyz_aud') === 'on';
      var audioToggleEl = document.getElementById('audio-toggle');

      function setAudioEnabled(val) {
        audioEnabled = val;
        setCookie('fr4nsyz_aud', val ? 'on' : 'off', 365);
        if (audioToggleEl) {
          audioToggleEl.textContent = val ? '[on]' : '[off]';
          audioToggleEl.style.color = val ? 'var(--accent)' : 'var(--gutter)';
        }
      }

      if (audioToggleEl) {
        setAudioEnabled(audioEnabled);
        audioToggleEl.addEventListener('click', function() {
          setAudioEnabled(!audioEnabled);
        });
      }

      function tryPlay() {
        if (!musicEl) return;
        musicEl.volume = 0.2;
        var idx = Math.floor(Math.random() * musicTracks.length);
        musicEl.src = musicTracks[idx];
        musicEl.play().catch(function() {
          musicEl.muted = true;
          musicEl.play().catch(function(){});
          var unmute = function() { musicEl.muted = false; };
          document.addEventListener('click', unmute, {once: true});
          document.addEventListener('keydown', unmute, {once: true});
        });
      }

      if (musicEl) {
        musicEl.addEventListener('ended', function() {
          var idx = Math.floor(Math.random() * musicTracks.length);
          musicEl.src = musicTracks[idx];
          musicEl.play().catch(function(){});
        });
      }

      function getCookie(name) {
        var match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
        return match ? match[2] : null;
      }
      function setCookie(name, value, days) {
        var d = new Date();
        d.setTime(d.getTime() + days * 24 * 60 * 60 * 1000);
        document.cookie = name + '=' + value + ';expires=' + d.toUTCString() + ';path=/';
      }

      // --- Theme ---
      function currentBase() {
        return getCookie('fr4nsyz_theme') === 'light' ? 'light' : 'dark';
      }
      function currentGreen() {
        var g = getCookie('fr4nsyz_green');
        return g === 'green' ? g : 'off';
      }
      function applyTheme() {
        var base = currentBase();
        var green = currentGreen();
        var theme = green === 'green' ? 'green-dark' : base;
        document.documentElement.setAttribute('data-theme', theme);

        var meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.setAttribute('content', base === 'light' ? 'light' : 'dark');

        var themeBtn = document.getElementById('theme-toggle');
        if (themeBtn) themeBtn.textContent = base === 'light' ? 'dark' : 'light';

        var greenBtn = document.getElementById('green-toggle');
        if (greenBtn) {
          greenBtn.textContent = green === 'off' ? 'green' : 'normal';
          greenBtn.classList.toggle('theme-toggle-active', green !== 'off');
        }
      }

      applyTheme();
      var themeBtn = document.getElementById('theme-toggle');
      if (themeBtn) {
        themeBtn.addEventListener('click', function() {
          var next = currentBase() === 'light' ? 'dark' : 'light';
          setCookie('fr4nsyz_theme', next, 365);
          setCookie('fr4nsyz_green', 'off', 365);
          applyTheme();
        });
      }
      var greenBtn = document.getElementById('green-toggle');
      if (greenBtn) {
        greenBtn.addEventListener('click', function() {
          var cur = currentGreen();
          var next = cur === 'off' ? 'green' : 'off';
          setCookie('fr4nsyz_green', next, 365);
          applyTheme();
        });
      }

      function dismissModal() {
        var m = document.getElementById('modal');
        if (!m) return;
        m.classList.add('modal-hidden');
        setCookie('fr4nsyz_hud', 'seen', 365);
        audio.menu();
        if (audioEnabled) tryPlay();
      }

      function initModal() {
        var m = document.getElementById('modal');
        if (!m) return;
        if (touchOnly || getCookie('fr4nsyz_hud') === 'seen') {
          m.classList.add('modal-hidden');
          return;
        }
        if (window.location.pathname === '/' || window.location.pathname === '') {
          m.classList.remove('modal-hidden');
        } else {
          m.classList.add('modal-hidden');
        }
      }

      function updateActiveTab() {
        var path = window.location.pathname;
        var hash = window.location.hash;
        var session = document.querySelector('.tmux-session');
        document.querySelectorAll('.tmux-win').forEach(function(a) {
          var href = a.getAttribute('href');
          var active = (href === path && !hash) ||
            (hash && href === path + hash) ||
            (href === '/blog' && path.startsWith('/blog'));
          a.classList.toggle('active', active);
          if (active && session)
            session.textContent = '[' + a.textContent.charAt(0) + ']';
        });
      }

      updateActiveTab();
      window.addEventListener('hashchange', function() {
        updateActiveTab();
        var hash = window.location.hash;
        var buf = document.querySelector('.buffer');
        if (!buf) return;
        var target = hash ? document.getElementById(hash.slice(1)) : document.querySelector('main > :first-child');
        if (!target) return;
        var heading = target.querySelector('h1, h2, h3, h4, h5, h6') || target;
        var headingY = heading.getBoundingClientRect().top + window.scrollY;
        var bufY = buf.getBoundingClientRect().top + window.scrollY;
        var lineNum = Math.max(1, Math.round((headingY - bufY - pt) / lh) + 1);
        gotoLine(lineNum);
      });

      // --- Mermaid ---
      var mermaidPromise = null;
      function loadMermaid() {
        if (!mermaidPromise) {
          mermaidPromise = import('https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs')
            .then(function(mod) { return mod.default; })
            .catch(function() { return null; });
        }
        return mermaidPromise;
      }
      function renderMermaid() {
        var nodes = Array.prototype.slice.call(document.querySelectorAll('pre.mermaid'));
        if (!nodes.length) return;
        nodes.forEach(function(n) { n.dataset.src = n.textContent; });
        loadMermaid().then(function(mermaid) {
          if (!mermaid) return;
          var dark = document.documentElement.dataset.theme !== 'light';
          mermaid.initialize({ startOnLoad: false, theme: dark ? 'dark' : 'default' });
          nodes.forEach(function(n) { n.removeAttribute('data-processed'); n.textContent = n.dataset.src; });
          mermaid.run({ nodes: nodes });
        });
      }
      if (typeof MutationObserver !== 'undefined') {
        new MutationObserver(function() { renderMermaid(); })
          .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      }

      init();
      initModal();
      renderMermaid();
      document.getElementById('modal-footer')?.addEventListener('click', dismissModal);
      if (audioEnabled && getCookie('fr4nsyz_hud') === 'seen') tryPlay();

      var lastKey, ggTimer;
      document.addEventListener('keydown', function(e) {
        if (touchOnly) return;
        if (e.target.matches('input, textarea, [contenteditable]')) return;
        var modal = document.getElementById('modal');
        if (modal && !modal.classList.contains('modal-hidden')) {
          if (e.key === 'Enter' || e.key === 'Escape') {
            e.preventDefault();
            dismissModal();
          } else {
            e.preventDefault();
          }
          return;
        }
        if (e.key === 'j') { e.preventDefault(); audio.move(); move(1); return; }
        if (e.key === 'k') { e.preventDefault(); audio.move(); move(-1); return; }
        if (e.key === 'G') { e.preventDefault(); audio.scroll(); gotoLine(contentLines); return; }
        if (e.ctrlKey && e.key === 'd') { e.preventDefault(); audio.scroll(); move(Math.floor(window.innerHeight / lh / 2)); return; }
        if (e.ctrlKey && e.key === 'u') { e.preventDefault(); audio.scroll(); move(-Math.floor(window.innerHeight / lh / 2)); return; }
        if (e.key === 'h') { e.preventDefault(); if (cursorCol > 0) { cursorCol--; audio.move(); } else { cursorCol = 0; audio.edge(); } placeCursor(); return; }
        if (e.key === 'l') { e.preventDefault(); var maxCol = maxCursorCol(); if (cursorCol < maxCol) { cursorCol++; audio.move(); } else { cursorCol = maxCol; audio.edge(); } placeCursor(); return; }
        if (e.key === 'y') { e.preventDefault(); clickLinkAtCursor(); return; }
        if (e.key === 'w') { e.preventDefault(); audio[wordMotion(1) ? 'move' : 'edge'](); return; }
        if (e.key === 'b') { e.preventDefault(); audio[wordMotion(-1) ? 'move' : 'edge'](); return; }
        if (e.key === 'e') { e.preventDefault(); audio[wordMotion(0) ? 'move' : 'edge'](); return; }
        if (e.key === '_') { e.preventDefault(); cursorCol = 0; audio.move(); placeCursor(); return; }
        if (e.key === '$') { e.preventDefault(); cursorCol = maxCursorCol(); audio.move(); placeCursor(); return; }
        if (/^[1-6]$/.test(e.key)) {
          e.preventDefault();
          audio.menu();
          var links = document.querySelectorAll('.tmux-win');
          var idx = parseInt(e.key) - 1;
          if (!links[idx]) return;
          var href = links[idx].getAttribute('href');
          var hashIdx = href.indexOf('#');
          var basePath = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
          var hash = hashIdx >= 0 ? href.slice(hashIdx + 1) : '';
          if (!basePath || basePath === normPath(window.location.pathname)) {
            if (hash) {
              window.location.hash = '#' + hash;
              var target = document.getElementById(hash);
              if (target) target.scrollIntoView();
            }
            updateActiveTab();
          } else {
            spaNavigate(href);
          }
          return;
        }
        if (e.key === 'g') {
          e.preventDefault();
          if (lastKey === 'g') {
            clearTimeout(ggTimer);
            lastKey = null;
            audio.scroll();
            gotoLine(1);
          } else {
            lastKey = 'g';
            ggTimer = setTimeout(function() { lastKey = null; }, 400);
          }
        }
      });
      // --- SPA Router ---
      var spaCurrentUrl = window.location.pathname + (window.location.hash || '');
      var loadedExternalScripts = new Set();
      function spaNavigate(url, force) {
        if (!url) return;
        var parts = url.split('#');
        var basePath = normPath(parts[0]);
        var hash = parts[1] || '';

        if (!force && url === spaCurrentUrl) {
          if (hash) {
            var target = document.getElementById(hash);
            if (target) target.scrollIntoView();
          }
          updateActiveTab();
          return;
        }

        if (!force && basePath === normPath(window.location.pathname)) {
          if (hash) {
            window.location.hash = '#' + hash;
            spaCurrentUrl = window.location.pathname + '#' + hash;
            updateActiveTab();
          }
          return;
        }

        saveScrollState(spaCurrentUrl.split('#')[0]);

        fetch(basePath)
          .then(function(r) { return r.text(); })
          .then(function(html) {
            var parser = new DOMParser();
            var doc = parser.parseFromString(html, 'text/html');
            var newMain = doc.querySelector('main');
            var oldMain = document.querySelector('main');
            if (newMain && oldMain) {
              var scripts = newMain.querySelectorAll('script');
              var scriptData = [];
              scripts.forEach(function(s) {
                scriptData.push({ src: s.getAttribute('src'), async: s.hasAttribute('async'), code: s.textContent });
              });
              oldMain.innerHTML = newMain.innerHTML;
              scriptData.forEach(function(s) {
                var ns = document.createElement('script');
                if (s.src) {
                  if (loadedExternalScripts.has(s.src)) return;
                  loadedExternalScripts.add(s.src);
                  ns.src = s.src;
                  if (s.async) ns.async = true;
                  document.body.appendChild(ns);
                } else if (s.code) {
                  ns.textContent = s.code;
                  document.body.appendChild(ns);
                  document.body.removeChild(ns);
                }
              });
            }

            var newTitle = doc.querySelector('title');
            if (newTitle) document.title = newTitle.textContent;

            var newDesc = doc.querySelector('meta[name="description"]');
            if (newDesc) {
              var oldDesc = document.querySelector('meta[name="description"]');
              if (oldDesc) oldDesc.setAttribute('content', newDesc.getAttribute('content'));
            }

            if (force) {
              history.replaceState(null, '', url);
            } else {
              history.pushState(null, '', url);
            }
            spaCurrentUrl = url;

            updateActiveTab();
            initModal();
            loadMetrics();
            measureCh();
            fitWhoamiArt();
            refreshGutter();
            resetCursor();
            if (!restoreScrollState()) centerView();
            setupHints();
            renderMermaid();

            if (hash) {
              var target = document.getElementById(hash);
              if (target) target.scrollIntoView();
            }
          })
          .catch(function() { window.location.href = url; });
      }

      document.addEventListener('click', function(e) {
        var a = e.target.closest('a');
        if (!a) return;
        var href = a.getAttribute('href');
        if (!href) return;
        if (a.getAttribute('target') === '_blank' || href.startsWith('http') || href.startsWith('//') || href.startsWith('mailto:')) return;
        if (href.startsWith('#') || href === '') return;
        e.preventDefault();
        audio.menu();
        spaNavigate(href);
      });

      window.addEventListener('popstate', function() {
        var p = window.location.pathname;
        if (normPath(p) !== normPath(spaCurrentUrl.split('#')[0])) {
          spaNavigate(p + (window.location.hash || ''), true);
        }
      });

      window.addEventListener('pagehide', function() {
        saveScrollState();
      });

      var rt;
      window.addEventListener('resize', function() {
        clearTimeout(rt);
        rt = setTimeout(function() {
          loadMetrics();
          fitWhoamiArt();
          measureCh();
          refreshGutter();
          placeCursor();
          centerView();
        }, 100);
      });

      var sf = null;
      var programmaticScroll = false;
      window.addEventListener('scroll', function() {
        if (touchOnly || sf) return;
        sf = requestAnimationFrame(function() {
          sf = null;
          if (programmaticScroll) { programmaticScroll = false; return; }
          var bufTop = getBufTop();
          var line = Math.floor((window.scrollY - bufTop) / lh) + 1;
          cursorLine = Math.max(1, Math.min(line, contentLines));
          placeCursor();
        });
      });
    })();
  
