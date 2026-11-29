// Revelação ao rolar: uma vez por elemento, desligada com prefers-reduced-motion (o CSS já mostra tudo).
(() => {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("js");

  document.querySelectorAll(".hero .reveal").forEach((el, i) => el.style.setProperty("--i", i));

  const io = new IntersectionObserver((entries) => {
    let n = 0; // grupo que entra junto (cards, selos): 60 ms entre itens, no máximo 4 passos para não ficar lento
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      if (!e.target.closest(".hero")) e.target.style.setProperty("--d", Math.min(n++, 4) * 60 + "ms");
      e.target.classList.add("is-in");
      io.unobserve(e.target);
    }
  }, { rootMargin: "0px 0px -8% 0px" });

  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
})();

// Selos: CSS move a faixa; JS só habilita o movimento e acompanha visibilidade e preferências.
(() => {
  const section = document.querySelector(".seals");
  if (!section || !("IntersectionObserver" in window)) return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const button = section.querySelector(".seals__pause");
  let visible = false, paused = false;
  const sync = () => {
    section.classList.toggle("seals--moving", !motion.matches);
    section.classList.toggle("seals--running", visible && !document.hidden && !paused && !motion.matches);
    button.hidden = motion.matches;
    button.innerHTML = `${paused ? "Continuar" : "Pausar"}<span class="sr-only"> faixa de selos</span>`;
  };
  button.addEventListener("click", () => { paused = !paused; sync(); });
  motion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(section);
  sync();
})();

// Menu mobile: abre em tela cheia; fecha no Esc, ao escolher um link ou ao tocar de novo no botão.
(() => {
  const nav = document.querySelector(".nav");
  const toggle = nav?.querySelector(".nav__toggle");
  if (!toggle) return;
  const links = nav.querySelectorAll(".nav__links a");

  const set = (open) => {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    document.body.style.overflow = open ? "hidden" : "";
    if (open) links[0]?.focus();
  };

  toggle.addEventListener("click", () => set(!nav.classList.contains("is-open")));
  links.forEach((a) => a.addEventListener("click", () => set(false)));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("is-open")) { set(false); toggle.focus(); }
  });
})();

