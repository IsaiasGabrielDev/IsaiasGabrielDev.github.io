// Notebook 3D da prévia do portal (#portal): corpo em WebGL (Three.js) e as telas do portal em HTML vivo
// encaixadas na tampa pelo CSS3DRenderer, com a mesma câmera. Só roda no desktop com o .portal--motion ligado
// (motion.js); se ele sair (ex.: janela vira mobile), tudo volta ao lugar e o notebook em CSS reaparece.
// Entrada: chega com o arco e o giro do celular de prichard.hu e abre a tampa no fim. Depois flutua igual ao celular.
import { THREE_URL, canRun, whenNear, rounded as roundedShape, createStage, fitCamera, createMotion, loop } from './device3d.js';

const portal = document.querySelector('#portal');
const stage = portal?.querySelector('.portal__scenes');
if (portal && stage && canRun()) {
  whenNear(portal, () => Promise.all([import(THREE_URL), import('../lib/three/CSS3DRenderer.js?v=0.170.0')])
    .then(([THREE, css]) => { if (portal.classList.contains('portal--motion')) start(THREE, css); })
    .catch(() => {}));
}

function start(THREE, { CSS3DRenderer, CSS3DObject }) {
  // Medidas em mm (notebook de 14"): tela 1,6:1 como as réplicas de 1440×900.
  const L = { w: 312.6, d: 221.2, base: 8.6, lidT: 4.2, open: 105 };
  const S = { w: 290, h: 290 / 1.6, top: 10.5 }; // borda de cima um pouco maior: a câmera fica nela, acima da tela
  L.lidH = S.h + S.top + 16.8;
  const SCREEN_PX = 1440;
  const rounded = (...a) => roundedShape(THREE, ...a);
  const physical = (o) => new THREE.MeshPhysicalMaterial(o);
  const M = {
    alu: physical({ color: '#dededc', metalness: 0.65, roughness: 0.38, envMapIntensity: 1.4 }),
    aluPolido: physical({ color: '#e3e3e1', metalness: 0.8, roughness: 0.23 }),
    aluFosco: physical({ color: '#92928f', metalness: 0.6, roughness: 0.55 }),
    aluFundo: physical({ color: '#dededc', metalness: 0.55, roughness: 0.45, emissive: '#b7b7b5', emissiveIntensity: 0.5 }),
    vidro: physical({ color: '#020203', metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 }),
    vedacao: physical({ color: '#1a1c20', metalness: 0, roughness: 0.8 }),
    poco: physical({ color: '#0b0c0f', metalness: 0.1, roughness: 0.85 }),
    tecla: physical({ color: '#080809', metalness: 0, roughness: 0.6, clearcoat: 0.04, clearcoatRoughness: 0.5 }),
    touch: physical({ color: '#08090b', metalness: 0.2, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 }),
    trackpad: physical({ color: '#d2d2d0', metalness: 0.55, roughness: 0.43, clearcoat: 0.12, clearcoatRoughness: 0.4 }),
    borracha: physical({ color: '#0e0f11', metalness: 0, roughness: 0.92, emissive: '#333333', emissiveIntensity: 0.4 }),
    porta: new THREE.MeshBasicMaterial({ color: 0x060607 }),
    preto: new THREE.MeshBasicMaterial({ color: 0x050506 }),
  };
  const mesh = (geo, mat, pos = [0, 0, 0], rot) => {
    const o = new THREE.Mesh(geo, mat); o.position.set(...pos); if (rot) o.rotation.set(...rot); return o;
  };
  // forma no plano XZ (vista de cima), com o centro em (x, z)
  const flatGeo = (shape) => { const g = new THREE.ShapeGeometry(shape, 24); g.rotateX(-Math.PI / 2); return g; };
  const slab = (w, h, r, depth, bevel) => {
    const g = new THREE.ExtrudeGeometry(rounded(w - 2 * bevel, h - 2 * bevel, Math.max(0.1, r - bevel)),
      { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 16 });
    g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0); // de y = 0 até depth + 2·bevel
    return g;
  };
  const canvasTex = (wMm, hMm, pxPerMm, draw) => {
    const cv = document.createElement('canvas');
    cv.width = Math.round(wMm * pxPerMm); cv.height = Math.round(hMm * pxPerMm);
    const x = cv.getContext('2d'); x.scale(pxPerMm, pxPerMm); draw(x);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };

  // ---------- base ----------
  const laptop = new THREE.Group();
  const body = new THREE.Group();
  const baseOutline = rounded(L.w - 2.4, L.d - 2.4, 9);
  // Encosta na borda frontal: o recorte retira alumínio de verdade, inclusive no topo.
  const lip = new THREE.Path();
  const frontZ = -(L.d - 2.4) / 2;
  lip.moveTo(-(L.w - 2.4) / 2 + 9, frontZ);
  lip.lineTo(-29, frontZ); lip.quadraticCurveTo(-27, frontZ, -25, frontZ + 3.8);
  lip.lineTo(25, frontZ + 3.8); lip.quadraticCurveTo(27, frontZ, 29, frontZ);
  lip.lineTo((L.w - 2.4) / 2 - 9, frontZ);
  baseOutline.curves.splice(0, 1, ...lip.curves);
  const baseGeo = new THREE.ExtrudeGeometry(baseOutline, { depth: L.base - 2.4, bevelEnabled: true,
    bevelThickness: 1.2, bevelSize: 1.2, bevelSegments: 10, curveSegments: 40 });
  baseGeo.rotateX(-Math.PI / 2); baseGeo.translate(0, -(L.base - 1.2), 0); // topo em y = 0, frente em +z
  body.add(mesh(baseGeo, M.alu));
  body.add(mesh(slab(64, 12, 3, 3.2, 0.6), M.alu, [0, -L.base, L.d / 2 - 6]));

  // teclado (layout de 14,5 unidades por fileira, como o de um notebook de 14"): [rótulo, largura em unidades]
  const KB = { w: 268, pitch: 268 / 14.5, gap: 1.5, z: -27 };
  const F = (n) => `F${n}`;
  const layout = [
    { z: -53.5, h: 14.5, keys: [['esc', 1.5], ...Array.from({ length: 12 }, (_, i) => [F(i + 1), 1]), ['touch', 1]] },
    { z: -36.5, h: 16.4, keys: [...'`1234567890-='].map((k) => [k, 1]).concat([['delete', 1.5]]) },
    { z: -18, h: 16.4, keys: [['tab', 1.5], ...[...'QWERTYUIOP[]'].map((k) => [k, 1]), ['\\', 1]] },
    { z: 0.5, h: 16.4, keys: [['caps lock', 1.75], ...[...'ASDFGHJKL;\''].map((k) => [k, 1]), ['return', 1.75]] },
    { z: 19, h: 16.4, keys: [['shift', 2.25], ...[...'ZXCVBNM,./'].map((k) => [k, 1]), ['shift', 2.25]] },
    { z: 37.5, h: 16.4, keys: [['fn', 1], ['control', 1], ['option', 1], ['command', 1.25], ['', 5], ['command', 1.25],
      ['option', 1], ['◀', 1], ['▲▼', 1], ['▶', 1]] },
  ];
  const keys = [];
  for (const row of layout) {
    let x = -KB.w / 2;
    for (const [label, u] of row.keys) {
      const w = u * KB.pitch - KB.gap;
      if (label === '▲▼') { // setas para cima e para baixo: meia altura cada
        keys.push({ label: '▲', x: x + w / 2, z: row.z - row.h / 4 - 0.3, w, h: row.h / 2 - 0.6 });
        keys.push({ label: '▼', x: x + w / 2, z: row.z + row.h / 4 + 0.3, w, h: row.h / 2 - 0.6 });
      } else keys.push({ label, x: x + w / 2, z: row.z, w, h: label === '◀' || label === '▶' ? row.h / 2 - 0.6 : row.h,
        dz: label === '◀' || label === '▶' ? row.h / 4 + 0.3 : 0 });
      x += u * KB.pitch;
    }
  }
  const kb = new THREE.Group();
  kb.position.z = KB.z;
  const well = mesh(flatGeo(rounded(KB.w + 4, 112, 3.5, new THREE.Shape(), 0, 6)), M.poco, [0, 0.03, 0]);
  kb.add(well);
  const keyGeos = new Map();
  const keyGeo = (w, h) => {
    const id = `${w.toFixed(2)}x${h.toFixed(2)}`;
    if (!keyGeos.has(id)) keyGeos.set(id, slab(w, h, Math.min(1.8, h / 3), 0.55, 0.35));
    return keyGeos.get(id);
  };
  for (const k of keys) {
    const touch = k.label === 'touch';
    kb.add(mesh(keyGeo(k.w, k.h), touch ? M.touch : M.tecla, [k.x, 0.2, k.z + (k.dz || 0)]));
    if (touch) {
      const ring = new THREE.RingGeometry(5.2, 5.5, 48); ring.rotateX(-Math.PI / 2);
      kb.add(mesh(ring, M.aluPolido, [k.x, 1.48, k.z]));
    }
  }
  // legendas impressas: um canvas transparente do tamanho do teclado, logo acima das teclas
  const legW = KB.w + 4, legH = 112, legZ0 = -62;
  const legend = canvasTex(legW, legH, 9, (x) => {
    x.fillStyle = '#f4f4f2';
    x.textBaseline = 'middle';
    for (const k of keys) {
      if (!k.label || k.label === 'touch') continue;
      const cx = k.x + legW / 2, cz = k.z + (k.dz || 0) - legZ0;
      const word = k.label.length > 1 && !/^F\d+$/.test(k.label) && !'◀▶▲▼'.includes(k.label);
      if (word) {
        x.font = '500 2.5px -apple-system, "Segoe UI", sans-serif';
        const right = ['delete', 'return'].includes(k.label) || (k.label === 'shift' && k.x > 0) || (k.x > 0 && ['command', 'option'].includes(k.label));
        x.textAlign = right ? 'right' : 'left';
        x.fillText(k.label, right ? cx + k.w / 2 - 1.6 : cx - k.w / 2 + 1.6, cz + k.h / 2 - 2.4);
      } else {
        x.textAlign = 'center';
        x.font = (/^F\d+$/.test(k.label) ? '500 2.8px ' : '400 4.5px ') + '-apple-system, "Segoe UI", sans-serif';
        x.fillText(k.label, cx, cz + (/^F\d+$/.test(k.label) ? 1.6 : 0));
      }
    }
  });
  const legGeo = new THREE.PlaneGeometry(legW, legH); legGeo.rotateX(-Math.PI / 2);
  kb.add(mesh(legGeo, new THREE.MeshBasicMaterial({ map: legend, transparent: true, toneMapped: false, depthWrite: false }),
    [0, 1.51, legZ0 + legH / 2]));
  // grades dos alto-falantes: furos finos em grade, dos dois lados do teclado
  const grille = canvasTex(15, 108, 20, (x) => {
    x.fillStyle = '#050506';
    for (let gz = 0.8; gz < 108; gz += 1) for (let gx = 0.8; gx < 15; gx += 1) { x.beginPath(); x.arc(gx, gz, 0.28, 0, 2 * Math.PI); x.fill(); }
  });
  const grilleGeo = new THREE.PlaneGeometry(15, 108); grilleGeo.rotateX(-Math.PI / 2);
  const grilleMat = new THREE.MeshBasicMaterial({ map: grille, transparent: true, depthWrite: false });
  for (const sx of [-1, 1]) kb.add(mesh(grilleGeo, grilleMat, [sx * (KB.w / 2 + 11), 0.05, -6]));
  body.add(kb);

  // trackpad de vidro com chanfro
  body.add(mesh(flatGeo(rounded(173, 79, 4.5)), M.aluFosco, [0, 0.025, 65]));
  body.add(mesh(slab(171.8, 77.8, 4, 0.05, 0.12), M.trackpad, [0, -0.23, 65]));
  // cavidade do polegar na borda da frente
  body.add(mesh(flatGeo(rounded(49, 2.4, 1.1)), M.aluFosco, [0, -4.18, L.d / 2 - 2.4]));

  // portas nas laterais (esq.: MagSafe, 2 USB-C, fone; dir.: SD, HDMI, USB-C)
  const port = (w, h, r) => new THREE.ShapeGeometry(rounded(w, h, r), 16);
  const side = (sx, z, geo, mat = M.porta, offset = 0.06) =>
    body.add(mesh(geo, mat, [sx * (L.w / 2 + offset), -L.base / 2 + 0.2, z], [0, sx * Math.PI / 2, 0]));
  const socket = (sx, z, w, h, r) => {
    side(sx, z, port(w + 0.7, h + 0.7, r + 0.35), M.aluFosco, 0.03);
    side(sx, z, port(w, h, r));
  };
  socket(-1, -82, 20, 3.5, 1.7);
  const contact = new THREE.MeshBasicMaterial({ color: '#bb9b5d' });
  for (let i = -2; i <= 2; i++) side(-1, -82 + i * 2.5, new THREE.CircleGeometry(0.45, 12), contact, 0.09);
  for (const [sx, z] of [[-1, -58], [-1, -37], [1, -79]]) {
    socket(sx, z, 8.6, 2.8, 1.4);
    side(sx, z, port(6.4, 0.55, 0.25), M.aluFosco, 0.09);
  }
  side(-1, -17, new THREE.CircleGeometry(2.3, 32), M.aluPolido, 0.03);
  side(-1, -17, new THREE.CircleGeometry(1.8, 32));
  socket(1, -8, 30, 2, 0.6);
  const hdmi = new THREE.Shape();
  hdmi.moveTo(-7.2, 2.2); hdmi.lineTo(7.2, 2.2); hdmi.lineTo(7.2, -0.7);
  hdmi.lineTo(5.2, -2.2); hdmi.lineTo(-5.2, -2.2); hdmi.lineTo(-7.2, -0.7); hdmi.closePath();
  side(1, -50, port(15.2, 5.2, 0.9), M.aluFosco, 0.03);
  side(1, -50, new THREE.ShapeGeometry(hdmi));
  side(1, -50, port(10, 0.65, 0.15), M.aluFosco, 0.09);

  // fundo (aparece no giro): pés de borracha, parafusos e saída de ar
  const bottom = new THREE.ShapeGeometry(rounded(L.w - 2.4, L.d - 2.4, 9), 40); bottom.rotateX(Math.PI / 2);
  body.add(mesh(bottom, M.aluFundo, [0, -L.base - 0.005, 0]));
  const foot = new THREE.LatheGeometry([[0, -1.6], [7.8, -1.6], [8.8, -1.2], [9, -0.4], [8.5, 0], [0, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 48);
  for (const x of [-1, 1]) for (const z of [-1, 1]) body.add(mesh(foot, M.borracha, [x * (L.w / 2 - 25), -L.base, z * (L.d / 2 - 29)]));
  const screw = new THREE.CircleGeometry(1.8, 24); screw.rotateX(Math.PI / 2);
  const screwHead = new THREE.CircleGeometry(1.3, 24); screwHead.rotateX(Math.PI / 2);
  const screwSlot = new THREE.BoxGeometry(1.5, 0.02, 0.28);
  for (const [x, z] of [[-145, -101], [0, -101], [145, -101], [-147, 0], [147, 0], [-145, 101], [0, 101], [145, 101]]) {
    body.add(mesh(screw, M.porta, [x, -L.base - 0.02, z]));
    body.add(mesh(screwHead, M.aluFundo, [x, -L.base - 0.04, z]));
    body.add(mesh(screwSlot, M.aluFosco, [x, -L.base - 0.06, z], [0, Math.PI / 4, 0]));
  }
  const bottomSeam = rounded(L.w - 3.6, L.d - 3.6, 8, new THREE.Shape());
  bottomSeam.holes.push(rounded(L.w - 4.2, L.d - 4.2, 7.7, new THREE.Path()));
  const seamGeo = new THREE.ShapeGeometry(bottomSeam, 32); seamGeo.rotateX(Math.PI / 2);
  body.add(mesh(seamGeo, M.aluFosco, [0, -L.base - 0.01, 0]));
  const vent = new THREE.ShapeGeometry(rounded(0.85, 14, 0.4), 8); vent.rotateX(Math.PI / 2);
  const vents = new THREE.InstancedMesh(vent, M.porta, 162);
  const ventMatrix = new THREE.Matrix4();
  for (let row = 0; row < 2; row++) for (let i = 0; i < 81; i++)
    vents.setMatrixAt(row * 81 + i, ventMatrix.makeTranslation(-96 + i * 2.4, -L.base - 0.03, row ? 76 : -76));
  body.add(vents);

  // dobradiça: barra preta arredondada com tampas de alumínio polido nas pontas
  const hingeLen = L.w - 64;
  const hingeGeo = new THREE.CapsuleGeometry(4, hingeLen - 8, 8, 32); hingeGeo.rotateZ(Math.PI / 2);
  body.add(mesh(hingeGeo, M.borracha, [0, 0.6, -L.d / 2 + 4.5]));
  const cap = new THREE.CylinderGeometry(4.08, 4.08, 22, 32); cap.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) body.add(mesh(cap, M.aluPolido, [sx * (hingeLen / 2 - 11), 0.6, -L.d / 2 + 4.5]));
  laptop.add(body);

  // ---------- tampa: gira na dobradiça; vidro preto com o recorte da tela, vedação na borda, traseira de alumínio ----------
  const hingeAt = new THREE.Group();
  hingeAt.position.set(0, 0.6, -L.d / 2 + 4.5);
  const lid = new THREE.Group();
  const lidGeo = new THREE.ExtrudeGeometry(rounded(L.w - 1.6, L.lidH - 1.6, [3, 3, 10, 10], new THREE.Shape(), 0, L.lidH / 2),
    { depth: L.lidT - 1.6, bevelEnabled: true, bevelThickness: 0.8, bevelSize: 0.8, bevelSegments: 8, curveSegments: 40 });
  lidGeo.translate(0, 0, -L.lidT + 0.8 - 1.2);
  lid.add(mesh(lidGeo, M.alu));
  const screenY = L.lidH - S.top - S.h / 2;
  const gasket = rounded(L.w - 1.8, L.lidH - 1.8, [2.6, 2.6, 9.6, 9.6], new THREE.Shape(), 0, L.lidH / 2);
  gasket.holes.push(rounded(L.w - 3.4, L.lidH - 3.4, [1.8, 1.8, 8.8, 8.8], new THREE.Path(), 0, L.lidH / 2));
  lid.add(mesh(new THREE.ShapeGeometry(gasket, 40), M.vedacao, [0, 0, 0.06]));
  const bezel = rounded(L.w - 3.4, L.lidH - 3.4, [1.8, 1.8, 8.8, 8.8], new THREE.Shape(), 0, L.lidH / 2);
  bezel.holes.push(rounded(S.w, S.h, 1.5, new THREE.Path(), 0, screenY));
  lid.add(mesh(new THREE.ShapeGeometry(bezel, 40), M.vidro, [0, 0, 0.05]));
  lid.add(mesh(new THREE.PlaneGeometry(S.w, S.h), new THREE.MeshBasicMaterial({ color: 0x0b0d10 }), [0, screenY, 0.04]));
  // câmera frontal na borda de cima (sem entalhe): lente escura com anel e o LED ao lado
  const camY = L.lidH - S.top / 2 - 0.4;
  lid.add(mesh(new THREE.RingGeometry(1.05, 1.5, 32), new THREE.MeshPhysicalMaterial({ color: '#1b1e24', metalness: 0.6, roughness: 0.3 }), [0, camY, 0.08]));
  lid.add(mesh(new THREE.CircleGeometry(1.05, 32), new THREE.MeshPhysicalMaterial({ color: '#0d1626', metalness: 0.3, roughness: 0.08,
    clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.5, iridescenceIOR: 1.5, iridescenceThicknessRange: [260, 420] }), [0, camY, 0.085]));
  lid.add(mesh(new THREE.CircleGeometry(0.35, 16), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }), [3.2, camY, 0.08]));
  hingeAt.add(lid);
  laptop.add(hingeAt);

  // ---------- telas do portal (HTML vivo) na tampa ----------
  const screen = document.createElement('div');
  screen.className = 'portal-3dscreen';
  const moved = [...stage.children];
  screen.append(...moved);
  const screenObj = new CSS3DObject(screen);
  screenObj.scale.setScalar(S.w / SCREEN_PX);
  screenObj.position.set(0, screenY, 0.12);
  lid.add(screenObj);

  // ---------- palco: WebGL embaixo, CSS3D por cima, os dois maiores que o notebook e centrados nele ----------
  const canvas = document.createElement('canvas');
  canvas.className = 'laptop3d';
  canvas.setAttribute('aria-hidden', 'true');
  const { renderer, scene, camera } = createStage(THREE, canvas, ['#ef4b57', '#06b6d4']);
  const cssRenderer = new CSS3DRenderer();
  cssRenderer.domElement.className = 'laptop3d laptop3d--html';
  stage.append(canvas, cssRenderer.domElement);
  portal.classList.add('portal--3d');
  // centro do conjunto aberto na origem: o giro e a flutuação acontecem em volta do meio do notebook
  laptop.position.set(0, -L.lidH * 0.42, L.d * 0.12);
  const pivot = new THREE.Group();
  pivot.add(laptop);
  scene.add(pivot);

  let mmPerPx = 1;
  const resize = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !stage.clientWidth) return;
    mmPerPx = L.w / (stage.clientWidth * 0.94); // o notebook ocupa 94% da largura da coluna
    fitCamera(THREE, camera, renderer, box, mmPerPx);
    cssRenderer.setSize(box.width, box.height);
    wake();
  };
  const move = createMotion(THREE, { host: portal, liveClass: 'portal--live', height: L.lidH, mmPerPx: () => mmPerPx,
    vars: { el: stage, r: '--pt-r', s: '--pt-s', ry: '--pt-ry', rx: '--pt-rx' }, base: { ry: -20, rx: 12 } });
  const num = (name, fallback) => { const v = parseFloat(stage.style.getPropertyValue(name)); return Number.isFinite(v) ? v : fallback; };
  const wake = loop(canvas, (now) => {
    const front = move(pivot, now);
    // tampa: fechada até a metade da chegada, abre até 105° no fim (o: 0,5 → 0); a tela acende junto
    const o = num('--pt-o', 0);
    const open = 1 - Math.min(1, Math.max(0, o / 0.5));
    const eased = open < 0.5 ? 4 * open ** 3 : 1 - (-2 * open + 2) ** 3 / 2;
    lid.rotation.x = THREE.MathUtils.degToRad(90 - L.open * eased);
    const lit = Math.min(1, Math.max(0, (eased - 0.55) / 0.35));
    screen.style.opacity = front > 0 ? String(lit) : '0';
    renderer.render(scene, camera);
    cssRenderer.render(scene, camera);
  });
  new ResizeObserver(resize).observe(canvas);
  addEventListener('resize', resize, { passive: true });

  // motion.js desligou a prévia animada (mobile, movimento reduzido): devolve as telas e some com o 3D
  const teardown = () => {
    stage.prepend(...moved);
    canvas.remove(); cssRenderer.domElement.remove();
    portal.classList.remove('portal--3d');
    renderer.dispose();
  };
  const watch = new MutationObserver(() => { if (!portal.classList.contains('portal--motion')) { watch.disconnect(); teardown(); } });
  watch.observe(portal, { attributes: true, attributeFilter: ['class'] });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); watch.disconnect(); teardown(); });
  resize();
}
