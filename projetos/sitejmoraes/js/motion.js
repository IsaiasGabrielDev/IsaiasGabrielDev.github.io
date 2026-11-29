(() => {
  // A escala continua disponível sem GSAP e com movimento reduzido.
  const portal = document.querySelector('#portal');
  const displays = [...(portal?.querySelectorAll('.portal-display') ?? [])];
  const scaleDisplays = () => {
    const widths = displays.map((display) => display.clientWidth);
    displays.forEach((display, index) => display.style.setProperty('--portal-scale', widths[index] / 1440));
  };
  if (displays.length) {
    scaleDisplays();
    if (window.ResizeObserver) {
      const displayObserver = new ResizeObserver(scaleDisplays);
      displays.forEach((display) => displayObserver.observe(display));
      addEventListener('pagehide', () => displayObserver.disconnect(), { once: true });
      addEventListener('pageshow', (event) => { if (event.persisted) displays.forEach((display) => displayObserver.observe(display)); });
    } else {
      addEventListener('resize', scaleDisplays, { passive: true });
    }
  }

  const failOpen = () => {
    document.documentElement.classList.add('motion-fallback');
    document.documentElement.classList.remove('motion', 'motion-ready');
    document.querySelector('.doors')?.classList.add('doors--complete');
  };
  document.querySelectorAll('main details').forEach(detail => {
    detail.addEventListener('toggle', () => {
      // A altura nativa termina antes de recalcular as posições das seções.
      if (detail.matches('.about__more') && CSS.supports('interpolate-size', 'allow-keywords') &&
          !matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      window.ScrollTrigger?.refresh();
    });
    detail.addEventListener('transitionend', event => {
      if (event.target === detail && event.propertyName === 'height') window.ScrollTrigger?.refresh();
    });
  });

  if (!window.gsap || !window.ScrollTrigger || !window.SplitText) { failOpen(); return; }

  const gsap = window.gsap;
  gsap.registerPlugin(window.ScrollTrigger, window.SplitText);

  const mm = gsap.matchMedia();
  let numbersCounted = false;
  let evidenceRevealed = false;
  let boatDone = false;
  let routeDone = false;
  const revealedCards = new WeakSet();
  // Bboxes da tinta medidas no PNG; a capa usa a mesma imagem e escala da metade.
  // Só clip-path muda: sem medir layout durante scroll, sem mover a textura do papel.
  const typePaper = (paper) => {
    const lines = [...paper.querySelectorAll('.paper__cover')].map((element) => ({
      element, box: element.dataset.box.split(',').map(Number), length: Number(element.dataset.chars), previous: -1
    }));
    const state = { chars: 0 };
    const total = lines.reduce((sum, line) => sum + line.length, 0);
    const render = () => {
      let remaining = Math.floor(state.chars);
      lines.forEach((line) => {
        const chars = Math.max(0, Math.min(line.length, remaining));
        if (chars !== line.previous) {
          const [x0, y0, x1, y1] = line.box;
          const left = x0 + (x1 - x0) * chars / line.length;
          line.element.style.clipPath = 'inset(' + y0 + '% ' + (100 - x1) + '% ' + (100 - y1) + '% ' + left + '%)';
          line.previous = chars;
        }
        remaining -= line.length;
      });
    };
    render();
    paper.classList.add('paper--reveal');
    return { state, total, render, restore: () => {
      paper.classList.remove('paper--reveal');
      lines.forEach(({ element }) => element.style.removeProperty('clip-path'));
    } };
  };
  // espera as fontes: o SplitText medido antes da Figtree carregar deixava palavras do título borradas fora do lugar ao voltar/recarregar
  // Deixa passar uma pintura antes de aplicar opacity ao h1, mesmo com fontes em cache.
  (document.fonts?.ready ?? Promise.resolve())
    .then(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    .then(() => mm.add({
    motion: "(prefers-reduced-motion: no-preference)",
    tall: "(min-height: 560px)",
    desktop: "(min-width: 761px)",
    portrait: "(orientation: portrait)"
  }, (context) => {
    const { motion, tall, desktop, portrait } = context.conditions;
    const hero = document.querySelector(".hero");
    // o motion-gate.js pode ter ligado a classe na primeira pintura
    if (!motion || !tall || (!desktop && !portrait) || !hero?.querySelector(".doors")) {
      document.documentElement.classList.remove("motion");
      return;
    }
    document.documentElement.classList.add("motion");
    hero.querySelector(".doors").classList.remove("doors--complete");

    let split;
    try { split = SplitText.create(hero.querySelector('h1'), { type: 'words', tag: 'span' }); }
    catch { failOpen(); return; }
    const heroPaper = typePaper(hero.querySelector(".doors__paper"));
    const finalContent = [...hero.querySelectorAll('.hero__body > .reveal')];
    const actions = hero.querySelector('.hero__actions');
    const messages = [...hero.querySelectorAll('.hero__message')];
    // Defer + fontes prontas: o h1 já participou da primeira pintura antes deste set.
    gsap.set(finalContent, { opacity: 0 });
    gsap.set(messages, { opacity: 0, y: 12 });
    const syncActions = () => { actions.inert = Number(gsap.getProperty(actions, 'opacity')) < 0.99; };
    syncActions();

    // Carta náutica independente do scrub. Todas as instâncias nascem uma vez por contexto.
    const chart = gsap.timeline({ repeat: -1, paused: true });
    const routeReveals = [...hero.querySelectorAll('.doors__route-reveal')];
    hero.querySelectorAll('.doors__route').forEach((route, index) => {
      const at = (index % 3) * 3;
      const reveal = routeReveals[index];
      chart.fromTo(route, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: 9, ease: 'none' }, at)
        .fromTo(reveal, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: 6, ease: 'sine.inOut' }, at)
        .fromTo(route, { opacity: 0 }, { opacity: 0.12, duration: 2, ease: 'sine.inOut' }, at)
        .to(route, { opacity: 0, duration: 3, ease: 'sine.inOut' }, at + 6);
    });
    const gridDrift = gsap.to(hero.querySelectorAll('.doors__grid'), {
      x: 6, y: -4, opacity: 0.09, duration: 7.5, repeat: -1, yoyo: true, ease: 'sine.inOut', paused: true
    });
    const hint = gsap.to(hero.querySelector('.doors__hint svg'), {
      y: 12, duration: 0.9, repeat: -1, yoyo: true, ease: 'sine.inOut', paused: true
    });
    let heroVisible = false;
    let hintStopped = scrollY > 0;
    const syncLoops = () => {
      const running = heroVisible && !document.hidden && scene.progress() < 0.38;
      [chart, gridDrift].forEach((loop) => loop.paused(!running));
      hint.paused(!running || hintStopped);
    };
    const stopHint = () => {
      if (scrollY <= 0) return;
      hintStopped = true;
      hint.pause();
    };
    const scene = gsap.timeline({
      defaults: { ease: "none" },
      onUpdate: () => { syncActions(); syncLoops(); },
      scrollTrigger: {
        id: 'hero-scene',
        trigger: hero,
        start: "top top",
        end: desktop ? "+=150%" : "+=100%",
        pin: true,
        scrub: 0.6,
        invalidateOnRefresh: true
      }
    });

    const heroObserver = new IntersectionObserver(([entry]) => { heroVisible = entry.isIntersecting; syncLoops(); });
    heroObserver.observe(hero);
    document.addEventListener('visibilitychange', syncLoops);
    addEventListener('scroll', stopHint, { passive: true });
    // Quem clica nas portas fechadas quer avançar: o clique rola até o título (scroll suave do CSS).
    const openDoors = (event) => {
      if (scene.progress() >= 0.15 || event.target.closest('a, button, input, select, textarea, label')) return;
      scrollTo({ top: scene.scrollTrigger.labelToScroll('hold') });
    };
    hero.addEventListener('click', openDoors);

    // Timeline normalizada em 1: folha 0–15, portas 15–40, ponte 40–55,
    // título/CTA 55–80 e pausa nítida 80–100%.
    scene.addLabel('typing', 0).addLabel('doors', 0.15).addLabel('messages', 0.40)
      .addLabel('title', 0.55).addLabel('hold', 0.80);
    scene.to(heroPaper.state, { chars: heroPaper.total, duration: 0.15, onUpdate: heroPaper.render }, 0)
      .to('.doors__label--maquina', { opacity: 0, x: -8, duration: 0.10 }, 0.05)
      .to('.doors__label--ipad, .doors__hint', { opacity: 0, x: 8, duration: 0.10 }, 0.05)
      .to('.doors__lede', { opacity: 0, y: -8, duration: 0.10 }, 0.05)
      .to('.doors__panel--left', { xPercent: -100, duration: 0.25 }, 'doors')
      .to('.doors__panel--right', { xPercent: 100, duration: 0.25 }, 'doors');
    hero.querySelectorAll('.doors__half').forEach((half, index) => {
      const direction = index ? 1 : -1;
      scene.to(half, { x: () => direction * (hero.clientWidth / 2 + half.offsetWidth * (desktop ? -0.18 : 0.1)),
        rotation: direction * 4, duration: 0.25 }, 'doors');
    });
    scene.to(messages, { opacity: 1, y: 0, duration: 0.025 }, 'messages')
      .to(messages, { opacity: 0, y: 12, duration: 0.025 }, 0.525)
      .to(finalContent, { opacity: 1, duration: 0.12, ease: 'power2.out' }, 'title')
      .from(split.words, { y: 12, opacity: 0, stagger: { amount: 0.08 }, duration: 0.17,
        ease: 'power2.out' }, 'title')
      .to({}, { duration: 0.20 }, 'hold');
    const countNodes = [];
    const evidence = document.querySelector('#numeros');
    if (evidence && !evidenceRevealed) {
      // Saltos além da seção entregam imediatamente os valores reais do HTML.
      const hashTarget = document.getElementById(location.hash.slice(1));
      const skipped = evidence.getBoundingClientRect().bottom <= 0 ||
        (hashTarget && (evidence.compareDocumentPosition(hashTarget) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (skipped) {
        evidenceRevealed = true;
      } else {
        const items = [...evidence.querySelectorAll('.numbers__item')];
        const timeline = gsap.timeline({ paused: true,
          defaults: { duration: 0.8, ease: 'power3.out' },
          onStart: () => { evidenceRevealed = true; }
        });
        timeline.addLabel('entrada', 0).addLabel('convite', 0.8 + (items.length - 1) * 0.15)
          .from(evidence.querySelector('h2'), { autoAlpha: 0, y: 16 }, 'entrada')
          .from(evidence.querySelector('.numbers__period-text'), { autoAlpha: 0, y: 12 }, 'entrada')
          .from(items, { autoAlpha: 0, y: 24, stagger: 0.15 }, 'entrada')
          .from(evidence.querySelector('.numbers__opening'), { scaleX: 0, duration: 0.3 }, 'entrada')
          .from(evidence.querySelectorAll('.numbers__divider'), { scaleY: 0,
            transformOrigin: 'center top', duration: 0.3, stagger: 0.15 }, 'entrada')
          .from(evidence.querySelector('.numbers__rule'), { scaleX: 0, duration: 0.45 }, 'entrada')
          .fromTo(evidence.querySelectorAll('.numbers__mark'), { opacity: 0.24 }, { opacity: 1,
            duration: 0.2, stagger: { grid: [8, 8], from: 'start', amount: 1.8 } }, 'entrada')
          .from(evidence.querySelector('.numbers__actions'), { autoAlpha: 0, y: 12,
            duration: 0.45 }, 'convite');

        // O bilhão usa só a entrada: "999 milhões" excede sua largura final.
        // Cada parte numérica reserva sua largura; prefixos e unidades ficam imóveis.
        evidence.querySelectorAll('.numbers__item:not(.numbers__item--cif) .numbers__value').forEach((wrapper) => {
          const final = wrapper.querySelector('.numbers__final').textContent;
          const number = final.match(/[\d.]+(?:,\d+)?/);
          if (!number) return;
          const value = Number(number[0].replaceAll('.', '').replace(',', '.'));
          const decimals = number[0].includes(',') ? number[0].split(',')[1].length : 0;
          const format = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
          const copy = document.createElement('span');
          copy.className = 'numbers__count';
          const digits = document.createElement('span');
          digits.className = 'numbers__digits';
          const reserved = document.createElement('span');
          reserved.className = 'numbers__digits-final';
          reserved.textContent = number[0];
          const count = document.createElement('span');
          count.className = 'numbers__digits-count';
          digits.append(reserved, count);
          copy.append(final.slice(0, number.index), digits, final.slice(number.index + number[0].length));
          wrapper.append(copy);
          wrapper.classList.add('numbers__value--counting');
          countNodes.push(wrapper);
          const tally = { value: 0 };
          const render = () => { count.textContent = format.format(tally.value); };
          render();
          timeline.to(tally, { value, duration: 2.5, ease: 'power3.out', onUpdate: render }, 'entrada');
        });
        const finish = () => { evidenceRevealed = true; timeline.progress(1).pause(); };
        ScrollTrigger.create({
          id: 'numeros-evidencia', trigger: evidence, start: 'top 75%', once: true,
          animation: timeline,
          onEnter: () => { if (evidence.getBoundingClientRect().bottom <= 0) finish(); },
          onLeave: finish
        });
      }
    }

    const route = document.querySelector('section#rota');
    const steps = route ? [...route.querySelectorAll('.route__steps > li')] : [];
    let restoreRoute = () => {};
    if (route && !routeDone) {
      const target = document.getElementById(location.hash.slice(1));
      const skipped = route.getBoundingClientRect().bottom <= 0 ||
        (target && (route.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (skipped) routeDone = true;
      else {
        const path = route.querySelector('.route__path');
        const arrow = route.querySelector('.route__arrow');
        const markers = [...route.querySelectorAll('.route__marker')];
        const badges = markers.map(marker => marker.querySelector('.route__active'));
        const mapVisible = path && arrow && getComputedStyle(route.querySelector('.route__map')).display !== 'none';
        const timeline = gsap.timeline({ paused: true, onStart: () => { routeDone = true; } });
        if (mapVisible) {
          const original = arrow.getAttribute('transform');
          const length = path.getTotalLength();
          // SVG geometry only, measured once. Uneven path segments need distance thresholds.
          const samples = Array.from({ length: 1001 }, (_, i) => path.getPointAtLength(length * i / 1000));
          const thresholds = markers.map(marker => {
            const { e: x, f: y } = marker.transform.baseVal.consolidate().matrix;
            let nearest = 0, distance = Infinity;
            samples.forEach((point, i) => {
              const d = (point.x - x) ** 2 + (point.y - y) ** 2;
              if (d < distance) { distance = d; nearest = i; }
            });
            return nearest / 1000;
          });
          const state = { progress: 0 };
          let reached = -1;
          const render = () => {
            const distance = state.progress * length;
            const point = path.getPointAtLength(distance);
            const before = path.getPointAtLength(Math.max(0, distance - 1));
            const after = path.getPointAtLength(Math.min(length, distance + 1));
            const angle = Math.atan2(after.y - before.y, after.x - before.x) * 180 / Math.PI;
            arrow.setAttribute('transform', `translate(${point.x} ${point.y}) rotate(${angle})`);
            const next = thresholds.filter(threshold => state.progress >= threshold).length;
            if (next === reached) return;
            reached = next;
            steps.forEach((step, i) => gsap.set(step, { opacity: i < reached ? 1 : 0.38 }));
            badges.forEach((badge, i) => gsap.set(badge, { opacity: i < reached ? 1 : 0 }));
          };
          render();
          timeline.to(state, { progress: 1, duration: desktop ? 4 : 2.5, ease: 'power1.inOut', onUpdate: render });
          restoreRoute = () => arrow.setAttribute('transform', original);
        } else {
          timeline.from(steps, { opacity: 0, y: 12, duration: 0.5, stagger: 0.12, ease: 'power2.out' });
        }
        const finish = () => { routeDone = true; timeline.progress(1).pause(); };
        ScrollTrigger.create({ id: 'rota-auto', trigger: route, start: 'top 65%', once: true,
          animation: timeline, onLeave: finish });
      }
    }

    const about = document.querySelector("section#empresa");
    const paper = about?.querySelector(".about__paper");
    const aboutPaper = desktop && paper ? typePaper(paper) : null;
    const counts = about ? [...about.querySelectorAll(".about__count")] : [];
    const finalNumbers = counts.map((element) => element.textContent);
    if (aboutPaper) {
      gsap.to(aboutPaper.state, {
        chars: aboutPaper.total,
        ease: "none",
        onUpdate: aboutPaper.render,
        // presa à própria folha: a seção é longa (blocos de Política, Missão...) e com "bottom" a datilografia terminava com a máquina já fora da tela
        scrollTrigger: {
          trigger: paper,
          start: "top 85%",
          end: "top 30%",
          scrub: 0.6
        }
      });
    }
    if (counts.length && !numbersCounted) {
      const progress = { value: 0 };
      const format = new Intl.NumberFormat("pt-BR");
      counts.forEach((element) => { element.textContent = "0"; });
      gsap.to(progress, {
        value: 1,
        duration: 1.2,
        ease: "power1.out",
        onStart: () => { numbersCounted = true; },
        onUpdate: () => counts.forEach((element) => {
          element.textContent = format.format(Math.round(Number(element.dataset.count) * progress.value));
        }),
        scrollTrigger: { trigger: about, start: "top 80%", once: true }
      });
    }

    // Four desktop scenes; buttons remain local shortcuts.
    let restorePortal = () => {};
    if (desktop && portal) {
      const figures = [...portal.querySelectorAll('.portal-scene')];
      const links = [...portal.querySelectorAll('[data-portal-scene]')];
      const arrows = [...portal.querySelectorAll('.portal__nav .fx-arrow')];
      const choices = [...portal.querySelectorAll('.portal-choice')];
      portal.classList.add('portal--motion');
      choices.forEach(choice => { choice.open = true; });
      const counters = [...portal.querySelectorAll('[data-portal-count]')];
      const finalCounters = counters.map(element => element.textContent);
      const graphNodes = [...portal.querySelectorAll('.ge-node:not(.ge-node-central)')];
      // Read all geometry before the timelines write transforms or SVG styles.
      const origins = graphNodes.map(node => ({
        x: node.parentElement.clientWidth / 2 - node.offsetLeft,
        y: node.parentElement.clientHeight / 2 - node.offsetTop
      }));
      const edges = [...portal.querySelectorAll('.ge-edge-path')];
      const lengths = edges.map(edge => edge.getTotalLength());
      const svgState = [...edges, portal.querySelector('.donut-reveal')].map(element => ({
        element, transform: element.getAttribute('transform'), origin: element.getAttribute('data-svg-origin')
      }));
      const animations = figures.map(() => gsap.timeline({ paused: true,
        defaults: { ease: 'power2.out', immediateRender: true } }));
      portal.querySelectorAll('.tl-track').forEach(track => {
        animations[0].fromTo(track.querySelectorAll('.tl-node, .tl-line'),
          { opacity: 0.22 }, { opacity: 1, stagger: { amount: 0.65 }, duration: 0.12 }, 0.08);
      });
      animations[1].fromTo(portal.querySelectorAll('.report-check i'),
        { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, stagger: { amount: 0.5 }, duration: 0.1 }, 0.12)
        .fromTo(portal.querySelector('.sheet-fill'), { scaleX: 0 }, { scaleX: 1, duration: 0.65 }, 0.2);
      // Preserve the dotted alert links: fade them instead of replacing their dash pattern.
      edges.forEach((edge, i) => edge.classList.contains('fam-analise')
        ? animations[2].fromTo(edge, { opacity: 0 }, { opacity: 1, duration: 0.45 }, 0.08 + i * 0.012)
        : animations[2].fromTo(edge,
          { strokeDasharray: `${lengths[i]} ${lengths[i]}`, strokeDashoffset: lengths[i] },
          { strokeDashoffset: 0, duration: 0.45 }, 0.08 + i * 0.012));
      animations[2].fromTo(portal.querySelector('.ge-node-central'),
        { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1, duration: 0.12 }, 0.04);
      graphNodes.forEach((node, i) => animations[2].fromTo(node,
        { opacity: 0, scale: 0.85, x: origins[i].x, y: origins[i].y },
        { opacity: 1, scale: 1, x: 0, y: 0, duration: 0.3, ease: 'power3.out' }, 0.12 + i * 0.025));
      const tally = { progress: 0 };
      const formats = counters.map(element => {
        const value = Number(element.dataset.portalCount);
        const decimals = Number(element.dataset.portalDecimals ?? (Number.isInteger(value) ? 0 : 1));
        return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      });
      const renderCounters = () => counters.forEach((element, i) => {
        // Figure spaces have the same advance as the tabular digits, keeping units still.
        element.textContent = formats[i].format(Number(element.dataset.portalCount) * tally.progress)
          .padStart(finalCounters[i].length, '\u2007');
      });
      animations[3].fromTo(tally, { progress: 0 },
        { progress: 1, duration: 0.65, ease: 'power3.out', onUpdate: renderCounters }, 0.12)
        .fromTo(portal.querySelector('.donut-reveal'), { strokeDashoffset: 100 },
          { strokeDashoffset: 0, duration: 0.65 }, 0.12)
        .fromTo(portal.querySelectorAll('.bar-stack'), { scaleY: 0 },
          { scaleY: 1, duration: 0.5, stagger: { amount: 0.15 } }, 0.12);
      animations.forEach(animation => animation.duration(1).progress(1).pause());
      const reset = new Set();
      const resetHidden = index => {
        if (reset.has(index)) return;
        animations[index].pause(0, true);
        if (index === 3) renderCounters();
        reset.add(index);
      };
      let active = -1;
      const show = (index, play = true, force = false) => {
        if (active === index && !force) return;
        // The outgoing scene can still be visible during the scrub crossfade.
        if (active >= 0) animations[active].progress(1).pause();
        active = index;
        figures.forEach((figure, i) => {
          gsap.set(figure, { opacity: i === index ? 1 : 0, xPercent: 0, scale: 1 });
          figure.setAttribute('aria-hidden', i === index ? 'false' : 'true');
          figure.inert = i !== index;
          links[i].setAttribute('aria-pressed', String(i === index));
        });
        arrows.forEach(arrow => {
          const target = index + Number(arrow.dataset.step);
          arrow.disabled = target < 0 || target >= figures.length;
        });
        reset.delete(index);
        if (play) animations[index].restart();
        else animations[index].progress(1).pause();
      };
      // Troca de cena como a troca de apps do iPhone: a atual sai pela esquerda, a próxima entra pela direita,
      // com um vão de 6% entre elas e as duas encolhendo até 92% no meio do caminho. k: 0 → 1 (saindo → entrando).
      const GAP = 106;
      const slide = (from, to, k, dir = 1) => {
        const dip = 1 - 0.08 * Math.sin(Math.PI * k);
        gsap.set(figures[from], { opacity: k < 1 ? 1 : 0, xPercent: -dir * GAP * k, scale: dip });
        gsap.set(figures[to], { opacity: 1, xPercent: dir * GAP * (1 - k), scale: dip });
      };
      const slideTo = (from, index) => {
        const dir = index > from ? 1 : -1, state = { k: 0 };
        gsap.to(state, { k: 1, duration: 0.6, ease: 'power3.inOut', overwrite: true,
          onUpdate: () => slide(from, index, state.k, dir) });
      };
      // Four quarters: short slide, then a stationary reading interval.
      const blend = { progress: 0 };
      const preview = gsap.timeline({ defaults: { ease: 'none' },
        scrollTrigger: { id: 'portal-preview', trigger: portal, start: 'top top',
          end: '+=200%', pin: true, pinType: 'transform', anticipatePin: 1, scrub: 0.6 }
      });
      const render = () => {
        const position = blend.progress * figures.length;
        const index = Math.min(figures.length - 1, Math.floor(position));
        show(index);
        const k = index === 0 ? 1 : Math.min(1, (position - index) / 0.16);
        figures.forEach((figure, i) => {
          const visible = i === index || (i === index - 1 && k < 1);
          if (i !== index && visible && reset.has(i)) {
            animations[i].progress(1).pause();
            reset.delete(i);
          }
          if (!visible) { gsap.set(figure, { opacity: 0, xPercent: 0, scale: 1 }); if (i !== index) resetHidden(i); }
        });
        if (index > 0) slide(index - 1, index, k);
      };
      preview.to(blend, { progress: 1, duration: 1, onUpdate: render });
      show(0, false);
      figures.forEach((figure, i) => { if (i !== active) resetHidden(i); });
      const entrance = ScrollTrigger.create({ trigger: portal, start: 'top 85%',
        onEnter: () => { if (active === 0) { reset.delete(0); animations[0].restart(); } }
      });
      const go = index => {
        // Finish a pending scrub before applying the explicit local selection.
        preview.scrollTrigger.getTween()?.progress(1);
        const from = active;
        show(index, true, true);
        // Leva a rolagem ao trecho da cena escolhida (depois do deslize dela); sem isso o próximo scroll desfaz o clique.
        const st = preview.scrollTrigger;
        if (st.isActive) {
          scrollTo({ top: st.start + (st.end - st.start) * (index + 0.2) / figures.length, behavior: 'instant' });
          ScrollTrigger.update();
          st.getTween()?.progress(1);
        }
        figures.forEach((figure, i) => { if (i !== active && i !== from) resetHidden(i); });
        if (from >= 0 && from !== index) slideTo(from, index);
      };
      const navigate = event => go(Number(event.currentTarget.dataset.portalScene));
      const step = event => go(Math.min(figures.length - 1, Math.max(0, active + Number(event.currentTarget.dataset.step))));
      links.forEach(link => link.addEventListener('click', navigate));
      arrows.forEach(arrow => arrow.addEventListener('click', step));

      // Notebook 3D (laptop3d.js lê estas variáveis): chegada presa ao scroll até o pin começar (o: 1 → 0;
      // a tampa abre na segunda metade), giro base -20° → -10°, flutuação ligada com 35% da seção visível.
      const scenes = portal.querySelector('.portal__scenes');
      const arrival = { o: 1 };
      const renderArrival = () => {
        const o = arrival.o;
        scenes.style.setProperty('--pt-o', o);
        scenes.style.setProperty('--pt-r', o < 0.5 ? 2 * o * o : 1 - Math.pow(-2 * o + 2, 2) / 2);
        scenes.style.setProperty('--pt-s', Math.sin(Math.PI * o));
      };
      const arrivalTween = gsap.to(arrival, { o: 0, ease: 'none', onUpdate: renderArrival,
        scrollTrigger: { trigger: portal, start: 'top bottom', end: 'top top', scrub: 1 } });
      renderArrival();
      const yaw = gsap.fromTo(scenes, { '--pt-ry': -20 }, { '--pt-ry': -10, ease: 'power1.inOut',
        scrollTrigger: { trigger: portal, start: 'top bottom', end: 'top top', scrub: 0.5 } });
      const liveObserver = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio >= 0.35) portal.classList.add('portal--live');
        else if (entry.intersectionRatio === 0) portal.classList.remove('portal--live');
      }, { threshold: [0, 0.35] });
      liveObserver.observe(portal);
      const stopArrival = () => {
        liveObserver.disconnect(); arrivalTween.scrollTrigger?.kill(); arrivalTween.kill(); yaw.scrollTrigger?.kill(); yaw.kill();
        portal.classList.remove('portal--live');
        ['--pt-o', '--pt-r', '--pt-s', '--pt-ry'].forEach(name => scenes.style.removeProperty(name));
      };
      restorePortal = () => {
        stopArrival();
        entrance.kill();
        preview.scrollTrigger?.kill();
        preview.kill();
        animations.forEach(animation => animation.kill());
        gsap.set(portal.querySelectorAll('.tl-node, .tl-line, .report-check i, .sheet-fill, .ge-node, .ge-edge-path, .donut-reveal, .bar-stack'),
          { clearProps: 'transform,transformOrigin,opacity,strokeDasharray,strokeDashoffset' });
        gsap.set(figures, { clearProps: 'opacity,transform' });
        // CSSPlugin can recreate an SVG origin while clearing transforms.
        svgState.forEach(({ element, transform, origin }) => {
          element.style.removeProperty('transform-origin');
          if (transform === null) element.removeAttribute('transform');
          else element.setAttribute('transform', transform);
          if (origin === null) element.removeAttribute('data-svg-origin');
          else element.setAttribute('data-svg-origin', origin);
        });
        counters.forEach((element, i) => { element.textContent = finalCounters[i]; });
        portal.classList.remove('portal--motion');
        choices.forEach(choice => { choice.open = false; });
        figures.forEach(figure => { figure.removeAttribute('aria-hidden'); figure.inert = false; });
        links.forEach(link => { link.removeAttribute('aria-pressed'); link.removeEventListener('click', navigate); });
        arrows.forEach(arrow => { arrow.disabled = false; arrow.removeEventListener('click', step); });
      };
    }

    const testimonials = document.querySelector('#depoimentos');
    let restoreTestimonials = () => {};
    if (testimonials) {
      let stopJump = () => {};
      const boat = testimonials.querySelector('.testimonials__boat');
      const water = testimonials.querySelector('.testimonials__water');
      const grid = testimonials.querySelector('.testimonials__grid');
      const cards = [...testimonials.querySelectorAll('.testimonial')];
      const target = document.getElementById(location.hash.slice(1));
      const skipped = testimonials.getBoundingClientRect().bottom <= 0 ||
        (target && (testimonials.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (skipped) { boatDone = true; cards.forEach(card => revealedCards.add(card)); }
      if (!boatDone) {
        let width, boatWidth;
        const position = { progress: 0 };
        const measure = () => { width = water.clientWidth; boatWidth = boat.offsetWidth; };
        const render = () => {
          const x = -boatWidth + (width + boatWidth) * position.progress;
          gsap.set(boat, { x });
          // Ponta direita do casco a 99,5% do recorte; ondas não definem a proa.
          if (desktop) {
            const bow = Math.max(0, Math.min(width, x + boatWidth * 0.995));
            gsap.set(grid, { clipPath: 'inset(0 ' + (100 - bow / width * 100) + '% 0 0)' });
          }
        };
        testimonials.classList.add('testimonials--sailing');
        measure(); render();
        const finish = () => {
          boatDone = true;
          gsap.set(boat, { opacity: 0 });
          gsap.set(grid, { clipPath: 'inset(0 0% 0 0)' });
          testimonials.classList.remove('testimonials--sailing');
        };
        const crossing = gsap.to(position, { progress: 1, paused: true,
          // devagar o bastante para perceber a travessia (os depoimentos aparecem atrás da proa)
          duration: desktop ? 3.6 : 2.5, ease: 'power2.inOut', onUpdate: render, onComplete: finish });
        ScrollTrigger.create({ id: 'depoimentos-barco', trigger: testimonials,
          start: 'top 70%', once: true, animation: crossing,
          onRefresh: () => { measure(); if (!boatDone) render(); },
          onLeave: () => { crossing.progress(1).pause(); finish(); }
        });
        // O contato pode parar antes do fim da seção em uma janela alta.
        // O destino da âncora, além da geometria, conclui a travessia nesse salto.
        const finishOnJump = () => {
          const destination = document.getElementById(location.hash.slice(1));
          if (!destination || !(testimonials.compareDocumentPosition(destination) & Node.DOCUMENT_POSITION_FOLLOWING)) return;
          crossing.progress(1).pause();
          finish();
          gsap.killTweensOf(cards);
          gsap.set(cards, { opacity: 1, y: 0 });
          cards.forEach(card => revealedCards.add(card));
        };
        addEventListener('hashchange', finishOnJump);
        stopJump = () => removeEventListener('hashchange', finishOnJump);
      }
      if (!desktop) cards.forEach(card => {
        if (revealedCards.has(card) || card.getBoundingClientRect().bottom <= 0) return;
        gsap.from(card, { opacity: 0, y: 10, duration: 0.4, ease: 'power2.out',
          scrollTrigger: { trigger: card, start: 'top 90%', once: true,
            onEnter: () => revealedCards.add(card) } });
      });
      restoreTestimonials = () => {
        stopJump();
        testimonials.classList.remove('testimonials--sailing');
      };
    }

    // WhatsApp: o celular repete o movimento de prichard.hu (fórmula no landing.css).
    // Flutuação liga com 35% visível e zera quando sai da tela; o giro base acompanha o scroll.
    let waObserver;
    const wa = document.querySelector('#whatsapp');
    if (wa) {
      const phone = wa.querySelector('.phone');
      waObserver = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio >= 0.35) wa.classList.add('wa--live');
        else if (entry.intersectionRatio === 0) wa.classList.remove('wa--live');
      }, { threshold: [0, 0.35] });
      waObserver.observe(wa);
      gsap.fromTo(phone, { '--ry': '-26deg', '--rx': '-8deg' }, { '--ry': '-12deg', '--rx': '-4deg', ease: 'power1.inOut',
        scrollTrigger: { trigger: wa, start: 'top bottom', end: 'bottom top', scrub: 0.5 } });
      // chegada: a transição "atmenet" do original de trás para a frente (o: 1 → 0), presa ao scroll como lá
      const arrival = { o: 1 };
      const renderArrival = () => {
        const o = arrival.o;
        phone.style.setProperty('--wa-r', o < 0.5 ? 2 * o * o : 1 - Math.pow(-2 * o + 2, 2) / 2);
        phone.style.setProperty('--wa-s', Math.sin(Math.PI * o));
      };
      gsap.to(arrival, { o: 0, ease: 'none', onUpdate: renderArrival,
        scrollTrigger: { trigger: wa, start: 'top bottom', end: 'top 15%', scrub: 1 } });
      renderArrival();
      if (wa.getBoundingClientRect().bottom > 0) {
        gsap.from(wa.querySelectorAll('.wa__copy > *'), { opacity: 0, y: 24, duration: 0.7, ease: 'power3.out', stagger: 0.12,
          scrollTrigger: { trigger: wa, start: 'top 70%', once: true } });
      }
    }

    // Só os fundos acompanham a chegada; pin, cenas e aparelhos mantêm suas timelines.
    // Saúde → números → serviços ficam em corte reto, a pedido do usuário (sem degradê nem troca de cor).
    const colorSections = [
      ['#portal', '#ffffff', '#03253f'],
      ['#whatsapp', '#03253f', '#021a2e'],
      ['#unidades', '#021a2e', '#0a2a45'],
      ['#acervo', '#0a2a45', '#ecf0f3'],
      ['#depoimentos', '#ecf0f3', '#ffffff'],
      ['footer.footer', '#ffffff', '#03253f']
    ];
    document.documentElement.classList.add('scroll-colors');
    colorSections.forEach(([selector, from, to]) => {
      const section = document.querySelector(selector);
      if (!section) return;
      const spacer = selector === '#portal' ? section.closest('.pin-spacer-portal-preview') : null;
      const scrollTrigger = {
        trigger: spacer || section,
        start: selector === 'footer.footer'
          ? () => Math.min(ScrollTrigger.maxScroll(window) - innerHeight * 0.6,
            section.getBoundingClientRect().top + scrollY - innerHeight * 0.9)
          : 'clamp(top 90%)',
        end: 'clamp(top 30%)', scrub: 0.6
      };
      gsap.fromTo(spacer ? [section, spacer] : section, { '--now': from }, {
        '--now': to, ease: 'none',
        scrollTrigger: { ...scrollTrigger, id: `color-${section.id || 'footer'}` }
      });
      // O acervo é curto: a borda seguinte pode aparecer durante a troca dele.
      const edge = selector === '#portal' ? ['#empresa', '--portal-now']
        : selector === 'footer.footer' ? ['#contato', '--footer-now']
        : selector === '#acervo' ? ['#depoimentos', '--fa'] : null;
      if (edge) {
        gsap.fromTo(edge[0], { [edge[1]]: from }, {
          [edge[1]]: to, ease: 'none', scrollTrigger: { ...scrollTrigger }
        });
      }
    });

    // libera a foto do hero (landing.css segura enquanto as portas não estão prontas)
    document.documentElement.classList.add("motion-ready");

    return () => {
      document.documentElement.classList.remove('scroll-colors');
      heroObserver.disconnect();
      waObserver?.disconnect();
      wa?.classList.remove('wa--live');
      wa?.querySelector('.phone').style.removeProperty('--wa-r');
      wa?.querySelector('.phone').style.removeProperty('--wa-s');
      document.removeEventListener('visibilitychange', syncLoops);
      removeEventListener('scroll', stopHint);
      hero.removeEventListener('click', openDoors);
      [chart, gridDrift, hint].forEach((loop) => loop.kill());
      actions.inert = false;
      document.documentElement.classList.remove("motion-ready");
      // O revert do GSAP não desfaz os recortes escritos pelo render das folhas.
      restorePortal();
      restoreRoute();
      restoreTestimonials();
      countNodes.forEach((wrapper) => {
        wrapper.querySelector('.numbers__count')?.remove();
        wrapper.classList.remove('numbers__value--counting');
      });
      heroPaper.restore();
      aboutPaper?.restore();
      hero.querySelector(".doors").classList.add("doors--complete");
      counts.forEach((element, index) => { element.textContent = finalNumbers[index]; });
      split.revert();
      document.documentElement.classList.remove("motion");
    };
  }));
})();