// Vídeos em loop (hero e Setor Saúde): só com movimento permitido e conexão boa; só baixam quando chegam
// perto da tela; pausam fora dela e com a aba oculta. Sem tocar, fica o 1º quadro, que é o fundo em CSS.
(() => {
  const videos = document.querySelectorAll(".hero__video, .media__video");
  if (!videos.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const net = navigator.connection;
  if (net && (net.saveData || /(^|-)2g$/.test(net.effectiveType || ""))) return;

  const visible = new Set();
  const play = (v) => v.play().catch(() => {}); // autoplay bloqueado: fica o 1º quadro, que já está por baixo
  const io = new IntersectionObserver((entries) => entries.forEach(({ target: v, isIntersecting }) => {
    if (isIntersecting && v.preload !== "auto") { v.preload = "auto"; v.load(); }
    isIntersecting ? visible.add(v) : visible.delete(v);
    isIntersecting && !document.hidden ? play(v) : v.pause();
  }), { rootMargin: "300px 0px" });
  videos.forEach((v) => {
    v.addEventListener("playing", () => v.classList.add("is-playing"), { once: true });
    io.observe(v);
  });
  document.addEventListener("visibilitychange", () => videos.forEach((v) => (document.hidden || !visible.has(v) ? v.pause() : play(v))));
})();

// Mapa das unidades em WebGL: continente em malha de pontos, costa pontilhada, rotas com pulsos e as 4 unidades.
// Decorativo (aria-hidden): a informação está nos cards. Sem WebGL o bloco fica oculto; com movimento reduzido, parado.
(() => {
  const box = document.querySelector(".map");
  const canvas = box?.querySelector(".map__gl");
  // opaco e limpo com o azul-noite da seção: com canal alfa, a mistura aditiva multiplicava a
  // opacidade dos pontos por ela mesma e a malha do continente (0,2 → 0,04) sumia
  const gl = canvas?.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // [lat, lon] reais. Costa do norte do ES a Laguna (SC), simplificada.
  const COAST = [[-18.0, -39.6], [-19.0, -39.7], [-19.7, -40.0], [-20.3, -40.3], [-21.6, -41.0], [-22.4, -41.8], [-22.88, -42.02], [-22.93, -42.5], [-22.97, -43.18], [-23.03, -43.6], [-23.0, -44.3], [-23.22, -44.71], [-23.43, -45.07], [-23.62, -45.38], [-23.8, -45.4], [-23.85, -46.14], [-23.99, -46.31], [-24.1, -46.62], [-24.32, -47.0], [-24.7, -47.55], [-25.02, -47.93], [-25.3, -48.1], [-25.55, -48.3], [-25.88, -48.57], [-26.24, -48.6], [-26.6, -48.68], [-26.91, -48.65], [-26.99, -48.63], [-27.15, -48.55], [-27.6, -48.48], [-28.0, -48.62], [-28.5, -48.8], [-29.3, -49.7], [-30.0, -50.2]];
  const LAND = [...COAST, [-30.0, -62], [-15, -62], [-15, -39.2]]; // fecha o continente a oeste e ao norte
  const UNITS = [[-23.50, -46.63], [-23.96, -46.33], [-26.91, -48.66], [-23.007, -47.134], [-19.62, -44.05]]; // SP, Santos, Itajaí, Viracopos, Pedro Leopoldo (MG)
  // rotas: início, ponto de controle (curva), fim, velocidade, tipo (0 mar, 1 ar).
  // Onde a carga entra: portos de Santos e Itajaí (mar) e, pelo ar, Viracopos, Guarulhos e a Alfândega de Belo Horizonte
  // (Aeroporto de Confins, vizinho à filial de Pedro Leopoldo). Guarulhos não tem rótulo: o escritório lá está em avaliação.
  const GRU = [-23.435, -46.473], CNF = [-19.624, -43.972];
  const ROUTES = [
    [[-26.6, -32.0], [-25.0, -42.0], UNITS[1], 0.07, 0],   // vêm do horizonte (borda direita, esmaecida)
    [[-26.4, -38.5], [-26.9, -44.5], UNITS[2], 0.07, 0],   // pelo meio do mar, longe da borda de baixo (que esmaece)
    [[-20.6, -41.2], [-20.9, -45.6], UNITS[3], 0.13, 1],
    [[-18.4, -40.0], [-21.2, -44.4], GRU, 0.11, 1],
    [[-16.6, -39.6], [-17.4, -42.8], CNF, 0.12, 1],
  ];
  // veículos vistos de cima, apontando para +x, sobre a cabeça de cada pulso (navio, avião)
  const ICONS = [
    // porta-contêiner: casco longo com proa afilada (+x), ponte de comando na popa e seis blocos de contêiner iguais
    '<svg viewBox="-18 -5 36 10"><path d="M-16.5-3.4H8.5Q15.5-3.4 17.5 0Q15.5 3.4 8.5 3.4H-16.5Q-17.3 3.4-17.3 2.6V-2.6Q-17.3-3.4-16.5-3.4Z"/>' +
      '<path class="c" d="M-10.6-2.4h2.8v4.8h-2.8zM-7.2-2.4h2.8v4.8h-2.8zM-3.8-2.4h2.8v4.8h-2.8zM-.4-2.4h2.8v4.8h-2.8zM3-2.4h2.8v4.8h-2.8zM6.4-2.4h2.8v4.8h-2.8z"/>' +
      '<path class="b" d="M-15.8-2.6h3.6v5.2h-3.6z"/></svg>',
    '<svg viewBox="-14 -14 28 28"><path d="M12 0c0-1-1-1.6-3-1.6H3L-4-11h-3l3.6 9.4H-9l-2.6-3.4h-2.2L-12 0l-1.8 5h2.2L-9 1.6h5.6L-7 11h3l7-9.4h6C11 1.6 12 1 12 0z"/></svg>',
  ];
  const vehicles = ROUTES.map(([, , , , kind]) => {
    const el = document.createElement("span");
    el.className = `map__vehicle map__vehicle--${["mar", "ar"][kind]}`;
    el.innerHTML = ICONS[kind];
    box?.append(el);
    return el;
  });
  let routeGeo = [];

  const VS = `attribute vec2 pos; attribute float size; attribute vec4 col; attribute vec3 route; attribute float unit;
    uniform vec2 res; uniform float t, dpr, active; varying vec4 vcol;
    void main(){
      vec4 c = col; float s = size;
      if (route.z > 0.5) {
        float behind = fract(t * route.y - route.x);
        float glow = exp(-behind * 9.0);
        c.a = col.a * 0.35 + glow * 0.9; s = size * (1.0 + glow * 1.4);
      }
      if (unit >= 0.0) {
        float on = 1.0 - step(0.5, abs(unit - active));
        float p = 0.5 + 0.5 * sin(t * 2.2 + unit * 1.7);
        s = size * (0.8 + 0.5 * p + on * 0.7); c.a = col.a * (0.5 + 0.5 * p) + on * 0.25;
        c.rgb = mix(c.rgb, vec3(0.91, 0.70, 0.42), on);
      }
      // bordas esmaecidas: malha, costa e rotas somem perto da moldura em vez de cortar reto
      vec2 e2 = min(pos, res - pos); c.a *= smoothstep(0.0, 90.0, min(e2.x, e2.y));
      gl_PointSize = s * dpr; vcol = c;
      gl_Position = vec4(pos / res * 2.0 - 1.0, 0.0, 1.0); gl_Position.y = -gl_Position.y;
    }`;
  const FS = `precision mediump float; varying vec4 vcol;
    void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vcol.rgb, vcol.a * smoothstep(0.5, 0.42, d)); }`;
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // brilho somado, como luz sobre o azul-noite
  const u = (n) => gl.getUniformLocation(prog, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const STRIDE = 11; // pos2 size1 col4 route3 unit1
  [["pos", 2, 0], ["size", 1, 2], ["col", 4, 3], ["route", 3, 7], ["unit", 1, 10]].forEach(([n, k, off]) => {
    const l = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, k, gl.FLOAT, false, STRIDE * 4, off * 4);
  });

  let count = 0;
  const build = () => {
    const W = box.clientWidth, H = box.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); gl.viewport(0, 0, canvas.width, canvas.height);
    // equirretangular com correção de cos(lat): o recorte de latitude cabe na altura, a longitude se estende
    // no celular o quadro é estreito: centraliza nas unidades e aproxima, para os rótulos não se encostarem
    // enquadra as unidades de Pedro Leopoldo (norte) a Itajaí (sul) com folga além da borda esmaecida (90 px no shader)
    const lats = UNITS.map(([lat]) => lat), north = Math.max(...lats), south = Math.min(...lats);
    const wide = W > 760, LAT_C = (north + south) / 2, LON_C = wide ? -46.2 : -46.4, cos = Math.cos(LAT_C * Math.PI / 180);
    const k = Math.min((H - 170) / (north - south), wide ? Infinity : (W - 150) / (4.7 * cos));
    const project = ([lat, lon]) => [W / 2 + (lon - LON_C) * cos * k, H / 2 + (LAT_C - lat) * k];
    const v = [];
    const push = (x, y, size, r, g, b, a, ru = 0, rs = 0, rf = 0, un = -1) => v.push(x, y, size, r, g, b, a, ru, rs, rf, un);

    // continente: malha de pontos dentro do polígono
    const poly = LAND.map(project), step = W > 760 ? 9 : 8;
    const inside = (x, y) => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) if (inside(x, y)) push(x, y, 2.6, 0.75, 0.84, 0.95, 0.2);

    // costa pontilhada
    const coast = COAST.map(project);
    for (let i = 1; i < coast.length; i++) {
      const [x0, y0] = coast[i - 1], [x1, y1] = coast[i], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 3));
      for (let s = 0; s < n; s++) push(x0 + ((x1 - x0) * s) / n, y0 + ((y1 - y0) * s) / n, 2.6, 0.82, 0.9, 1.0, 0.62);
    }

    // rotas (curva quadrática) com pulsos
    routeGeo = [];
    for (const [a, c, b, speed, kind] of ROUTES) {
      const [ax, ay] = project(a), [cx, cy] = project(c), [bx, by] = project(b);
      routeGeo.push({ ax, ay, cx, cy, bx, by, speed, W, H });
      const n = Math.round((Math.hypot(cx - ax, cy - ay) + Math.hypot(bx - cx, by - cy)) / 4);
      const [r, g, bl] = kind === 1 ? [0.91, 0.70, 0.42] : [0.85, 0.92, 1.0];
      for (let s = 0; s <= n; s++) {
        const q = s / n;
        const x = (1 - q) ** 2 * ax + 2 * (1 - q) * q * cx + q * q * bx, y = (1 - q) ** 2 * ay + 2 * (1 - q) * q * cy + q * q * by;
        push(x, y, kind === 2 ? 2.4 : 2.8, r, g, bl, kind === 2 ? 0.55 : 0.7, q, speed, 1);
      }
    }

    // unidades: halo pulsante + núcleo
    UNITS.forEach((p, i) => { const [x, y] = project(p); push(x, y, 26, 1, 1, 1, 0.16, 0, 0, 0, i); push(x, y, 6, 1, 1, 1, 0.95); });

    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    count = v.length / STRIDE;
    gl.uniform2f(u("res"), W, H); gl.uniform1f(u("dpr"), dpr);

    // rótulos HTML sobre o canvas (texto nítido); São Paulo e Viracopos à esquerda para não colidir com Santos
    box.querySelectorAll(".map__label").forEach((el) => {
      const i = +el.dataset.unit, [x, y] = project(UNITS[i]);
      el.style.left = `${x}px`; el.style.top = `${y}px`;
      // no celular Pedro Leopoldo fica perto da borda direita: rótulo à esquerda para não ser cortado
      el.classList.toggle("map__label--left", i === 0 || i === 3 || (i === 4 && !wide));
    });
    box.classList.add("map--ready");
  };

  let active = -1, t = 0, last = performance.now(), visible = false;
  const draw = () => {
    gl.clearColor(10 / 255, 42 / 255, 69 / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT); // --navy
    gl.uniform1f(u("t"), still ? 1.2 : t); gl.uniform1f(u("active"), active);
    gl.drawArrays(gl.POINTS, 0, count);
    // veículos na cabeça do pulso (mesma conta do shader: q = fract(t·velocidade)), virados pela tangente da curva
    const time = still ? 1.2 : t;
    routeGeo.forEach(({ ax, ay, cx, cy, bx, by, speed, W, H }, i) => {
      const q = (time * speed) % 1, p = 1 - q;
      const x = p * p * ax + 2 * p * q * cx + q * q * bx, y = p * p * ay + 2 * p * q * cy + q * q * by;
      const dx = 2 * p * (cx - ax) + 2 * q * (bx - cx), dy = 2 * p * (cy - ay) + 2 * q * (by - cy);
      // some perto das bordas (como as rotas) e ao chegar, para reaparecer no início sem salto
      const edge = Math.min(1, Math.max(0, (Math.min(x, y, W - x, H - y) - 20) / 70));
      const ends = Math.min(1, q / 0.06, (1 - q) / 0.05);
      const el = vehicles[i];
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${Math.atan2(dy, dx)}rad)`;
      el.style.opacity = String(edge * ends);
    });
  };
  const setActive = (i) => {
    active = i;
    box.querySelectorAll(".map__label").forEach((el) => el.classList.toggle("is-active", +el.dataset.unit === i));
    document.querySelectorAll(".card2[data-unit]").forEach((el) => el.classList.toggle("is-active", +el.dataset.unit === i));
    if (still) draw();
  };
  document.querySelectorAll(".card2[data-unit]").forEach((card) => {
    const i = +card.dataset.unit;
    card.addEventListener("mouseenter", () => setActive(i));
    card.addEventListener("mouseleave", () => setActive(-1));
    card.addEventListener("focusin", () => setActive(i));
    card.addEventListener("focusout", () => setActive(-1));
  });

  box.classList.add("is-on"); // já no carregamento: oculto, o bloco teria altura 0 e entraria empurrando a página
  // a malha só é montada quando a seção se aproxima da tela, fora do carregamento inicial
  const start = () => {
    build(); draw();
    addEventListener("resize", () => { build(); draw(); });
    if (still) return;
    new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(box);
    const frame = (now) => {
      t += Math.min((now - last) / 1000, 0.1); last = now;
      if (visible && !document.hidden) draw();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };
  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); last = performance.now(); start(); } }, { rootMargin: "400px 0px" });
  near.observe(box);
})();

// Formulário de contato: envia em JSON (o endpoint responde JSON quando pedido), mostra "Enviando…",
// impede envio duplo e põe cada erro no seu campo sem apagar o que foi digitado. Sem JS, o POST comum segue valendo.
(() => {
  const form = document.querySelector("form[data-contato]");
  // motivo "urgência": mostra os telefones dos portos logo abaixo, antes de a pessoa escrever a mensagem
  const urgencia = form?.querySelector("[data-urgencia]");
  form?.elements.namedItem("motivo")?.addEventListener("change", (e) => { urgencia.hidden = !e.target.value.startsWith("Carga em andamento"); });
  if (!form || !window.fetch) return;
  const button = form.querySelector(".form__submit");
  const slot = form.querySelector(".form__status-slot");
  const label = button.textContent;

  const status = (text, ok) => {
    slot.innerHTML = "";
    const p = document.createElement("p");
    p.className = "form__status " + (ok ? "form__status--ok" : "form__status--erro");
    p.setAttribute("role", ok ? "status" : "alert");
    p.textContent = text;
    slot.append(p);
  };
  const clear = () => form.querySelectorAll(".form__field").forEach((f) => {
    f.classList.remove("is-invalid");
    f.querySelector("[aria-invalid]")?.removeAttribute("aria-invalid");
    const err = f.querySelector(".form__err"); if (err) err.textContent = "";
  });
  const mark = (errors) => {
    let first = null;
    for (const [name, text] of Object.entries(errors)) {
      const input = form.elements.namedItem(name);
      if (!(input instanceof Element)) continue;
      input.setAttribute("aria-invalid", "true");
      input.closest(".form__field")?.classList.add("is-invalid");
      const err = document.getElementById(name + "-erro"); if (err) err.textContent = text;
      first ??= input;
    }
    return first;
  };
  // validação do navegador nos campos obrigatórios, com as mesmas mensagens do servidor
  const local = () => {
    const e = {};
    const v = (n) => (form.elements.namedItem(n)?.value || "").trim();
    if (v("nome").length < 2) e.nome = "Informe seu nome (de 2 a 120 caracteres).";
    if (!form.elements.namedItem("email").checkValidity() || !v("email")) e.email = "Informe um e-mail válido, como nome@empresa.com.br.";
    if (v("mensagem").length < 5) e.mensagem = "Conte em poucas palavras do que precisa (de 5 a 4.000 caracteres).";
    return e;
  };

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (button.disabled) return;
    clear(); slot.innerHTML = "";
    const errors = local();
    if (Object.keys(errors).length) { mark(errors)?.focus(); return; }

    button.disabled = true; button.textContent = "Enviando…"; form.setAttribute("aria-busy", "true");
    try {
      const res = await fetch(form.action, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        form.reset();
        status("Mensagem enviada. Nossa equipe responde em breve.", true);
        slot.querySelector("p")?.setAttribute("tabindex", "-1"); slot.querySelector("p")?.focus();
      } else if (data.errors?.envio) status(data.errors.envio, false);
      else if (data.errors) mark(data.errors)?.focus();
      else status("Não foi possível enviar agora. Tente de novo em instantes ou ligue para a sede: 11 2463-8989.", false);
    } catch {
      status("Sem conexão no momento. O que você digitou continua aqui: tente de novo em instantes.", false);
    } finally {
      button.disabled = false; button.textContent = label; form.removeAttribute("aria-busy");
    }
  });
})();
