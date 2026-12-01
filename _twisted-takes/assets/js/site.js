/* Twisted Takes: site-wide enhancements.
   Everything here is optional: menus, links and articles work without it.
   - TT.track(): sends a Google Analytics 4 event when (and only when) the GA4
     tag is loaded. Never pass names, emails or free text typed by readers.
   - Mobile menu toggle.
   - Copy-link and native share buttons. */
(function () {
  'use strict';

  var TT = window.TT = window.TT || {};

  TT.track = function (eventName, params) {
    if (typeof window.gtag !== 'function') return;
    try {
      window.gtag('event', eventName, params || {});
    } catch (err) {
      /* Analytics must never break the page. */
    }
  };

  /* ---------- Mobile menu ---------- */
  function initMenu() {
    var toggle = document.querySelector('[data-menu-toggle]');
    var nav = document.getElementById('site-nav');
    if (!toggle || !nav) return;

    function setOpen(open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      nav.classList.toggle('is-open', open);
    }

    toggle.addEventListener('click', function () {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });

    var wide = window.matchMedia('(min-width: 761px)');
    var onChange = function () { if (wide.matches) setOpen(false); };
    if (wide.addEventListener) wide.addEventListener('change', onChange);
    else if (wide.addListener) wide.addListener(onChange);
  }

  /* ---------- Copy link and native share ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(area);
    return ok;
  }

  function initShare() {
    var boxes = document.querySelectorAll('[data-share]');
    Array.prototype.forEach.call(boxes, function (box) {
      var url = box.getAttribute('data-share-url') || window.location.href;
      var title = box.getAttribute('data-share-title') || document.title;
      var type = box.getAttribute('data-share-type') || 'page';
      var id = box.getAttribute('data-share-id') || window.location.pathname;
      var actions = box.querySelector('[data-share-actions]');
      var copyButton = box.querySelector('[data-share-copy]');
      var nativeButton = box.querySelector('[data-share-native]');
      var fallback = box.querySelector('[data-share-fallback]');
      var input = fallback ? fallback.querySelector('input') : null;
      var status = box.querySelector('[data-share-status]');
      if (!actions || !copyButton || !status) return;

      actions.hidden = false;
      if (fallback) fallback.hidden = true;
      if (nativeButton && typeof navigator.share === 'function') nativeButton.hidden = false;

      var clearTimer;
      function announce(message) {
        status.textContent = message;
        window.clearTimeout(clearTimer);
        clearTimer = window.setTimeout(function () { status.textContent = ''; }, 8000);
      }

      function showFallback(message) {
        if (fallback && input) {
          fallback.hidden = false;
          input.focus();
          input.select();
        }
        announce(message);
      }

      copyButton.addEventListener('click', function () {
        copyText(url).then(function (ok) {
          if (ok) {
            announce('Link copied. Paste it anywhere to share this page.');
            copyButton.textContent = 'Link copied';
            window.setTimeout(function () { copyButton.textContent = 'Copy link'; }, 3000);
            TT.track('share', { method: 'copy_link', content_type: type, item_id: id });
          } else {
            showFallback('Your browser blocked copying. The link is selected below: press Ctrl+C, or Command+C on a Mac.');
          }
        });
      });

      if (nativeButton) {
        nativeButton.addEventListener('click', function () {
          navigator.share({ title: title, url: url }).then(function () {
            TT.track('share', { method: 'native_share', content_type: type, item_id: id });
          }).catch(function (err) {
            if (err && err.name === 'AbortError') return; /* the reader closed the share sheet */
            showFallback('Sharing is not available here. Copy the link below instead.');
          });
        });
      }
    });
  }

  /* ---------- Home "Suggested reads" carousel ----------
     Rotation is driven by the current picker bar's fill animation: when it
     ends, the next slide shows. Hovering or focusing the carousel pauses that
     animation, and so the rotation. Reduced-motion users start paused. */
  function initCarousel() {
    var root = document.querySelector('[data-carousel]');
    if (!root) return;
    var slides = Array.prototype.slice.call(root.querySelectorAll('[data-carousel-slide]'));
    var n = slides.length;
    if (n < 2) return;
    var slideList = root.querySelector('[data-carousel-slides]');
    var dotList = root.querySelector('[data-carousel-dots]');
    var dots = Array.prototype.slice.call(root.querySelectorAll('[data-carousel-dot]'));
    var nextList = root.querySelector('[data-carousel-next-list]');
    var nextItems = Array.prototype.slice.call(root.querySelectorAll('[data-carousel-next-item]'));
    var pause = root.querySelector('[data-carousel-pause]');
    var current = 0;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var playing = !reduce;

    ['[data-carousel-controls]', '[data-carousel-arrows]', '[data-carousel-dots]'].forEach(function (sel) {
      var el = root.querySelector(sel);
      if (el) el.hidden = false;
    });

    function setPlaying(on) {
      playing = on;
      root.classList.toggle('is-playing', on);
      pause.textContent = on ? 'Pause' : 'Play';
      pause.setAttribute('aria-label', on ? 'Pause the rotation' : 'Play the rotation');
      slideList.setAttribute('aria-live', on ? 'off' : 'polite');
    }

    function show(index) {
      index = (index + n) % n;
      if (index === current) return;
      slides[current].hidden = true;
      slides[current].classList.remove('is-entering');
      current = index;
      var slide = slides[current];
      slide.hidden = false;
      slide.classList.add('is-entering');
      dots.forEach(function (dot, i) {
        if (i === current) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
      /* Up next: the three slides after this one, in order. */
      nextItems[current].hidden = true;
      for (var step = 1; step < n; step++) {
        var item = nextItems[(current + step) % n];
        item.hidden = step > 3;
        nextList.appendChild(item);
      }
    }

    slides.forEach(function (slide) {
      slide.addEventListener('animationend', function () { slide.classList.remove('is-entering'); });
    });
    dotList.addEventListener('animationend', function (event) {
      if (event.animationName === 'carousel-fill' && playing) show(current + 1);
    });
    root.querySelector('[data-carousel-prev]').addEventListener('click', function () { show(current - 1); });
    root.querySelector('[data-carousel-next]').addEventListener('click', function () { show(current + 1); });
    dots.forEach(function (dot, i) {
      dot.addEventListener('click', function () { show(i); });
    });
    pause.addEventListener('click', function () { setPlaying(!playing); });

    function hold(on) { root.classList.toggle('is-held', on); }
    root.addEventListener('mouseenter', function () { hold(true); });
    /* Keyboard focus holds the slide; a mouse click on a control does not. */
    function keyboardFocusInside() { return !!root.querySelector(':focus-visible'); }
    root.addEventListener('mouseleave', function () { hold(keyboardFocusInside()); });
    root.addEventListener('focusin', function (event) { if (event.target.matches(':focus-visible')) hold(true); });
    root.addEventListener('focusout', function (event) {
      if (!root.contains(event.relatedTarget) && !root.matches(':hover')) hold(false);
    });

    root.addEventListener('click', function (event) {
      var link = event.target.closest('a[href]');
      if (link) TT.track('select_content', { content_type: 'home_carousel', item_id: link.getAttribute('href') });
    });

    setPlaying(playing);
  }

  function init() {
    initMenu();
    initShare();
    initCarousel();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
