/* AgentEval Studio — motion layer (progressive enhancement only).
   Anime.js (MIT, CDN) powers spring/stagger reveals when it loads.
   Fallbacks, in order: Web Animations API -> CSS transitions -> static page.
   prefers-reduced-motion disables all of it. No app logic lives here. */
(function () {
  'use strict';
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var anime = window.anime || null;
  document.documentElement.classList.add(anime ? 'anime-on' : 'anime-off');
  if (reduced) { document.documentElement.classList.add('reduced-motion'); return; }

  /* ---------- Spotlight: pointer-tracked glow on cards ---------- */
  if (matchMedia('(hover:hover)').matches) {
    document.addEventListener('pointermove', function (e) {
      var card = e.target.closest && e.target.closest('.spotlight');
      if (!card) return;
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    }, { passive: true });
  }

  /* ---------- Animated text: split hero headline into words ---------- */
  function splitWords(el) {
    var label = el.textContent.trim().replace(/\s+/g, ' ');
    el.setAttribute('aria-label', label);
    var walk = function (node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'); w.className = 'w'; w.setAttribute('aria-hidden', 'true');
            var inner = document.createElement('span'); inner.textContent = part;
            w.appendChild(inner); frag.appendChild(w);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1) walk(child);
      });
    };
    walk(el);
    return el.querySelectorAll('.w > span');
  }

  var headline = document.querySelector('[data-split]');
  if (headline) {
    var words = splitWords(headline);
    if (anime) {
      anime.set(words, { translateY: '110%' });
      anime({ targets: words, translateY: '0%', duration: 950,
              delay: anime.stagger(75, { start: 120 }),
              easing: 'spring(1, 82, 13, 0)' });
    } else if (words[0] && words[0].animate) {
      words.forEach(function (w, i) {
        w.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }],
          { duration: 800, delay: 120 + i * 75, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
      });
    }
  }

  /* ---------- Scroll reveals with stagger ----------
     [data-anime]        single element fades up
     [data-anime-group]  its direct children stagger in            */
  function reveal(targets) {
    var done = false;
    if (anime) {
      try {
        anime({ targets: targets, opacity: [0, 1], translateY: [36, 0],
                duration: 900, delay: anime.stagger(95),
                easing: 'cubicBezier(.22,1,.36,1)',
                complete: function () {
                  targets.forEach(function (t) { t.style.opacity = ''; t.style.transform = ''; });
                } });
        done = true;
      } catch (e) { done = false; }
    }
    if (!done) {
      targets.forEach(function (t, i) {
        t.style.transition = 'opacity .85s cubic-bezier(.22,1,.36,1) ' + (i * 95) + 'ms,' +
                             'transform .85s cubic-bezier(.22,1,.36,1) ' + (i * 95) + 'ms';
        requestAnimationFrame(function () { t.style.opacity = '1'; t.style.transform = 'none'; });
      });
    }
  }

  var singles = Array.prototype.slice.call(document.querySelectorAll('[data-anime]'));
  var groups = Array.prototype.slice.call(document.querySelectorAll('[data-anime-group]'));
  var watched = [];
  singles.forEach(function (el) { el.style.opacity = '0'; watched.push({ el: el, targets: [el] }); });
  groups.forEach(function (g) {
    var kids = Array.prototype.slice.call(g.children);
    kids.forEach(function (k) { k.style.opacity = '0'; });
    watched.push({ el: g, targets: kids });
  });

  if ('IntersectionObserver' in window && watched.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        var item = watched.filter(function (w) { return w.el === entry.target; })[0];
        if (item) reveal(item.targets);
      });
    }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    watched.forEach(function (w) { io.observe(w.el); });
    /* Safety net: nothing may stay invisible if anything above misfires. */
    setTimeout(function () {
      watched.forEach(function (w) {
        w.targets.forEach(function (t) {
          if (t.style.opacity === '0' && t.getBoundingClientRect().top < innerHeight) {
            t.style.opacity = ''; t.style.transform = '';
          }
        });
      });
    }, 2600);
  } else {
    watched.forEach(function (w) {
      w.targets.forEach(function (t) { t.style.opacity = ''; });
    });
  }

  /* ---------- Spring press on primary buttons ---------- */
  if (anime) {
    document.querySelectorAll('.btn-accent').forEach(function (btn) {
      btn.addEventListener('pointerdown', function () {
        anime({ targets: btn, scale: 0.96, duration: 160, easing: 'easeOutQuad' });
      });
      btn.addEventListener('pointerup', function () {
        anime({ targets: btn, scale: 1, duration: 620, easing: 'spring(1, 140, 9, 0)' });
      });
      btn.addEventListener('pointerleave', function () {
        anime({ targets: btn, scale: 1, duration: 400, easing: 'easeOutQuad' });
      });
    });
  }
})();
