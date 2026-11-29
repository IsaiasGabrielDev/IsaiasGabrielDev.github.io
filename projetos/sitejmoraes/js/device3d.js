// Base comum do celular (phone3d.js) e do notebook (laptop3d.js): mesmo renderer, estúdio de luz e movimento de prichard.hu.
export const THREE_URL = '../lib/three/three.module.min.js?v=0.170.0';

export const canRun = () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
};

// Carrega o three.js só quando o alvo chega a uma tela de distância.
export const whenNear = (target, load) => {
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); load(); } }, { rootMargin: '100% 0px' });
  io.observe(target);
};

// Retângulo arredondado centrado em (cx, cy); cantos [inf. esq., inf. dir., sup. dir., sup. esq.].
export const rounded = (THREE, w, h, r, path = new THREE.Shape(), cx = 0, cy = 0) => {
  const [bl, br, tr, tl] = typeof r === 'number' ? [r, r, r, r] : r;
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  path.moveTo(x0 + bl, y0); path.lineTo(x1 - br, y0);
  if (br) path.absarc(x1 - br, y0 + br, br, -Math.PI / 2, 0, false);
  path.lineTo(x1, y1 - tr);
  if (tr) path.absarc(x1 - tr, y1 - tr, tr, 0, Math.PI / 2, false);
  path.lineTo(x0 + tl, y1);
  if (tl) path.absarc(x0 + tl, y1 - tl, tl, Math.PI / 2, Math.PI, false);
  path.lineTo(x0, y0 + bl);
  if (bl) path.absarc(x0 + bl, y0 + bl, bl, Math.PI, 1.5 * Math.PI, false);
  return path;
};

// Renderer transparente com o tone mapping do original e o "estúdio": painéis emissivos em volta, virados para o centro,
// convertidos em mapa de ambiente (PMREM). Os dois acentos coloridos dão o reflexo tingido nas bordas metálicas.
export const createStage = (THREE, canvas, accents) => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#121a2c');
  [[18, 18, '#dfe7f5', 0.95, [0, 9, 0]], [7, 7, '#ffffff', 2.1, [-5, 3, 7]], [5, 8, '#eef3ff', 1, [6, 0, 6.5]],
   [7, 7, '#ffffff', 1.6, [-6, 2.5, -6.5]], [5, 7, '#e6edfa', 0.9, [6, -1, -6.5]], [0.8, 15, '#ffffff', 3.4, [-9.5, 0, 0.5]],
   [0.8, 15, '#ffffff', 2.6, [9.5, 0, -0.5]], [1.6, 7, accents[0], 1.2, [-7.5, -2.5, -3.5]], [1.6, 7, accents[1], 1.2, [7.5, 2.5, -3.5]],
   [18, 18, '#22304e', 0.5, [0, -9, 0]]].forEach(([w, h, col, k, p]) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    panel.position.set(...p); panel.lookAt(0, 0, 0); studio.add(panel);
  });
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, 0.02).texture;
  pmrem.dispose();
  studio.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return { renderer, scene, camera: new THREE.PerspectiveCamera(18, 1, 10, 4000) };
};

// Câmera com a perspectiva do original: lá o canvas tem a altura da janela e fov 18°, então a distância é
// (altura da janela em mm) / (2·tan 9°); aqui o canvas é um recorte, e o fov é ajustado para a altura dele.
export const fitCamera = (THREE, camera, renderer, box, mmPerPx) => {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(box.width, box.height, false);
  const dist = (innerHeight * mmPerPx) / (2 * Math.tan(THREE.MathUtils.degToRad(9)));
  camera.position.set(0, 0, dist);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((box.height * mmPerPx) / 2 / dist));
  camera.aspect = box.width / box.height;
  camera.near = Math.max(1, dist * 0.4); camera.far = dist * 2;
  camera.updateProjectionMatrix();
};

// Movimento: o motion.js escreve no elemento as variáveis do scroll (--*-r, --*-s, --*-ry, --*-rx) e liga a classe "viva".
// Chegada = transição celular→carrossel do original ao contrário: sobe 70px e avança 0,58 da altura do aparelho no pico,
// gira 360° em Y, inclina 8° e tomba 13°. Flutuação: Y ± 7°·sin, X ± 1,5°·cos, volta de 9 s, entra em 1,4 s após 1,2 s.
// xSign = -1 quando --rx vem no sentido do CSS (y para baixo), como no fallback em CSS do celular.
export const createMotion = (THREE, { host, liveClass, vars, base, height, mmPerPx, xSign = 1 }) => {
  let liveSince = host.classList.contains(liveClass) ? performance.now() : 0;
  new MutationObserver(() => { liveSince = host.classList.contains(liveClass) ? (liveSince || performance.now()) : 0; })
    .observe(host, { attributes: true, attributeFilter: ['class'] });
  const num = (el, name, fallback) => { const v = parseFloat(el.style.getPropertyValue(name)); return Number.isFinite(v) ? v : fallback; };
  const inOut = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
  const deg = THREE.MathUtils.degToRad;
  return (object, now) => {
    const el = vars.el;
    const r = num(el, vars.r, 0), s = num(el, vars.s, 0);
    const h = liveSince ? inOut(Math.min(1, Math.max(0, (now - liveSince - 1200) / 1400))) : 0;
    const t = ((now % 9000) / 9000) * 2 * Math.PI;
    const rotY = num(el, vars.ry, base.ry) + 7 * Math.sin(t) * h;
    const rotX = xSign * num(el, vars.rx, base.rx) + 1.5 * Math.cos(t) * h;
    object.position.set(0, 70 * mmPerPx() * s, 0.58 * height * s);
    object.rotation.set(deg(rotX * (1 - r) + 8 * s), deg(rotY * (1 - r) + 360 * r), deg(-13 * s));
    return Math.cos(deg(rotY * (1 - r) + 360 * r)); // > 0: frente para a câmera
  };
};

// Laço de render só enquanto visível.
export const loop = (canvas, frame) => {
  let visible = false, id = 0;
  const tick = (now) => { id = 0; frame(now); if (visible) id = requestAnimationFrame(tick); };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !id) id = requestAnimationFrame(tick);
    else if (!visible && id) { cancelAnimationFrame(id); id = 0; }
  }).observe(canvas);
  return () => { if (visible && !id) id = requestAnimationFrame(tick); };
};
