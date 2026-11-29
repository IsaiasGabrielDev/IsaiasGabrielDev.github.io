// Celular 3D da seção #whatsapp (Three.js), reconstruído com as medidas, materiais e o estúdio de luz do celular de prichard.hu.
// O CSS (.phone) continua como fallback: sem WebGL ou com movimento reduzido, nada aqui roda.
// Movimento: motion.js escreve no .phone as variáveis do scroll (--wa-r, --wa-s, --ry, --rx) e liga .wa--live; aqui só se lê.
import { THREE_URL, canRun, whenNear, rounded as roundedShape, createStage, fitCamera, createMotion, loop } from './device3d.js';

const section = document.querySelector('#whatsapp');
const shell = section?.querySelector('.phone');
if (section && shell && canRun()) whenNear(section, () => import(THREE_URL).then(start).catch(() => {}));

function start(THREE) {
  // Medidas em mm (iPhone 6,3"): corpo, borda do vidro e tela.
  const P = { sz: 78, m: 163.4, v: 8.75, sarok: 12.8, el: 1.1, elMely: 1.55, kijSz: 72.9, kijM: 158.3, kijSarok: 10.27 };
  const G = { sz: P.sz - 2 * P.el, m: P.m - 2 * P.el, sarok: P.sarok - P.el };
  const W = P.v / 2;
  const PX = P.kijSz / 440; // 1 px de tela do iPhone em mm
  const CAM = { plato: { m: 0.285 * P.m, mely: 0.55, el: 0.45, alsoSarok: 7.5 },
    lentes: [{ x: 22.6, y: 67.6 }, { x: 22.6, y: 47.9 }, { x: 3.6, y: 57.8 }], lenteR: 7.5,
    flash: { x: -29, y: 70, r: 2.45 }, lidar: { x: -29, y: 49.2, r: 2.2 }, mic: { x: -28.8, y: 59.6, r: 0.32 } };

  const rounded = (...a) => roundedShape(THREE, ...a);
  const physical = (o) => new THREE.MeshPhysicalMaterial(o);
  const c = (hex) => new THREE.Color(hex);

  // ---------- materiais (mesmos valores do original) ----------
  const flashMap = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const x = cv.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, '#fff8e6'); g.addColorStop(1, '#d9d4c6'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(120, 110, 90, 0.35)'; x.lineWidth = 1.2;
    for (let r = 8; r < 64; r += 6) { x.beginPath(); x.arc(64, 64, r, 0, 2 * Math.PI); x.stroke(); }
    x.fillStyle = 'rgba(255, 210, 120, 0.55)'; x.beginPath(); x.arc(64, 64, 9, 0, 2 * Math.PI); x.fill();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const M = {
    alu: physical({ color: c('#b4bfd0'), metalness: 1, roughness: 0.32, envMapIntensity: 1 }),
    vidro: physical({ color: c('#020203'), metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 }),
    traseira: physical({ color: c('#bcc6d6'), metalness: 0.3, roughness: 0.6, envMapIntensity: 0.9 }),
    preto: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    oculto: new THREE.MeshBasicMaterial({ visible: false }),
    lenteVidro: physical({ color: c('#05060a'), metalness: 0.1, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 }),
    lente: physical({ color: c('#141a33'), metalness: 0.6, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02,
      iridescence: 0.55, iridescenceIOR: 1.5, iridescenceThicknessRange: [260, 420] }),
    plastico: physical({ color: c('#5b6474'), metalness: 0, roughness: 0.4 }),
    safira: physical({ color: c('#465063'), metalness: 0.3, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }),
    flash: physical({ color: c('#e9e3d2'), metalness: 0, roughness: 0.25, map: flashMap }),
    tela: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    reflexo: physical({ color: 0x000000, metalness: 0, roughness: 0.02, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, envMapIntensity: 0.32 }),
  };
  M.aluPolido = M.alu.clone(); M.aluPolido.roughness = 0.2;

  // ---------- geometria ----------
  const mesh = (geo, mat, pos = [0, 0, 0], rot) => {
    const o = new THREE.Mesh(geo, mat); o.position.set(...pos); if (rot) o.rotation.set(...rot); return o;
  };
  const phone = new THREE.Group();
  const depth = P.v - 2 * P.elMely;
  const body = new THREE.ExtrudeGeometry(rounded(G.sz, G.m, G.sarok), { depth, bevelEnabled: true,
    bevelThickness: P.elMely, bevelSize: P.el, bevelSegments: 10, curveSegments: 48 });
  body.translate(0, 0, -depth / 2);
  phone.add(new THREE.Mesh(body, [M.oculto, M.alu])); // tampas invisíveis, laterais em alumínio

  const front = rounded(G.sz, G.m, G.sarok);
  front.holes.push(rounded(P.kijSz, P.kijM, P.kijSarok, new THREE.Path()));
  phone.add(mesh(new THREE.ShapeGeometry(front, 48), M.vidro, [0, 0, W + 0.02]));

  const screenGeo = new THREE.ShapeGeometry(rounded(P.kijSz, P.kijM, P.kijSarok), 48);
  const pos = screenGeo.attributes.position, uv = screenGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + P.kijSz / 2) / P.kijSz, (pos.getY(i) + P.kijM / 2) / P.kijM);
  phone.add(mesh(screenGeo, M.tela, [0, 0, W + 0.03]));
  const glare = mesh(screenGeo, M.reflexo, [0, 0, W + 0.042]); glare.renderOrder = 5; phone.add(glare);

  const ilhaSz = 101 * PX, ilhaM = 37 * PX;
  const ilha = mesh(new THREE.ShapeGeometry(rounded(ilhaSz, ilhaM, ilhaM / 2), 24), M.preto, [0, P.kijM / 2 - 11 * PX - ilhaM / 2, W + 0.32]);
  ilha.renderOrder = 40; phone.add(ilha);

  // traseira: placa, platô das câmeras, lentes, flash, LiDAR, microfone e vidro fosco
  const back = new THREE.Group();
  back.add(mesh(new THREE.ShapeGeometry(rounded(G.sz, G.m, G.sarok), 48), M.alu, [0, 0, -W], [0, Math.PI, 0]));
  const pl = CAM.plato;
  const plato = new THREE.ExtrudeGeometry(rounded(G.sz - 0.8, pl.m, [pl.alsoSarok, pl.alsoSarok, G.sarok - 0.4, G.sarok - 0.4]),
    { depth: pl.mely, bevelEnabled: true, bevelThickness: pl.el, bevelSize: pl.el, bevelSegments: 6, curveSegments: 40 });
  plato.translate(0, G.m / 2 - 0.4 - pl.m / 2, -(pl.mely + pl.el));
  back.add(mesh(plato, M.alu, [0, 0, -W + 0.02]));
  const platoBack = -W - (pl.mely + 2 * pl.el) + 0.02;
  const R = CAM.lenteR;
  const ring = new THREE.LatheGeometry([[R, 0], [R, 1.2], [R - 0.05, 1.7], [R - 0.35, 2.02], [R - 0.95, 2.15], [R - 1.55, 2.05]]
    .map(([x, y]) => new THREE.Vector2(x, y)), 72);
  ring.rotateX(-Math.PI / 2);
  const lensGlass = new THREE.CircleGeometry(R - 1.5, 64);
  const dome = new THREE.SphereGeometry(4.2, 48, 16, 0, 2 * Math.PI, 0, 0.9); dome.rotateX(-Math.PI / 2);
  const lensInner = new THREE.RingGeometry(3, R - 1.55, 64);
  for (const l of CAM.lentes) {
    const g = new THREE.Group(); g.position.set(l.x, l.y, platoBack);
    g.add(mesh(ring, M.aluPolido));
    g.add(mesh(lensGlass, M.lenteVidro, [0, 0, -1.95], [0, Math.PI, 0]));
    g.add(mesh(lensInner, M.preto, [0, 0, -1.97], [0, Math.PI, 0]));
    const d = mesh(dome, M.lente, [0, 0, -1.376]); d.scale.set(0.82, 0.82, 0.22); g.add(d);
    back.add(g);
  }
  back.add(mesh(new THREE.CircleGeometry(CAM.flash.r, 48), M.flash, [CAM.flash.x, CAM.flash.y, platoBack - 0.01], [0, Math.PI, 0]));
  back.add(mesh(new THREE.CircleGeometry(CAM.lidar.r, 48), M.lenteVidro, [CAM.lidar.x, CAM.lidar.y, platoBack - 0.01], [0, Math.PI, 0]));
  back.add(mesh(new THREE.CircleGeometry(CAM.mic.r, 16), M.preto, [CAM.mic.x, CAM.mic.y, platoBack - 0.01], [0, Math.PI, 0]));
  const top = G.m / 2 - 0.4 - pl.m - 1.6, bottom = -G.m / 2 + 2.4;
  back.add(mesh(new THREE.ShapeGeometry(rounded(G.sz - 4.4, top - bottom, [9.5, 9.5, 6, 6], new THREE.Shape(), 0, (top + bottom) / 2), 40),
    M.traseira, [0, 0, -W - 0.05], [0, Math.PI, 0]));
  phone.add(back);

  // botões, antenas, USB-C e furos do alto-falante
  const pill = (h, d = 3.3, w = 1.6) => { const g = new THREE.CapsuleGeometry(w / 2, Math.max(0.01, h - w), 6, 16); g.scale(1, 1, d / w); return g; };
  const yAt = (f) => P.m / 2 - P.m * f;
  const left = -(P.sz / 2 + 0.55 - 0.8), right = P.sz / 2 + 0.55 - 0.8;
  phone.add(mesh(pill(0.035 * P.m), M.alu, [left, yAt(0.2095), 0]));
  phone.add(mesh(pill(0.066 * P.m), M.alu, [left, yAt(0.299), 0]));
  phone.add(mesh(pill(0.066 * P.m), M.alu, [left, yAt(0.383), 0]));
  phone.add(mesh(pill(0.098 * P.m), M.alu, [right, yAt(0.343), 0]));
  phone.add(mesh(pill(0.06 * P.m, 3.4, 1), M.safira, [P.sz / 2 + 0.06 - 0.5, yAt(0.576), 0]));
  const antenna = new THREE.BoxGeometry(0.5, 0.65, depth - 0.2);
  for (const sx of [-1, 1]) for (const y of [P.m / 2 - 16, -(P.m / 2 - 16)]) phone.add(mesh(antenna, M.plastico, [sx * (P.sz / 2 - 0.16), y, 0]));
  const usb = new THREE.CapsuleGeometry(0.7, 8.6 - 1.4, 4, 12); usb.rotateZ(Math.PI / 2); usb.scale(1, 1, 2.7 / 1.4);
  phone.add(mesh(usb, M.preto, [0, -P.m / 2 + 0.68, 0]));
  const hole = new THREE.CylinderGeometry(0.42, 0.42, 1.2, 16);
  for (const sx of [-1, 1]) for (let t = 0; t < 5; t++) phone.add(mesh(hole, M.preto, [sx * (12 + 2.2 * t), -P.m / 2 + 0.58, 0]));

  // ---------- cena: canvas maior que o celular, centrado nele (o .phone em CSS é o fallback e dá o tamanho) ----------
  const canvas = document.createElement('canvas');
  canvas.className = 'phone3d';
  canvas.setAttribute('aria-hidden', 'true');
  shell.parentElement.append(canvas);
  const { renderer, scene, camera } = createStage(THREE, canvas, ['#25d366', '#06b6d4']);
  scene.add(phone);

  let mmPerPx = 1;
  const resize = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !shell.offsetHeight) return;
    mmPerPx = P.m / shell.offsetHeight; // a caixa do .phone é o corpo inteiro do celular
    fitCamera(THREE, camera, renderer, box, mmPerPx);
    wake();
  };
  const move = createMotion(THREE, { host: section, liveClass: 'wa--live', height: P.m, mmPerPx: () => mmPerPx, xSign: -1,
    vars: { el: shell, r: '--wa-r', s: '--wa-s', ry: '--ry', rx: '--rx' }, base: { ry: -26, rx: -8 } });
  const wake = loop(canvas, (now) => { move(phone, now); renderer.render(scene, camera); });

  const img = shell.querySelector('img');
  new THREE.TextureLoader().load(img.currentSrc || img.src, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    M.tela.map = tex; M.tela.needsUpdate = true;
    section.classList.add('wa--3d');
    wake();
  });
  new ResizeObserver(resize).observe(canvas);
  addEventListener('resize', resize, { passive: true });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); section.classList.remove('wa--3d'); });
  resize();
}

