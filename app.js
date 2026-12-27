(() => {
  /* ----------------------------------------------------------
     1. Smooth Scroll-Driven Frame Sequence Canvas
     ---------------------------------------------------------- */
  const FRAME_COUNT = 96;
  const FRAME_PATH = (index) =>
    `frames/ezgif-frame-${String(index + 1).padStart(3, '0')}.jpg`;
  const CONCURRENCY = 6;
  const SMOOTH_SPEED = 10;
  const FOCUS_Y = 0.5;
  const SETTLE_EPSILON = 0.001;

  const canvas = document.getElementById('sequence');
  const ctx = canvas.getContext('2d', { alpha: false });
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const frames = new Array(FRAME_COUNT);
  const loaded = new Uint8Array(FRAME_COUNT);

  let width = 0;
  let height = 0;
  let dpr = 1;
  let targetFrame = 0;
  let currentFrame = 0;
  let lastDrawnIndex = -1;
  let rafId = 0;
  let lastTime = 0;

  function getScrollProgress() {
    const doc = document.documentElement;
    const maxScroll = doc.scrollHeight - window.innerHeight;
    if (maxScroll <= 0) return 0;
    const y = window.scrollY || doc.scrollTop || 0;
    return Math.min(1, Math.max(0, y / maxScroll));
  }

  function findNearestLoaded(index) {
    if (loaded[index]) return index;
    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      const forward = index + offset;
      if (forward < FRAME_COUNT && loaded[forward]) return forward;
      const backward = index - offset;
      if (backward >= 0 && loaded[backward]) return backward;
    }
    return -1;
  }

  function drawFrame(index, force = false) {
    const frameIndex = findNearestLoaded(index);
    if (frameIndex === -1) return;
    if (!force && frameIndex === lastDrawnIndex) return;

    const img = frames[frameIndex];
    if (!img || !img.naturalWidth || !img.naturalHeight) return;

    const imgAspect = img.naturalWidth / img.naturalHeight;
    const viewAspect = width / height;

    let drawWidth;
    let drawHeight;
    let drawX;
    let drawY;

    if (viewAspect > imgAspect) {
      drawWidth = width;
      drawHeight = width / imgAspect;
      drawX = 0;
      drawY = (height - drawHeight) * FOCUS_Y;
    } else {
      const focusX = viewAspect < 1.0 ? 0.67 : 0.58;
      drawHeight = height;
      drawWidth = height * imgAspect;
      drawX = (width - drawWidth) * focusX;
      drawY = 0;
    }

    ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);
    lastDrawnIndex = frameIndex;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width || window.innerWidth);
    height = Math.max(1, rect.height || window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    const nextWidth = Math.round(width * dpr);
    const nextHeight = Math.round(height * dpr);

    if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
      canvas.width = nextWidth;
      canvas.height = nextHeight;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    targetFrame = getScrollProgress() * (FRAME_COUNT - 1);
    drawFrame(Math.round(currentFrame), true);
  }

  function tick(now) {
    rafId = 0;
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
    lastTime = now;

    if (reducedMotionQuery.matches) {
      currentFrame = targetFrame;
    } else {
      const factor = 1 - Math.exp(-SMOOTH_SPEED * dt);
      currentFrame += (targetFrame - currentFrame) * factor;
    }

    if (Math.abs(targetFrame - currentFrame) < SETTLE_EPSILON) {
      currentFrame = targetFrame;
    }

    drawFrame(Math.round(currentFrame));

    if (currentFrame !== targetFrame) {
      rafId = requestAnimationFrame(tick);
    } else {
      lastTime = 0;
    }
  }

  function scheduleRender() {
    if (!rafId) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function updateScrollTarget() {
    targetFrame = getScrollProgress() * (FRAME_COUNT - 1);
    scheduleRender();
  }

  function buildLoadOrder() {
    const order = [];
    const added = new Uint8Array(FRAME_COUNT);
    const strides = [16, 8, 4, 2, 1];

    const push = (idx) => {
      if (idx >= 0 && idx < FRAME_COUNT && !added[idx]) {
        added[idx] = 1;
        order.push(idx);
      }
    };

    push(0);
    push(FRAME_COUNT - 1);
    for (const stride of strides) {
      for (let i = 0; i < FRAME_COUNT; i += stride) {
        push(i);
      }
    }
    return order;
  }

  function loadFrame(index) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      if (index === 0) {
        img.fetchPriority = 'high';
      }
      frames[index] = img;

      const finish = () => {
        loaded[index] = 1;
        const targetIdx = Math.round(currentFrame);
        if (
          lastDrawnIndex === -1 ||
          index === targetIdx ||
          Math.abs(index - targetIdx) < Math.abs(lastDrawnIndex - targetIdx)
        ) {
          drawFrame(targetIdx, true);
        }
        resolve();
      };

      img.addEventListener(
        'load',
        () => {
          if (typeof img.decode === 'function') {
            img.decode().then(finish, finish);
          } else {
            finish();
          }
        },
        { once: true }
      );

      img.addEventListener('error', () => resolve(), { once: true });
      img.src = FRAME_PATH(index);
    });
  }

  function preloadAll() {
    const queue = buildLoadOrder();
    let cursor = 0;

    const next = () => {
      if (cursor >= queue.length) return;
      const idx = queue[cursor++];
      loadFrame(idx).then(next);
    };

    loadFrame(queue[cursor++]).then(() => {
      for (let i = 0; i < CONCURRENCY; i++) {
        next();
      }
    });
  }

  targetFrame = getScrollProgress() * (FRAME_COUNT - 1);
  currentFrame = targetFrame;

  resize();
  preloadAll();

  window.addEventListener('scroll', updateScrollTarget, { passive: true });
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('orientationchange', resize, { passive: true });

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      updateScrollTarget();
    });
    ro.observe(document.documentElement);
  }

  if (typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener('change', () => {
      if (reducedMotionQuery.matches) {
        currentFrame = targetFrame;
        drawFrame(Math.round(currentFrame), true);
      }
    });
  }

  /* ----------------------------------------------------------
     2. Hero Highlights Carousel
     ---------------------------------------------------------- */
  const recognitionSlides = [
    {
      title: 'Current Role',
      text: 'Graphic Designer Executive at Catchy Corner Studio (Present), designing digital & brand visuals.'
    },
    {
      title: 'eCommerce Focus',
      text: 'Amazon PDPs, A+ Content / EBC, product listing images, lifestyle creatives & conversion-led design.'
    },
    {
      title: 'AI Visualization',
      text: 'Leveraging AI-assisted creative tools to develop realistic, engaging & premium product visuals.'
    }
  ];

  const recTitle = document.getElementById('recognition-title');
  const recText = document.getElementById('recognition-text');
  const recPrev = document.getElementById('rec-prev');
  const recNext = document.getElementById('rec-next');
  let recIndex = 0;

  function setRecognitionSlide(nextIndex) {
    recIndex = (nextIndex + recognitionSlides.length) % recognitionSlides.length;
    const slide = recognitionSlides[recIndex];
    if (recTitle) recTitle.textContent = slide.title;
    if (recText) recText.textContent = slide.text;
  }

  if (recPrev) {
    recPrev.addEventListener('click', () => setRecognitionSlide(recIndex - 1));
  }
  if (recNext) {
    recNext.addEventListener('click', () => setRecognitionSlide(recIndex + 1));
  }

  /* ----------------------------------------------------------
     3. Experience & Capabilities Accordion ([02] open by default)
     ---------------------------------------------------------- */
  const accordionItems = Array.from(document.querySelectorAll('.accordion__item'));

  accordionItems.forEach((item) => {
    const trigger = item.querySelector('.accordion__trigger');
    if (!trigger) return;

    trigger.addEventListener('click', () => {
      const isOpen = item.getAttribute('data-open') === 'true';

      accordionItems.forEach((other) => {
        const otherTrigger = other.querySelector('.accordion__trigger');
        const nextState = other === item ? !isOpen : false;
        other.setAttribute('data-open', String(nextState));
        if (otherTrigger) {
          otherTrigger.setAttribute('aria-expanded', String(nextState));
        }
      });

      setTimeout(updateScrollTarget, 60);
      setTimeout(updateScrollTarget, 450);
    });
  });

  /* ----------------------------------------------------------
     4. Career Snapshot Cards Controls
     ---------------------------------------------------------- */
  const statCards = Array.from(document.querySelectorAll('.stat-card'));
  const statPrev = document.getElementById('stat-prev');
  const statNext = document.getElementById('stat-next');
  let activeStat = -1;

  function setActiveStat(idx) {
    if (!statCards.length) return;
    activeStat = (idx + statCards.length) % statCards.length;
    statCards.forEach((card, i) => {
      card.setAttribute('data-active', String(i === activeStat));
    });
  }

  if (statPrev) {
    statPrev.addEventListener('click', () => {
      setActiveStat(activeStat === -1 ? statCards.length - 1 : activeStat - 1);
    });
  }
  if (statNext) {
    statNext.addEventListener('click', () => {
      setActiveStat(activeStat === -1 ? 0 : activeStat + 1);
    });
  }

  /* ----------------------------------------------------------
     5. Software Expertise Circular Ring Gauges & Column Chart
     ---------------------------------------------------------- */
  const skills = [
    { icon: 'logos/tools/photoshop.svg', name: 'Photoshop', desc: 'Product Compositing & Visual Manipulation', level: 92 },
    { icon: 'logos/tools/illustrator.svg', name: 'Illustrator', desc: 'Graphic Systems & Vector Design', level: 86 },
    { icon: 'logos/tools/indesign.svg', name: 'InDesign', desc: 'Structured Layouts & Information Design', level: 82 },
    { icon: 'logos/tools/premiere-pro.svg', name: 'Premiere Pro', desc: 'Video Editing & Content Execution', level: 78 },
    { icon: 'logos/tools/after-effects.svg', name: 'After Effects', desc: 'Motion Graphics & Animation', level: 75 }
  ];

  const skillsContainer = document.getElementById('skills-meters');
  if (skillsContainer) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const radius = 25;
    const circumference = 2 * Math.PI * radius;
    const frag = document.createDocumentFragment();

    skillsContainer.classList.add('skills-gauges');

    skills.forEach((skill, idx) => {
      const card = document.createElement('div');
      card.className = 'skill-gauge';

      const ring = document.createElement('div');
      ring.className = 'skill-gauge__ring';
      ring.setAttribute('role', 'img');
      ring.setAttribute('aria-label', `${skill.name} — ${skill.desc}`);

      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('class', 'skill-gauge__svg');
      svg.setAttribute('viewBox', '0 0 64 64');
      svg.setAttribute('aria-hidden', 'true');

      const dial = document.createElementNS(svgNS, 'circle');
      dial.setAttribute('class', 'skill-gauge__dial');
      dial.setAttribute('cx', '32');
      dial.setAttribute('cy', '32');
      dial.setAttribute('r', '30');

      const track = document.createElementNS(svgNS, 'circle');
      track.setAttribute('class', 'skill-gauge__track');
      track.setAttribute('cx', '32');
      track.setAttribute('cy', '32');
      track.setAttribute('r', String(radius));

      const arc = document.createElementNS(svgNS, 'circle');
      arc.setAttribute('class', 'skill-gauge__arc');
      arc.setAttribute('cx', '32');
      arc.setAttribute('cy', '32');
      arc.setAttribute('r', String(radius));
      arc.style.setProperty('--ring-circ', circumference.toFixed(2));
      arc.style.setProperty('--ring-offset', (circumference * (1 - skill.level / 100)).toFixed(2));
      arc.style.setProperty('--ring-delay', `${idx * 90}ms`);

      svg.appendChild(dial);
      svg.appendChild(track);
      svg.appendChild(arc);

      const logo = document.createElement('img');
      logo.className = 'skill-gauge__logo';
      logo.src = skill.icon;
      logo.alt = '';
      logo.setAttribute('aria-hidden', 'true');
      logo.decoding = 'async';

      ring.appendChild(svg);
      ring.appendChild(logo);

      const info = document.createElement('div');
      info.className = 'skill-gauge__info';

      const name = document.createElement('span');
      name.className = 'skill-gauge__name';
      name.textContent = skill.name;

      const desc = document.createElement('p');
      desc.className = 'skill-gauge__desc';
      desc.textContent = skill.desc;

      info.appendChild(name);
      info.appendChild(desc);

      card.appendChild(ring);
      card.appendChild(info);
      frag.appendChild(card);
    });

    skillsContainer.appendChild(frag);
  }

  const columnChart = document.getElementById('campaign-bars');
  if (columnChart) {
    // 3 bars per tool (Ps, Ai, Id, Pr, Ae) reflecting PDF expertise bars
    const bars = [
      { h: 74, accent: true },
      { h: 92, accent: true },
      { h: 86, accent: false },
      { h: 68, accent: true },
      { h: 86, accent: true },
      { h: 76, accent: false },
      { h: 62, accent: true },
      { h: 82, accent: true },
      { h: 72, accent: false },
      { h: 58, accent: true },
      { h: 78, accent: true },
      { h: 66, accent: false },
      { h: 54, accent: true },
      { h: 75, accent: true },
      { h: 62, accent: false }
    ];

    const frag = document.createDocumentFragment();
    bars.forEach((barData, idx) => {
      const bar = document.createElement('span');
      bar.style.setProperty('--bar-h', `${barData.h}%`);
      bar.style.setProperty('--bar-delay', `${idx * 28}ms`);
      if (barData.accent) {
        bar.className = 'is-accent';
      }
      frag.appendChild(bar);
    });
    columnChart.appendChild(frag);
  }

  const scopeCards = Array.from(document.querySelectorAll('.scope-card'));
  function revealScopeCards() {
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    scopeCards.forEach((card) => {
      if (card.classList.contains('is-visible')) return;
      const rect = card.getBoundingClientRect();
      if (rect.top < vh * 0.98 && rect.bottom > -40) {
        card.classList.add('is-visible');
      }
    });
  }
  if (scopeCards.length) {
    if (reducedMotionQuery.matches) {
      scopeCards.forEach((card) => card.classList.add('is-visible'));
    } else {
      revealScopeCards();
      window.addEventListener('scroll', revealScopeCards, { passive: true });
      window.addEventListener('resize', revealScopeCards, { passive: true });
      if (typeof IntersectionObserver === 'function') {
        const observer = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
              }
            });
          },
          { threshold: 0.01 }
        );
        scopeCards.forEach((card) => observer.observe(card));
      }
    }
  }

  /* ----------------------------------------------------------
     6. Work Page Category Filter
     ---------------------------------------------------------- */
  const filterButtons = Array.from(document.querySelectorAll('.filter-pill'));
  const workCards = Array.from(document.querySelectorAll('.work-card'));

  if (filterButtons.length && workCards.length) {
    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const filter = btn.getAttribute('data-filter') || 'all';

        filterButtons.forEach((other) => {
          const active = other === btn;
          other.classList.toggle('is-active', active);
          other.setAttribute('aria-pressed', String(active));
        });

        workCards.forEach((card) => {
          const cats = (card.getAttribute('data-category') || '').split(/\s+/).filter(Boolean);
          const match = filter === 'all' || cats.includes(filter);
          card.hidden = !match;
        });

        updateScrollTarget();
      });
    });
  }

  /* ----------------------------------------------------------
     6B. Categorized Portfolio Gallery & Lightbox (work.html)
     ---------------------------------------------------------- */
  const galleryFilterBtns = Array.from(document.querySelectorAll('.gallery-filter-pill'));
  const galleryCards = Array.from(document.querySelectorAll('.gallery-card'));
  const lightbox = document.getElementById('work-lightbox');

  if (galleryFilterBtns.length && galleryCards.length) {
    // Compute exact live counts for each category tab
    galleryFilterBtns.forEach((btn) => {
      const f = btn.getAttribute('data-gallery-filter') || 'all';
      const countEl = btn.querySelector('.gf-count');
      if (!countEl) return;
      const count = f === 'all'
        ? galleryCards.length
        : galleryCards.filter((c) => (c.getAttribute('data-gallery-cat') || '').split(/\s+/).includes(f)).length;
      countEl.textContent = `(${count})`;
    });

    galleryFilterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const filter = btn.getAttribute('data-gallery-filter') || 'all';

        galleryFilterBtns.forEach((other) => {
          const active = other === btn;
          other.classList.toggle('is-active', active);
          other.setAttribute('aria-pressed', String(active));
        });

        galleryCards.forEach((card) => {
          const cats = (card.getAttribute('data-gallery-cat') || '').split(/\s+/).filter(Boolean);
          card.hidden = !(filter === 'all' || cats.includes(filter));
        });

        updateScrollTarget();
      });
    });

    if (lightbox && typeof lightbox.showModal === 'function') {
      const lbImg = document.getElementById('lightbox-img');
      const lbTitle = document.getElementById('lightbox-title');
      const lbCat = document.getElementById('lightbox-cat');
      const lbDesc = document.getElementById('lightbox-desc');
      const lbCounter = document.getElementById('lightbox-counter');
      const lbClose = document.getElementById('lightbox-close');
      const lbPrev = document.getElementById('lightbox-prev');
      const lbNext = document.getElementById('lightbox-next');

      let visibleCards = [];
      let currentIdx = 0;

      const renderLightbox = (idx) => {
        if (!visibleCards.length) return;
        currentIdx = (idx + visibleCards.length) % visibleCards.length;
        const card = visibleCards[currentIdx];
        const img = card.querySelector('img');
        if (lbImg && img) {
          lbImg.src = img.currentSrc || img.src;
          lbImg.alt = img.alt || '';
        }
        if (lbTitle) lbTitle.textContent = card.getAttribute('data-title') || '';
        if (lbCat) lbCat.textContent = card.getAttribute('data-cat-label') || '';
        if (lbDesc) lbDesc.textContent = card.getAttribute('data-desc') || '';
        if (lbCounter) {
          const n = String(currentIdx + 1).padStart(2, '0');
          const t = String(visibleCards.length).padStart(2, '0');
          lbCounter.textContent = `${n} / ${t}`;
        }
      };

      galleryCards.forEach((card) => {
        card.addEventListener('click', () => {
          visibleCards = galleryCards.filter((c) => !c.hidden);
          const idx = visibleCards.indexOf(card);
          renderLightbox(idx >= 0 ? idx : 0);
          lightbox.showModal();
        });
      });

      if (lbClose) lbClose.addEventListener('click', () => lightbox.close());
      if (lbPrev) lbPrev.addEventListener('click', () => renderLightbox(currentIdx - 1));
      if (lbNext) lbNext.addEventListener('click', () => renderLightbox(currentIdx + 1));

      lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox) lightbox.close();
      });

      lightbox.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') renderLightbox(currentIdx - 1);
        if (e.key === 'ArrowRight') renderLightbox(currentIdx + 1);
      });
    }
  }

  /* ----------------------------------------------------------
     6C. Cascading Vertical Video Reels Carousel (work.html)
     ---------------------------------------------------------- */
  const reelsStage = document.getElementById('reels-stage');
  const reelCards = Array.from(document.querySelectorAll('.reel-card'));

  if (reelsStage && reelCards.length) {
    const reelsPrev = document.getElementById('reels-prev');
    const reelsNext = document.getElementById('reels-next');
    const reelsCounter = document.getElementById('reels-counter');
    const reelsDotsWrap = document.getElementById('reels-dots');

    const total = reelCards.length;
    let activeIdx = 0;
    let globalMuted = true;
    let userPaused = reducedMotionQuery.matches;
    let inViewport = false;
    const dotBtns = [];

    if (reelsDotsWrap) {
      reelCards.forEach((_, idx) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'reels-dot';
        dot.setAttribute('aria-label', `Show video ${idx + 1}`);
        dot.addEventListener('click', () => goToReel(idx));
        reelsDotsWrap.appendChild(dot);
        dotBtns.push(dot);
      });
    }

    function shortestOffset(idx, active, len) {
      let diff = idx - active;
      while (diff > len / 2) diff -= len;
      while (diff < -len / 2) diff += len;
      return diff;
    }

    function syncReelPlayback() {
      reelCards.forEach((card, idx) => {
        const isCenter = idx === activeIdx;
        const driveId = card.getAttribute('data-drive-id');
        const embedSlot = card.querySelector('.reel-card__embed-slot');

        if (card.classList.contains('reel-card--embed') && driveId && embedSlot) {
          if (isCenter && inViewport) {
            if (!embedSlot.querySelector('iframe')) {
              const iframe = document.createElement('iframe');
              iframe.className = 'reel-card__iframe';
              iframe.src = `https://drive.google.com/file/d/${driveId}/preview`;
              iframe.allow = 'autoplay; encrypted-media; fullscreen';
              iframe.allowFullscreen = true;
              iframe.title = card.getAttribute('data-title') || `Video ${idx + 1}`;
              embedSlot.appendChild(iframe);
            }
            card.classList.add('has-iframe');
          } else {
            if (embedSlot.firstChild) {
              embedSlot.innerHTML = '';
            }
            card.classList.remove('has-iframe');
          }
          return;
        }

        const video = card.querySelector('video');
        const playBtn = card.querySelector('.reel-ctrl-play');
        const muteBtn = card.querySelector('.reel-ctrl-mute');
        if (!video) return;

        video.muted = globalMuted;
        card.classList.toggle('is-muted', globalMuted);
        if (muteBtn) muteBtn.setAttribute('aria-label', globalMuted ? 'Unmute video' : 'Mute video');

        if (isCenter && inViewport && !userPaused) {
          card.classList.remove('is-paused');
          if (playBtn) playBtn.setAttribute('aria-label', 'Pause video');
          const p = video.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else {
          video.pause();
          card.classList.toggle('is-paused', isCenter && userPaused);
          if (playBtn) playBtn.setAttribute('aria-label', isCenter && userPaused ? 'Play video' : 'Pause video');
        }
      });
    }

    function layoutReels() {
      reelCards.forEach((card, idx) => {
        const offset = shortestOffset(idx, activeIdx, total);
        const abs = Math.abs(offset);
        card.setAttribute('data-offset', abs <= 3 ? String(offset) : 'hidden');
        card.classList.toggle('is-active', offset === 0);
        card.setAttribute('aria-hidden', abs > 3 ? 'true' : 'false');

        // Preload center + immediate neighbors so switching slides feels instant
        const v = card.querySelector('video');
        if (v) {
          v.preload = abs <= 1 ? 'auto' : 'metadata';
        }
      });

      if (reelsCounter) {
        const n = String(activeIdx + 1).padStart(2, '0');
        const t = String(total).padStart(2, '0');
        reelsCounter.textContent = `${n} / ${t}`;
      }

      dotBtns.forEach((dot, idx) => {
        dot.classList.toggle('is-active', idx === activeIdx);
        dot.setAttribute('aria-current', idx === activeIdx ? 'true' : 'false');
      });

      syncReelPlayback();
    }

    function goToReel(nextIdx) {
      activeIdx = ((nextIdx % total) + total) % total;
      userPaused = false;
      layoutReels();
    }

    if (reelsPrev) reelsPrev.addEventListener('click', () => goToReel(activeIdx - 1));
    if (reelsNext) reelsNext.addEventListener('click', () => goToReel(activeIdx + 1));

    reelCards.forEach((card, idx) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.reel-ctrl-btn')) return;
        if (idx !== activeIdx) {
          goToReel(idx);
        } else {
          userPaused = !userPaused;
          syncReelPlayback();
        }
      });

      const playBtn = card.querySelector('.reel-ctrl-play');
      const muteBtn = card.querySelector('.reel-ctrl-mute');

      if (playBtn) {
        playBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (idx !== activeIdx) {
            goToReel(idx);
            return;
          }
          userPaused = !userPaused;
          syncReelPlayback();
        });
      }

      if (muteBtn) {
        muteBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          globalMuted = !globalMuted;
          syncReelPlayback();
        });
      }
    });

    reelsStage.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') goToReel(activeIdx - 1);
      if (e.key === 'ArrowRight') goToReel(activeIdx + 1);
    });

    // Touch / drag swipe support
    let dragStartX = null;
    reelsStage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragStartX = e.clientX;
    });
    reelsStage.addEventListener('pointerup', (e) => {
      if (dragStartX === null) return;
      const dx = e.clientX - dragStartX;
      dragStartX = null;
      if (Math.abs(dx) > 48) {
        goToReel(dx < 0 ? activeIdx + 1 : activeIdx - 1);
      }
    });

    // Pause active video when scrolled off-screen
    if (typeof IntersectionObserver === 'function') {
      const reelObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            inViewport = entry.isIntersecting;
            syncReelPlayback();
          });
        },
        { threshold: 0.25 }
      );
      reelObserver.observe(reelsStage);
    } else {
      inViewport = true;
    }

    layoutReels();
  }

  /* ----------------------------------------------------------
     7. ShinyText Effect (vanilla port of ShinyText.tsx)
     Supports: speed, color, shine, spread, yoyo, pause-on-hover,
               direction ('left' | 'right'), delay, disabled
     ---------------------------------------------------------- */
  const shinyNodes = Array.from(document.querySelectorAll('[data-shiny]'));
  if (shinyNodes.length && !reducedMotionQuery.matches) {
    const instances = shinyNodes.map((el) => {
      const speed = parseFloat(el.getAttribute('data-shiny-speed')) || 2;
      const delay = parseFloat(el.getAttribute('data-shiny-delay')) || 0;
      const spread = parseFloat(el.getAttribute('data-shiny-spread')) || 120;
      const color = el.getAttribute('data-shiny-color') || '#b5b5b5';
      const shineColor = el.getAttribute('data-shiny-shine') || '#ffffff';
      const yoyo = el.getAttribute('data-shiny-yoyo') === 'true';
      const pauseOnHover = el.getAttribute('data-shiny-pause-on-hover') === 'true';
      const direction = el.getAttribute('data-shiny-direction') === 'right' ? -1 : 1;
      const disabled = el.getAttribute('data-shiny-disabled') === 'true';

      el.classList.add('shiny-text');
      el.style.setProperty('--shiny-spread', `${spread}deg`);
      el.style.setProperty('--shiny-color', color);
      el.style.setProperty('--shiny-shine', shineColor);

      const inst = {
        el,
        animationDuration: Math.max(100, speed * 1000),
        delayDuration: Math.max(0, delay * 1000),
        yoyo,
        direction,
        disabled,
        paused: false,
        visible: true,
        elapsed: 0,
        lastTime: null
      };

      if (pauseOnHover) {
        el.addEventListener('mouseenter', () => {
          inst.paused = true;
          inst.lastTime = null;
        });
        el.addEventListener('mouseleave', () => {
          inst.paused = false;
        });
      }

      return inst;
    });

    if (typeof IntersectionObserver === 'function') {
      const shinyObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const match = instances.find((item) => item.el === entry.target);
            if (!match) return;
            match.visible = entry.isIntersecting;
            if (!match.visible) match.lastTime = null;
          });
        },
        { rootMargin: '80px 0px' }
      );
      instances.forEach((inst) => shinyObserver.observe(inst.el));
    }

    let shinyRafId = 0;
    function stepShiny(time) {
      shinyRafId = requestAnimationFrame(stepShiny);
      if (reducedMotionQuery.matches) return;

      for (let i = 0; i < instances.length; i++) {
        const inst = instances[i];
        if (inst.disabled || inst.paused || !inst.visible) {
          inst.lastTime = null;
          continue;
        }

        if (inst.lastTime === null) {
          inst.lastTime = time;
          continue;
        }

        const delta = Math.min(100, time - inst.lastTime);
        inst.lastTime = time;
        inst.elapsed += delta;

        const cycleDuration = inst.animationDuration + inst.delayDuration;
        let p = 0;

        if (inst.yoyo) {
          const fullCycle = cycleDuration * 2;
          const cycleTime = inst.elapsed % fullCycle;
          if (cycleTime < inst.animationDuration) {
            const raw = (cycleTime / inst.animationDuration) * 100;
            p = inst.direction === 1 ? raw : 100 - raw;
          } else if (cycleTime < cycleDuration) {
            p = inst.direction === 1 ? 100 : 0;
          } else if (cycleTime < cycleDuration + inst.animationDuration) {
            const rev = cycleTime - cycleDuration;
            const raw = 100 - (rev / inst.animationDuration) * 100;
            p = inst.direction === 1 ? raw : 100 - raw;
          } else {
            p = inst.direction === 1 ? 0 : 100;
          }
        } else {
          const cycleTime = inst.elapsed % cycleDuration;
          if (cycleTime < inst.animationDuration) {
            const raw = (cycleTime / inst.animationDuration) * 100;
            p = inst.direction === 1 ? raw : 100 - raw;
          } else {
            p = inst.direction === 1 ? 100 : 0;
          }
        }

        inst.el.style.backgroundPosition = `${150 - p * 2}% center`;
      }
    }

    shinyRafId = requestAnimationFrame(stepShiny);
    if (typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', () => {
        if (reducedMotionQuery.matches && shinyRafId) {
          cancelAnimationFrame(shinyRafId);
          shinyRafId = 0;
        } else if (!reducedMotionQuery.matches && !shinyRafId) {
          shinyRafId = requestAnimationFrame(stepShiny);
        }
      });
    }
  }

  /* ----------------------------------------------------------
     8. Agencia Scroll Reveals (0.8s cubic-bezier(0.2,0.8,0.2,1))
        - clip-path mask reveal on major headings
        - fade-up on decorative background text
        - staggered fade-right on Hero bottom services list
     ---------------------------------------------------------- */
  const heroServices = Array.from(document.querySelectorAll('.hero-services li'));
  if (heroServices.length) {
    if (reducedMotionQuery.matches) {
      heroServices.forEach((li) => li.classList.add('is-revealed'));
    } else {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          heroServices.forEach((li) => li.classList.add('is-revealed'));
        });
      });
    }
  }

  const revealTargets = Array.from(document.querySelectorAll('[data-reveal]'));
  function checkReveals() {
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    revealTargets.forEach((el) => {
      if (el.classList.contains('is-revealed')) return;
      // Measure parent section for clipped mask headings so clip-path: inset(0 100% 0 0) never blocks detection
      const anchor = el.getAttribute('data-reveal') === 'mask' ? (el.closest('section') || el.parentElement || el) : el;
      const rect = anchor.getBoundingClientRect();
      if (rect.top < vh * 0.96 && rect.bottom > -40) {
        el.classList.add('is-revealed');
      }
    });
  }

  if (revealTargets.length) {
    if (reducedMotionQuery.matches) {
      revealTargets.forEach((el) => el.classList.add('is-revealed'));
    } else {
      checkReveals();
      setTimeout(checkReveals, 80);
      window.addEventListener('scroll', checkReveals, { passive: true });
      window.addEventListener('resize', checkReveals, { passive: true });
      if (typeof IntersectionObserver === 'function') {
        const revealObserver = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                const sectionReveals = entry.target.querySelectorAll('[data-reveal]');
                sectionReveals.forEach((child) => child.classList.add('is-revealed'));
                revealObserver.unobserve(entry.target);
              }
            });
          },
          { threshold: 0.01 }
        );
        const sections = new Set(revealTargets.map((el) => el.closest('section')).filter(Boolean));
        sections.forEach((sec) => revealObserver.observe(sec));
      }
    }
  }

  /* ----------------------------------------------------------
     9. GlowingEdgeCard (vanilla port of GlowingEdgeCard.tsx)
        Pointer-reactive colored glowing mesh edges on dark
        glass cards across index.html, work.html, and about.html
     ---------------------------------------------------------- */
  const glowCardSelectors = [
    '.recognition',
    '.hero__stats',
    '.phil-card',
    '.accordion__copy',
    '.stat-card--glass',
    '.scope-card',
    '.philosophy__copy-col',
    '.work-card',
    '.approach-card',
    '.strength-card',
    '.timeline-card',
    '.about-bio',
    '.about-contact-card',
    '.deliverable-row'
  ];

  const glowCards = Array.from(document.querySelectorAll(glowCardSelectors.join(',')));

  if (glowCards.length && !reducedMotionQuery.matches) {
    const clampVal = (v, min = 0, max = 100) => Math.min(Math.max(v, min), max);
    const roundVal = (v, p = 3) => parseFloat(v.toFixed(p));

    const angleFromPointer = (dx, dy) => {
      if (dx === 0 && dy === 0) return 0;
      let deg = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
      if (deg < 0) deg += 360;
      return deg;
    };

    const closenessToEdge = (rect, x, y) => {
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const dx = x - cx;
      const dy = y - cy;
      const kx = dx !== 0 ? cx / Math.abs(dx) : Infinity;
      const ky = dy !== 0 ? cy / Math.abs(dy) : Infinity;
      return clampVal(1 / Math.min(kx, ky), 0, 1);
    };

    glowCards.forEach((card) => {
      card.classList.add('glow-edge-card');

      // Avoid double-injecting layers
      if (!card.querySelector('.ge-mesh-border')) {
        const meshBorder = document.createElement('div');
        meshBorder.className = 'ge-layer ge-mesh-border';
        meshBorder.setAttribute('aria-hidden', 'true');

        const meshBg = document.createElement('div');
        meshBg.className = 'ge-layer ge-mesh-bg';
        meshBg.setAttribute('aria-hidden', 'true');

        const glow = document.createElement('div');
        glow.className = 'ge-layer ge-glow';
        glow.setAttribute('aria-hidden', 'true');

        card.appendChild(meshBorder);
        card.appendChild(meshBg);
        card.appendChild(glow);
      }

      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const perX = clampVal((100 / rect.width) * px);
        const perY = clampVal((100 / rect.height) * py);
        const dx = px - rect.width / 2;
        const dy = py - rect.height / 2;
        const edge = closenessToEdge(rect, px, py);
        const angle = angleFromPointer(dx, dy);

        card.style.setProperty('--pointer-x', `${roundVal(perX)}%`);
        card.style.setProperty('--pointer-y', `${roundVal(perY)}%`);
        card.style.setProperty('--pointer-deg', `${roundVal(angle)}deg`);
        card.style.setProperty('--pointer-d', `${roundVal(edge * 100)}`);

        if (card.classList.contains('is-animating')) {
          card.classList.remove('is-animating');
        }
      });
    });

    // Subtle intro sweep on the first hero/featured card so visitors discover the effect
    const introCard = glowCards[0];
    if (introCard) {
      setTimeout(() => {
        introCard.classList.add('is-animating');
        const angleStart = 110;
        const angleEnd = 465;
        const startTime = performance.now();
        introCard.style.setProperty('--pointer-deg', `${angleStart}deg`);

        const stepIntro = (now) => {
          if (!introCard.classList.contains('is-animating')) return;
          const elapsed = now - startTime;

          if (elapsed > 300 && elapsed < 900) {
            const t = (elapsed - 300) / 600;
            const ease = 1 - Math.pow(1 - t, 3);
            introCard.style.setProperty('--pointer-d', `${roundVal(ease * 100)}`);
          }
          if (elapsed > 300 && elapsed < 1800) {
            const t = (elapsed - 300) / 1500;
            const ease = t * t * t;
            const deg = (angleEnd - angleStart) * (ease * 0.5) + angleStart;
            introCard.style.setProperty('--pointer-deg', `${roundVal(deg)}deg`);
          }
          if (elapsed >= 1800 && elapsed < 3900) {
            const t = (elapsed - 1800) / 2100;
            const ease = 1 - Math.pow(1 - t, 3);
            const deg = (angleEnd - angleStart) * (0.5 + ease * 0.5) + angleStart;
            introCard.style.setProperty('--pointer-deg', `${roundVal(deg)}deg`);
          }
          if (elapsed > 2900 && elapsed < 4300) {
            const t = (elapsed - 2900) / 1400;
            const ease = t * t * t;
            introCard.style.setProperty('--pointer-d', `${roundVal((1 - ease) * 100)}`);
          }

          if (elapsed < 4300) {
            requestAnimationFrame(stepIntro);
          } else {
            introCard.classList.remove('is-animating');
            introCard.style.setProperty('--pointer-d', '0');
          }
        };

        requestAnimationFrame(stepIntro);
      }, 600);
    }
  }

  /* ----------------------------------------------------------
     10. Hide Fixed Nav Logo On Scroll (prevents text overlap)
     ---------------------------------------------------------- */
  const agNav = document.querySelector('.ag-nav');
  if (agNav) {
    const syncNavScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      agNav.classList.toggle('is-scrolled', y > 60);
    };
    syncNavScroll();
    window.addEventListener('scroll', syncNavScroll, { passive: true });
  }
})();
