/* Starts Reveal for any deck in this repository. Load it last in <body>, after reveal.js, its notes plugin and (optionally) highlight.js and mermaid. */
(function (global) {
  'use strict';

  var Reveal = global.Reveal;
  var DeckTheme = global.DeckTheme;
  var mermaid = global.mermaid;
  var highlighter = global.hljs;
  var reducedMotion = global.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function themeVariable(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function configureMermaid() {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      flowchart: { curve: 'basis', padding: 14 },
      themeVariables: {
        background: themeVariable('--deck-paper'),
        primaryColor: themeVariable('--deck-surface'),
        primaryTextColor: themeVariable('--deck-ink'),
        primaryBorderColor: themeVariable('--deck-accent'),
        secondaryColor: themeVariable('--deck-accent-soft'),
        tertiaryColor: themeVariable('--deck-surface'),
        lineColor: themeVariable('--deck-muted'),
        textColor: themeVariable('--deck-ink'),
        edgeLabelBackground: themeVariable('--deck-paper'),
        fontFamily: themeVariable('--deck-font-body'),
        fontSize: '18px'
      }
    });
  }

  /* Mermaid measures text with getBBox, which returns zeros inside a hidden slide, so a diagram is drawn only once its slide is shown.
     The palette is baked into the SVG, so a theme change draws it again. */
  function drawDiagrams(slides) {
    if (!mermaid) return;
    var theme = DeckTheme.current();
    var pending = [];
    slides.forEach(function (slide) {
      Array.prototype.forEach.call(slide.querySelectorAll('pre.mermaid'), function (diagram) {
        if (diagram.dataset.drawnTheme === theme) return;
        if (!diagram.dataset.source) {
          diagram.dataset.source = diagram.textContent;
          var label = diagram.getAttribute('aria-label');
          if (label) diagram.setAttribute('role', 'img');
        }
        diagram.removeAttribute('data-processed');
        diagram.textContent = diagram.dataset.source;
        pending.push(diagram);
      });
    });
    if (!pending.length) return;
    configureMermaid();
    mermaid.run({ nodes: pending }).then(
      function () {
        pending.forEach(function (diagram) {
          diagram.dataset.drawnTheme = theme;
        });
      },
      function (error) {
        /* A broken graph must be visible to the author instead of leaving an empty box. */
        pending.forEach(function (diagram) {
          diagram.style.color = 'inherit';
          diagram.textContent = 'Diagram error: ' + (error && error.message ? error.message : error);
        });
      }
    );
  }

  function highlightCode() {
    Array.prototype.forEach.call(document.querySelectorAll('.reveal pre code'), function (code) {
      /* Authors put the code on its own lines inside the tag, which would otherwise show as a blank first and last line. */
      code.textContent = code.textContent.replace(/^\s*\n/, '').replace(/\s+$/, '');
      if (highlighter) highlighter.highlightElement(code);
    });
  }

  function visibleSlides() {
    if (Reveal.isPrintView()) return Reveal.getSlides();
    var slide = Reveal.getCurrentSlide();
    return slide ? [slide] : [];
  }

  function addThemeToggle() {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'deck-theme-toggle';
    function label() {
      var next = DeckTheme.current() === 'dark' ? 'light' : 'dark';
      button.textContent = next;
      button.setAttribute('aria-label', 'Switch to ' + next + ' theme');
    }
    button.addEventListener('click', DeckTheme.toggle);
    document.addEventListener('deck:themechange', label);
    label();
    Reveal.getRevealElement().appendChild(button);
  }

  function openExternalLinksInNewTab() {
    Array.prototype.forEach.call(document.querySelectorAll('.reveal .slides a[href]'), function (link) {
      if (link.getAttribute('href').charAt(0) === '#') return;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    });
  }

  highlightCode();

  /* Configured at parse time: the mermaid UMD build otherwise draws every diagram on DOMContentLoaded, hidden slides included. */
  if (mermaid) configureMermaid();

  Reveal.initialize({
    width: 1280,
    height: 720,
    margin: 0,
    minScale: 0.2,
    maxScale: 2.5,
    center: false,
    /* Reveal writes this value inline on the visible slide; the layouts are flex columns. */
    display: 'flex',
    hash: true,
    controls: true,
    controlsTutorial: false,
    progress: true,
    slideNumber: 'c/t',
    transition: reducedMotion ? 'none' : 'fade',
    transitionSpeed: 'fast',
    backgroundTransition: 'none',
    pdfMaxPagesPerSlide: 1,
    pdfSeparateFragments: false,
    keyboard: {
      /* T */
      84: DeckTheme.toggle
    },
    plugins: [global.RevealNotes].filter(Boolean)
  }).then(function () {
    addThemeToggle();
    openExternalLinksInNewTab();
    drawDiagrams(visibleSlides());
    Reveal.on('slidechanged', function (event) {
      drawDiagrams([event.currentSlide]);
    });
    document.addEventListener('deck:themechange', function () {
      drawDiagrams(visibleSlides());
    });
  });
})(window);
