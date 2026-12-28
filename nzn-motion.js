/* ==========================================================
   NZN-INSPIRED CINEMATIC SCROLL MOTION ENGINE
   Uses: GSAP 3 + ScrollTrigger + Lenis + CSS clip-path
   - Preserves existing layout, content, colors, typography &
     interactive components (ShinyText, LightBeamButton,
     GlowingEdgeCard, 96-frame canvas, accordion, filters,
     lightbox, and cascading vertical reels).
   - Works smoothly forward AND in reverse scroll.
   - Respects desktop / tablet / mobile breakpoints and
     prefers-reduced-motion accessibility.
   ========================================================== */
(() => {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches) return;

  if (typeof window.gsap === 'undefined' || typeof window.ScrollTrigger === 'undefined') {
    return;
  }

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);

  // Mark document so legacy one-way CSS transitions defer to GSAP
  document.documentElement.classList.add('has-nzn-motion');

  const EASE_MASK = 'power4.out';
  const EASE_LIFT = 'power3.out';
  const EASE_SOFT = 'power2.out';

  /* ----------------------------------------------------------
     1. Lenis Smooth Scroll Synchronized With GSAP & Canvas
     ---------------------------------------------------------- */
  let lenis = null;
  if (typeof window.Lenis === 'function') {
    lenis = new window.Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
      autoRaf: false
    });

    window.__nznLenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);

    gsap.ticker.add((time) => {
      lenis.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);
  }

  function smoothScrollTo(target, offset = -24) {
    if (lenis) {
      if (typeof target === 'number') {
        lenis.scrollTo(target, { duration: 1.25 });
      } else {
        lenis.scrollTo(target, { offset, duration: 1.15 });
      }
    } else if (typeof target === 'number') {
      window.scrollTo({ top: target, behavior: 'smooth' });
    } else if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // Smooth anchor links (preserves native hash navigation)
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;
    if (hash === '#top' || hash === '#work-top' || hash === '#about-top') {
      e.preventDefault();
      smoothScrollTo(0);
      return;
    }
    const target = document.querySelector(hash);
    if (target) {
      e.preventDefault();
      smoothScrollTo(target, -24);
    }
  });

  /* ----------------------------------------------------------
     2. Inject Minimal Editorial Chrome (Progress, Scroll Cue,
        Sticky Chapter Rail, Process Track)
     ---------------------------------------------------------- */
  const progressWrap = document.createElement('div');
  progressWrap.className = 'nzn-progress';
  progressWrap.setAttribute('aria-hidden', 'true');
  const progressBar = document.createElement('span');
  progressBar.className = 'nzn-progress__bar';
  progressWrap.appendChild(progressBar);
  document.body.appendChild(progressWrap);

  gsap.to(progressBar, {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: {
      trigger: document.documentElement,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.25
    }
  });

  // Scroll cue indicator at hero corner
  const scrollCue = document.createElement('div');
  scrollCue.className = 'nzn-scroll-cue';
  scrollCue.setAttribute('aria-hidden', 'true');
  scrollCue.innerHTML =
    '<span class="nzn-scroll-cue__label">Scroll</span>' +
    '<span class="nzn-scroll-cue__line"></span>';
  document.body.appendChild(scrollCue);

  const syncScrollCue = () => {
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    scrollCue.classList.toggle('is-hidden', y > 100);
  };
  syncScrollCue();
  window.addEventListener('scroll', syncScrollCue, { passive: true });

  // Ultra-minimal right-edge chapter rail built from actual page sections
  const sectionLabels = {
    top: 'Intro',
    process: 'Process',
    brands: 'Brands',
    contact: 'Thinking',
    'work-top': 'Intro',
    'portfolio-gallery': 'Archive',
    'reels-showcase': 'Reels',
    deliverables: 'Create',
    'approach-work': 'Thinking',
    'work-contact': 'Contact',
    'about-top': 'Intro',
    approach: 'Focus',
    journey: 'Journey',
    'about-contact': 'Contact'
  };

  const chapterSections = Array.from(document.querySelectorAll('main > section[id]')).filter(
    (sec) => sectionLabels[sec.id]
  );

  let chapterItems = [];
  if (chapterSections.length >= 2) {
    const rail = document.createElement('nav');
    rail.className = 'nzn-chapter-rail';
    rail.setAttribute('aria-label', 'Page sections');

    chapterSections.forEach((sec, idx) => {
      const a = document.createElement('a');
      a.className = 'nzn-chapter-rail__item';
      a.href = `#${sec.id}`;
      a.innerHTML =
        `<span class="nzn-chapter-rail__name">${String(idx + 1).padStart(2, '0')} · ${sectionLabels[sec.id]}</span>` +
        `<span class="nzn-chapter-rail__tick" aria-hidden="true"></span>`;
      if (idx === 0) a.classList.add('is-active');
      rail.appendChild(a);
      chapterItems.push({ el: a, sec });
    });

    document.body.appendChild(rail);

    const setActiveChapter = (activeSec) => {
      chapterItems.forEach(({ el, sec }) => {
        el.classList.toggle('is-active', sec === activeSec);
      });
    };

    const syncRailVisibility = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      rail.classList.toggle('is-visible', y > 220);
    };
    syncRailVisibility();
    window.addEventListener('scroll', syncRailVisibility, { passive: true });

    chapterSections.forEach((sec) => {
      ScrollTrigger.create({
        trigger: sec,
        start: 'top 52%',
        end: 'bottom 52%',
        onEnter: () => setActiveChapter(sec),
        onEnterBack: () => setActiveChapter(sec)
      });
    });
  }

  // Hairline scrubbed progress track right above process accordion (index.html)
  const processAccordion = document.querySelector('#process .accordion');
  if (processAccordion && processAccordion.parentNode) {
    const track = document.createElement('div');
    track.className = 'nzn-process-track';
    track.setAttribute('aria-hidden', 'true');
    const fill = document.createElement('span');
    fill.className = 'nzn-process-track__fill';
    track.appendChild(fill);
    processAccordion.parentNode.insertBefore(track, processAccordion);

    gsap.to(fill, {
      scaleX: 1,
      ease: 'none',
      scrollTrigger: {
        trigger: '#process',
        start: 'top 65%',
        end: 'bottom 55%',
        scrub: 0.4
      }
    });
  }

  /* ----------------------------------------------------------
     3. Safe Vertical Line-Mask Splitter
        Splits top-level children separated by <br> into
        overflow-hidden .nzn-mask-line > .nzn-mask-inner
        WITHOUT detaching [data-shiny] spans so ShinyText
        continues sweeping smoothly!
     ---------------------------------------------------------- */
  function wrapLinesPreservingNodes(heading) {
    if (!heading) return [];
    if (heading.dataset.nznSplit === 'true') {
      return Array.from(heading.querySelectorAll(':scope > .nzn-mask-line > .nzn-mask-inner'));
    }
    heading.dataset.nznSplit = 'true';

    const lines = [[]];
    Array.from(heading.childNodes).forEach((node) => {
      if (node.nodeType === 1 && node.tagName === 'BR') {
        lines.push([]);
      } else if (node.nodeType === 1 && node.classList && node.classList.contains('sr-only')) {
        // Keep sr-only accessible text outside mask clipping
        lines[lines.length - 1].push(node);
      } else {
        lines[lines.length - 1].push(node);
      }
    });

    const nonEmpty = lines.filter((group) =>
      group.some((n) => (n.nodeType === 3 ? n.textContent.trim().length > 0 : true))
    );
    if (!nonEmpty.length) return [];

    heading.textContent = '';
    const inners = [];

    nonEmpty.forEach((group) => {
      const lineWrap = document.createElement('span');
      lineWrap.className = 'nzn-mask-line';

      const inner = document.createElement('span');
      inner.className = 'nzn-mask-inner';

      group.forEach((n) => inner.appendChild(n));
      lineWrap.appendChild(inner);
      heading.appendChild(lineWrap);
      inners.push(inner);
    });

    return inners;
  }

  /* ----------------------------------------------------------
     4. Helper: Image Wrapper for Clip-Path + Inner Scale
        Keeps hover zoom smooth and distortion-free
     ---------------------------------------------------------- */
  function wrapGalleryImages() {
    const mediaList = Array.from(document.querySelectorAll('.gallery-card__media'));
    return mediaList.map((media, idx) => {
      let wrap = media.querySelector('.nzn-img-wrap');
      const img = media.querySelector('img');
      if (!img) return null;
      if (!wrap) {
        wrap = document.createElement('span');
        wrap.className = 'nzn-img-wrap';
        media.insertBefore(wrap, img);
        wrap.appendChild(img);
      }
      return { media, wrap, img, idx };
    }).filter(Boolean);
  }

  /* ----------------------------------------------------------
     5. Add Hairline Section Rules for Clean Editorial Transitions
     ---------------------------------------------------------- */
  ['#process', '#brands', '#contact', '#portfolio-gallery', '#reels-showcase', '#deliverables', '#approach-work', '#work-contact', '#approach', '#journey', '#about-contact', '.ag-footer'].forEach((sel) => {
    document.querySelectorAll(sel).forEach((el) => {
      el.classList.add('nzn-section-rule');
      el.style.setProperty('--nzn-rule', '0');
    });
  });

  /* ----------------------------------------------------------
     6. Responsive GSAP Motion Architecture (matchMedia)
     ---------------------------------------------------------- */
  const mm = gsap.matchMedia();

  // Shared Hero + Masked Headings + Footer + Section Rules across all sizes
  function buildCoreAnimations(cfg) {
    const { isDesktop, isTablet, isMobile } = cfg;
    const dist = isDesktop ? 1 : isTablet ? 0.7 : 0.45;
    const durScale = isMobile ? 0.82 : 1;

    // --- #1 HERO ENTRANCE TIMELINE ---
    const heroSection = document.querySelector('main > section.hero');
    const seqCanvas = document.getElementById('sequence');
    if (seqCanvas && !isMobile) {
      gsap.fromTo(
        seqCanvas,
        { scale: isDesktop ? 1.07 : 1.04 },
        { scale: 1, duration: 1.55, ease: 'power3.out', overwrite: 'auto' }
      );
    }

    const heroTl = gsap.timeline({ defaults: { ease: EASE_MASK } });

    const navLogo = document.querySelector('.ag-nav__logo');
    const navMenu = document.querySelector('.ag-nav__menu');
    const navChat = document.querySelector('.ag-nav__chat');

    if (navLogo) {
      heroTl.fromTo(
        navLogo,
        { clipPath: 'inset(0 88% 0 0)', opacity: 0, x: -10 * dist },
        { clipPath: 'inset(0 0% 0 0)', opacity: 1, x: 0, duration: 0.85 * durScale, ease: EASE_MASK, clearProps: 'clipPath,transform,opacity' },
        0.04
      );
    }
    if (navMenu) {
      heroTl.from(navMenu, {
        y: -14 * dist,
        opacity: 0,
        duration: 0.72 * durScale,
        ease: EASE_LIFT,
        clearProps: 'transform,opacity'
      }, 0.08);
    }
    if (navChat) {
      heroTl.fromTo(
        navChat,
        { clipPath: 'inset(0 0 0 88%)', opacity: 0, x: 10 * dist },
        { clipPath: 'inset(0 0 0 0%)', opacity: 1, x: 0, duration: 0.85 * durScale, ease: EASE_MASK, clearProps: 'clipPath,transform,opacity' },
        0.08
      );
    }

    if (heroSection) {
      const eyebrow = heroSection.querySelector('.hero-eyebrow, .about-eyebrow');
      const heroTitle = heroSection.querySelector('h1.hero__title');
      const heroLines = heroTitle ? wrapLinesPreservingNodes(heroTitle) : [];
      const heroSub = heroSection.querySelector('.hero__subtitle, .about-bio');
      const heroPills = heroSection.querySelectorAll('.about-meta-pills .meta-pill');
      const heroActions = heroSection.querySelectorAll('.hero__actions > *');
      const philLabel = heroSection.querySelector('.hero-phil__label');
      const philCards = heroSection.querySelectorAll('.phil-card');
      const marquee = heroSection.querySelector('.approach-marquee');

      if (eyebrow) {
        heroTl.from(eyebrow, {
          y: 16 * dist,
          opacity: 0,
          duration: 0.7 * durScale,
          ease: EASE_LIFT,
          clearProps: 'transform,opacity'
        }, 0.14);
      }

      if (heroLines.length) {
        heroTl.from(heroLines, {
          yPercent: 112,
          opacity: 0,
          duration: 1.05 * durScale,
          stagger: 0.09,
          ease: EASE_MASK,
          clearProps: 'transform,opacity'
        }, 0.2);
      }

      if (heroSub) {
        heroTl.from(heroSub, {
          y: 22 * dist,
          opacity: 0,
          clipPath: 'inset(0 0 18% 0)',
          duration: 0.85 * durScale,
          ease: EASE_LIFT,
          clearProps: 'transform,opacity,clipPath'
        }, 0.42);
      }

      if (heroPills.length) {
        heroTl.from(heroPills, {
          y: 14 * dist,
          opacity: 0,
          duration: 0.6 * durScale,
          stagger: 0.05,
          ease: EASE_LIFT,
          clearProps: 'transform,opacity'
        }, 0.5);
      }

      if (heroActions.length) {
        heroTl.from(heroActions, {
          y: 18 * dist,
          opacity: 0,
          duration: 0.72 * durScale,
          stagger: 0.08,
          ease: EASE_LIFT,
          clearProps: 'transform,opacity'
        }, 0.55);
      }

      if (philLabel) {
        heroTl.from(philLabel, {
          y: 12 * dist,
          opacity: 0,
          duration: 0.6 * durScale,
          ease: EASE_LIFT,
          clearProps: 'transform,opacity'
        }, 0.66);
      }

      if (philCards.length) {
        heroTl.from(philCards, {
          y: 26 * dist,
          opacity: 0,
          duration: 0.78 * durScale,
          stagger: 0.09,
          ease: EASE_LIFT,
          clearProps: 'transform,opacity'
        }, 0.72);
      }

      if (marquee) {
        heroTl.from(marquee, {
          clipPath: 'inset(0 100% 0 0)',
          opacity: 0,
          duration: 1.0 * durScale,
          ease: EASE_MASK,
          clearProps: 'clipPath,opacity'
        }, 0.78);
      }

      heroTl.from(scrollCue, {
        y: 14,
        opacity: 0,
        duration: 0.7,
        ease: EASE_LIFT,
        clearProps: 'transform,opacity'
      }, 0.9);

      // --- #8 Hero subtle scroll-exit transform (Desktop & Tablet) ---
      if (!isMobile) {
        const heroInner = heroSection.querySelector('.hero__left, .about-col');
        if (heroInner) {
          gsap.to(heroInner, {
            y: -38 * dist,
            opacity: 0.34,
            scale: 0.975,
            ease: 'none',
            scrollTrigger: {
              trigger: heroSection,
              start: 'top top',
              end: 'bottom top',
              scrub: 0.6
            }
          });
        }
      }
    }

    // --- #2 SCROLL-TRIGGERED TEXT ANIMATIONS (Line-by-Line Mask, Forward & Reverse) ---
    const headingSelectors = [
      'main > section:not(.hero) h2.section-heading',
      'main > section:not(.hero) h2.studio__statement',
      'main > section:not(.hero) h2.philosophy__heading',
      'main > section:not(.hero) h2.about-heading',
      'main > section:not(.hero) h3.brands-intro__title'
    ];
    const scrollHeadings = Array.from(document.querySelectorAll(headingSelectors.join(',')));

    scrollHeadings.forEach((heading) => {
      const lines = wrapLinesPreservingNodes(heading);
      if (!lines.length) return;

      gsap.fromTo(
        lines,
        { yPercent: 112, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.95 * durScale,
          stagger: 0.08,
          ease: EASE_MASK,
          scrollTrigger: {
            trigger: heading,
            start: 'top 90%',
            end: 'top 45%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    });

    // Progressive paragraph & eyebrow reveals (forward + reverse)
    const paraSelectors = [
      'main > section:not(.hero) .about-eyebrow',
      'main > section:not(.hero) .studio__mark',
      'main > section:not(.hero) .thinking-eyebrow',
      '.systems__intro',
      '.studio__subcopy',
      '.brands-intro__desc',
      '.thinking-copy',
      '.gallery-header__note',
      '.work-section-intro',
      '.about-brands__note',
      '.approach-closing'
    ];
    document.querySelectorAll(paraSelectors.join(',')).forEach((el) => {
      gsap.fromTo(
        el,
        { y: 20 * dist, opacity: 0, clipPath: 'inset(0 0 22% 0)' },
        {
          y: 0,
          opacity: 1,
          clipPath: 'inset(0 0 0% 0)',
          duration: 0.8 * durScale,
          ease: EASE_LIFT,
          scrollTrigger: {
            trigger: el,
            start: 'top 92%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    });

    // --- #9 SECTION HAIRLINE RULE WIPES ---
    document.querySelectorAll('.nzn-section-rule').forEach((sec) => {
      gsap.to(sec, {
        '--nzn-rule': 1,
        duration: 1.05 * durScale,
        ease: EASE_MASK,
        scrollTrigger: {
          trigger: sec,
          start: 'top 92%',
          toggleActions: 'play none none reverse'
        }
      });
    });

    // --- #3 & #4 STAGGERED GRIDS, ACCORDION & DIRECTIONAL IMAGE REVEALS ---
    // Index accordion items
    const accItems = Array.from(document.querySelectorAll('.accordion__item'));
    if (accItems.length) {
      gsap.fromTo(
        accItems,
        { y: 24 * dist, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.72 * durScale,
          stagger: 0.08,
          ease: EASE_LIFT,
          scrollTrigger: {
            trigger: '.accordion',
            start: 'top 88%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    }

    // Index focus stat cards
    const statCards = Array.from(document.querySelectorAll('.stat-card'));
    if (statCards.length) {
      gsap.fromTo(
        statCards,
        { y: 34 * dist, opacity: 0, scale: 0.97 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.85 * durScale,
          stagger: 0.1,
          ease: EASE_LIFT,
          scrollTrigger: {
            trigger: '.studio__grid',
            start: 'top 88%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    }

    // Scope cards (Tools & Education rail)
    const scopeCards = Array.from(document.querySelectorAll('.scope-card'));
    scopeCards.forEach((card, i) => {
      gsap.fromTo(
        card,
        { y: 28 * dist, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.82 * durScale,
          delay: isMobile ? 0 : i * 0.08,
          ease: EASE_LIFT,
          scrollTrigger: {
            trigger: card,
            start: 'top 90%',
            toggleActions: 'play none none reverse',
            onEnter: () => card.classList.add('is-visible')
          }
        }
      );
    });

    // Work deliverables rows
    const deliverableRows = Array.from(document.querySelectorAll('.deliverable-row'));
    if (deliverableRows.length) {
      gsap.fromTo(
        deliverableRows,
        { y: 24 * dist, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.72 * durScale,
          stagger: 0.08,
          ease: EASE_LIFT,
          scrollTrigger: {
            trigger: '.deliverables-list',
            start: 'top 88%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    }

    // Work thinking cards + Desktop Sticky Storytelling Focus
    const approachCards = Array.from(document.querySelectorAll('.approach-card'));
    if (approachCards.length) {
      gsap.fromTo(
        approachCards,
        { y: 24 * dist, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.75 * durScale,
          stagger: 0.09,
          ease: EASE_LIFT,
          scrollTrigger: {
            trigger: '.approach-grid',
            start: 'top 88%',
            toggleActions: 'play none none reverse'
          }
        }
      );

      // #5 Sticky scroll storytelling step highlight across the 4 thinking cards (desktop)
      if (isDesktop) {
        ScrollTrigger.create({
          trigger: '#approach-work',
          start: 'top 42%',
          end: 'bottom 58%',
          onUpdate: (self) => {
            const idx = Math.min(
              approachCards.length - 1,
              Math.floor(self.progress * approachCards.length)
            );
            approachCards.forEach((card, i) => {
              card.classList.toggle('is-story-active', i === idx);
              card.classList.toggle('is-story-dim', i !== idx);
            });
          },
          onLeave: () => {
            approachCards.forEach((card) => card.classList.remove('is-story-active', 'is-story-dim'));
          },
          onLeaveBack: () => {
            approachCards.forEach((card) => card.classList.remove('is-story-active', 'is-story-dim'));
          }
        });
      }
    }

    // About page strengths, timeline & brand logos
    const strengthCards = Array.from(document.querySelectorAll('.strength-card'));
    if (strengthCards.length) {
      gsap.fromTo(
        strengthCards,
        { y: 26 * dist, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.78 * durScale,
          stagger: 0.09,
          ease: EASE_LIFT,
          scrollTrigger: {
            trigger: '.strengths-grid',
            start: 'top 88%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    }

    const timelineCards = Array.from(document.querySelectorAll('.timeline-card'));
    timelineCards.forEach((card) => {
      gsap.fromTo(
        card,
        { y: 26 * dist, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.8 * durScale,
          ease: EASE_LIFT,
          scrollTrigger: {
            trigger: card,
            start: 'top 90%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    });

    const aboutBrands = Array.from(document.querySelectorAll('.about-brands__grid .brand-chip'));
    if (aboutBrands.length) {
      gsap.fromTo(
        aboutBrands,
        { y: 18 * dist, opacity: 0, scale: 0.94 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.65 * durScale,
          stagger: { each: 0.045, from: 'start' },
          ease: EASE_LIFT,
          scrollTrigger: {
            trigger: '.about-brands__grid',
            start: 'top 90%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    }

    // Work page: Portfolio Gallery 21-card staggered wave + directional clip-path image reveal
    const galleryWrapped = wrapGalleryImages();
    if (galleryWrapped.length) {
      const revealClips = [
        'inset(100% 0% 0% 0%)',
        'inset(0% 100% 0% 0%)',
        'inset(0% 0% 100% 0%)'
      ];

      // Make filter bar sticky on desktop while browsing 21 works
      const filtersBar = document.querySelector('.portfolio-gallery .gallery-filters');
      if (filtersBar) {
        filtersBar.classList.toggle('is-nzn-sticky', isDesktop);
      }

      ScrollTrigger.batch('.gallery-card', {
        start: 'top 92%',
        onEnter: (batch) => {
          batch.forEach((card, i) => {
            if (card.hidden) return;
            const wrap = card.querySelector('.nzn-img-wrap');
            const img = card.querySelector('.gallery-card__media img');
            const metaParts = card.querySelectorAll('.gallery-card__top, .gallery-card__title, .gallery-card__sub');
            const startClip = revealClips[i % revealClips.length];

            gsap.fromTo(
              card,
              { y: 30 * dist, opacity: 0 },
              { y: 0, opacity: 1, duration: 0.78 * durScale, delay: i * 0.06, ease: EASE_LIFT, overwrite: 'auto' }
            );
            if (wrap && !isMobile) {
              gsap.fromTo(
                wrap,
                { clipPath: startClip },
                { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.92 * durScale, delay: i * 0.06 + 0.05, ease: EASE_MASK, overwrite: 'auto' }
              );
            }
            if (img && !isMobile) {
              gsap.fromTo(
                img,
                { scale: 1.15 },
                { scale: 1, duration: 1.05 * durScale, delay: i * 0.06 + 0.05, ease: EASE_LIFT, overwrite: 'auto' }
              );
            }
            if (metaParts.length) {
              gsap.fromTo(
                metaParts,
                { y: 12 * dist, opacity: 0 },
                { y: 0, opacity: 1, duration: 0.58 * durScale, delay: i * 0.06 + 0.14, stagger: 0.04, ease: EASE_LIFT, overwrite: 'auto' }
              );
            }
          });
        },
        onEnterBack: (batch) => {
          batch.forEach((card, i) => {
            if (card.hidden) return;
            gsap.to(card, { y: 0, opacity: 1, duration: 0.5 * durScale, delay: i * 0.04, ease: EASE_LIFT, overwrite: 'auto' });
          });
        },
        onLeaveBack: (batch) => {
          if (isMobile) return;
          batch.forEach((card) => {
            if (card.hidden) return;
            gsap.to(card, { y: 20 * dist, opacity: 0, duration: 0.35, ease: EASE_SOFT, overwrite: 'auto' });
          });
        }
      });

      // Subtle inner image vertical parallax on desktop & tablet
      if (!isMobile) {
        galleryWrapped.forEach(({ media, img }) => {
          gsap.fromTo(
            img,
            { yPercent: isDesktop ? -4 : -2.2 },
            {
              yPercent: isDesktop ? 4 : 2.2,
              ease: 'none',
              scrollTrigger: {
                trigger: media,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.7
              }
            }
          );
        });
      }
    }

    // Reels showcase subtle editorial entrance (never overrides carousel card transforms!)
    const reelsStage = document.getElementById('reels-stage');
    if (reelsStage) {
      gsap.fromTo(
        reelsStage,
        { y: 34 * dist, opacity: 0, clipPath: isMobile ? 'none' : 'inset(6% 0% 6% 0%)' },
        {
          y: 0,
          opacity: 1,
          clipPath: 'inset(0% 0% 0% 0%)',
          duration: 0.95 * durScale,
          ease: EASE_MASK,
          scrollTrigger: {
            trigger: '#reels-showcase',
            start: 'top 86%',
            toggleActions: 'play none none reverse'
          }
        }
      );

      const reelsStatus = document.querySelector('.reels-status');
      if (reelsStatus) {
        gsap.fromTo(
          reelsStatus,
          { y: 16 * dist, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.7 * durScale,
            ease: EASE_LIFT,
            scrollTrigger: {
              trigger: reelsStatus,
              start: 'top 95%',
              toggleActions: 'play none none reverse'
            }
          }
        );
      }
    }

    // --- #6 HORIZONTAL SCROLL & #7 PARALLAX (GSAP ScrollTrigger scrub) ---
    document.querySelectorAll('.deco-bg-text').forEach((deco, idx) => {
      const parent = deco.closest('section') || deco.parentElement;
      if (!parent) return;
      if (isMobile) return;

      const xShift = isDesktop ? (idx % 2 === 0 ? -16 : 12) : (idx % 2 === 0 ? -9 : 7);
      const yShift = isDesktop ? -18 : -10;

      gsap.fromTo(
        deco,
        { xPercent: -xShift * 0.45, yPercent: yShift * -0.5 },
        {
          xPercent: xShift,
          yPercent: yShift,
          ease: 'none',
          scrollTrigger: {
            trigger: parent,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.9
          }
        }
      );
    });

    // Spotlight parallax drift
    const spotlight = document.querySelector('.hero-spotlight');
    if (spotlight && !isMobile) {
      gsap.to(spotlight, {
        yPercent: isDesktop ? 16 : 10,
        opacity: 0.45,
        ease: 'none',
        scrollTrigger: {
          trigger: document.documentElement,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1.2
        }
      });
    }

    // Subtle canvas micro-scale breath across full scroll depth
    if (seqCanvas && isDesktop) {
      gsap.fromTo(
        seqCanvas,
        { scale: 1 },
        {
          scale: 1.032,
          ease: 'none',
          immediateRender: false,
          scrollTrigger: {
            trigger: 'main',
            start: '12% top',
            end: 'bottom bottom',
            scrub: 1.4
          }
        }
      );
    }

    // Horizontal scrub offset layered smoothly over infinite crimson ticker
    const approachStrip = document.querySelector('.approach-marquee');
    if (approachStrip && !isMobile) {
      const track = approachStrip.querySelector('.approach-marquee__track');
      if (track) {
        let scrubWrap = approachStrip.querySelector('.approach-marquee__scrub');
        if (!scrubWrap) {
          scrubWrap = document.createElement('div');
          scrubWrap.className = 'approach-marquee__scrub';
          approachStrip.insertBefore(scrubWrap, track);
          scrubWrap.appendChild(track);
        }
        gsap.fromTo(
          scrubWrap,
          { xPercent: 2 },
          {
            xPercent: isDesktop ? -6 : -3,
            ease: 'none',
            scrollTrigger: {
              trigger: approachStrip,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.7
            }
          }
        );
      }
    }

    // Opposing scroll-scrub offset layered over dual brand logo marquees
    const brandRows = Array.from(document.querySelectorAll('.brands-marquee .marquee-row'));
    if (brandRows.length && !isMobile) {
      brandRows.forEach((row, idx) => {
        const track = row.querySelector('.marquee-track');
        if (!track) return;
        let scrubWrap = row.querySelector('.marquee-row__scrub');
        if (!scrubWrap) {
          scrubWrap = document.createElement('div');
          scrubWrap.className = 'marquee-row__scrub';
          row.insertBefore(scrubWrap, track);
          scrubWrap.appendChild(track);
        }
        const dir = idx % 2 === 0 ? 1 : -1;
        const amp = isDesktop ? 3.5 : 1.8;
        gsap.fromTo(
          scrubWrap,
          { xPercent: -dir * amp },
          {
            xPercent: dir * amp,
            ease: 'none',
            scrollTrigger: {
              trigger: '.brands-marquee',
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.8
            }
          }
        );
      });
    }

    // --- #10 FOOTER ANIMATIONS ---
    const footer = document.querySelector('.ag-footer');
    if (footer) {
      const footerHeading = footer.querySelector('.contact-bar__heading');
      if (footerHeading) {
        const lines = wrapLinesPreservingNodes(footerHeading);
        if (lines.length) {
          gsap.fromTo(
            lines,
            { yPercent: 112, opacity: 0 },
            {
              yPercent: 0,
              opacity: 1,
              duration: 0.9 * durScale,
              stagger: 0.08,
              ease: EASE_MASK,
              scrollTrigger: {
                trigger: footer,
                start: 'top 92%',
                toggleActions: 'play none none reverse'
              }
            }
          );
        }
      }

      const footerSeq = footer.querySelectorAll(
        '.contact-bar__eyebrow, .contact-bar__desc, .contact-chip, .contact-bar__actions > *, .ag-footer__copy, .ag-footer__links .nav-link'
      );
      if (footerSeq.length) {
        gsap.fromTo(
          footerSeq,
          { y: 18 * dist, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.68 * durScale,
            stagger: 0.055,
            ease: EASE_LIFT,
            scrollTrigger: {
              trigger: footer,
              start: 'top 94%',
              toggleActions: 'play none none reverse'
            }
          }
        );
      }
    }
  }

  mm.add('(min-width: 1024px)', () => {
    buildCoreAnimations({ isDesktop: true, isTablet: false, isMobile: false });
  });

  mm.add('(min-width: 768px) and (max-width: 1023px)', () => {
    buildCoreAnimations({ isDesktop: false, isTablet: true, isMobile: false });
  });

  mm.add('(max-width: 767px)', () => {
    buildCoreAnimations({ isDesktop: false, isTablet: false, isMobile: true });
  });

  /* ----------------------------------------------------------
     7. Dynamic Layout Sync Hooks (Accordion, Gallery Filters,
        Resize, Font Ready)
     ---------------------------------------------------------- */
  document.querySelectorAll('.accordion__trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.setTimeout(() => ScrollTrigger.refresh(), 120);
      window.setTimeout(() => ScrollTrigger.refresh(), 480);
    });
  });

  document.querySelectorAll('.gallery-filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.requestAnimationFrame(() => {
        const visibleCards = Array.from(document.querySelectorAll('.gallery-card:not([hidden])'));
        visibleCards.forEach((card, i) => {
          const wrap = card.querySelector('.nzn-img-wrap');
          const img = card.querySelector('.gallery-card__media img');
          const metaParts = card.querySelectorAll('.gallery-card__top, .gallery-card__title, .gallery-card__sub');
          gsap.fromTo(
            card,
            { y: 18, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.48, delay: Math.min(i * 0.035, 0.28), ease: EASE_LIFT, overwrite: 'auto' }
          );
          if (wrap) gsap.set(wrap, { clipPath: 'inset(0% 0% 0% 0%)' });
          if (img) gsap.set(img, { scale: 1 });
          if (metaParts.length) gsap.set(metaParts, { y: 0, opacity: 1 });
        });
        window.setTimeout(() => ScrollTrigger.refresh(), 80);
      });
    });
  });

  // Keyboard 'M' shortcut to mute/unmute active reel cleanly without visible buttons
  const reelsStageEl = document.getElementById('reels-stage');
  if (reelsStageEl) {
    reelsStageEl.addEventListener('keydown', (e) => {
      if (e.key === 'm' || e.key === 'M') {
        const activeMute = reelsStageEl.querySelector('.reel-card.is-active .reel-ctrl-mute');
        if (activeMute) activeMute.click();
      }
    });
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 180);
  }, { passive: true });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      ScrollTrigger.refresh();
    });
  }

  window.addEventListener('load', () => {
    ScrollTrigger.refresh();
  });

  // React cleanly if user toggles reduced motion preference mid-session
  if (typeof reducedMotion.addEventListener === 'function') {
    reducedMotion.addEventListener('change', (ev) => {
      if (ev.matches) {
        if (lenis) lenis.destroy();
        ScrollTrigger.getAll().forEach((st) => st.kill());
        gsap.globalTimeline.clear();
        document.documentElement.classList.remove('has-nzn-motion');
      }
    });
  }
})();
