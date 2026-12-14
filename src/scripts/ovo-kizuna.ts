// Ovo caído 3D da roda do Kizuna — homenagem à Festa do Ovo de Bastos.
// Ocupa exatamente a elipse orbital (.kz-ovo tem o mesmo tamanho de
// .kz-rod__orbit; lá dentro o ovo é desenhado ocupando o container.
// A elipse em si NÃO muda: --kz-rx/--kz-ry continuam calculadas em
// medidasPalco() de kizuna.astro, e aqui só lemos o tamanho dela.
// Falha silenciosa: sem WebGL, o anel orbital continua como está.
// prefers-reduced-motion: um único quadro estático, sem rodar.
import * as THREE from 'three';

const container = document.getElementById('kz-ovo');
if (container) montarOvo(container);

function montarOvo(container: HTMLElement): void {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    // Sem WebGL: mantém a casca reserva (.kz-ovo__casca) visível e o
    // container intacto. Nunca remove o nó: View Transitions do Astro
    // reidratam a página.
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Com WebGL: esconde a casca reserva e usa o canvas 3D por cima dela.
  const casca = container.querySelector('.kz-ovo__casca');
  if (casca instanceof HTMLElement) casca.style.display = 'none';
  container.appendChild(renderer.domElement);

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  // Ligeiramente elevada: enxerga o piso e a sombra sob o ovo (mesa).
  camera.position.set(0, 1.9, 6.9);
  const alvoCamera = new THREE.Vector3(0, -0.12, 0);
  camera.lookAt(alvoCamera);

  // --- luz: quente principal + fria de preenchimento + rim rosé ---
  cena.add(new THREE.HemisphereLight(0xfff6e8, 0xd8c4b2, 0.9));
  const chave = new THREE.DirectionalLight(0xfff1dd, 1.6);
  chave.position.set(-3.5, 4.5, 5);
  cena.add(chave);
  const preenchimento = new THREE.DirectionalLight(0xdde8ff, 0.5);
  preenchimento.position.set(4, -1.5, 4);
  cena.add(preenchimento);
  const rim = new THREE.DirectionalLight(0xf3c6d4, 0.7);
  rim.position.set(0.5, 2.5, -4);
  cena.add(rim);

  // --- geometria do ovo: esfera deformada (polo fino = topo) ---
  // Perfil suavizado e simétrico ao redor do equador (t = 0.5): a ponta
  // afina gradualmente de um lado só, sem "ombro" nem torção visual.
  // É isso que deixa o ovo equilibrado, em vez de torto.
  const geo = new THREE.SphereGeometry(1, 96, 72);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = (v.y + 1) / 2; // 0 = polo inferior, 1 = superior
    const ponta = Math.max(0, t - 0.5) * 2; // 0 até o equador, 1 no polo fino
    const perfil = 1 - 0.2 * Math.pow(ponta, 1.8);
    pos.setXYZ(i, v.x * perfil, v.y * (1 + 0.22 * Math.pow(t, 1.6)), v.z * perfil);
  }
  geo.computeVertexNormals();

  const material = new THREE.MeshPhysicalMaterial({
    color: 0xf7ead2,
    roughness: 0.52,
    clearcoat: 0.35,
    clearcoatRoughness: 0.55,
    sheen: 0.5,
    sheenRoughness: 0.7,
  });
  const ovo = new THREE.Mesh(geo, material);
  ovo.rotation.z = Math.PI / 2; // caído: o eixo maior fica horizontal
  ovo.castShadow = true;
  ovo.receiveShadow = false;
  cena.add(ovo);

  // Manchinhas sutis da casca (procedural, sem textura externa).
  const manchaGeo = new THREE.SphereGeometry(1.004, 48, 32);
  const mp = manchaGeo.attributes.position;
  const mv = new THREE.Vector3();
  const manchas = new Float32Array(mp.count).fill(0);
  function hash(x, y, z) {
    const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    return s - Math.floor(s);
  }
  for (let i = 0; i < mp.count; i++) {
    mv.fromBufferAttribute(mp, i);
    const t = (mv.y + 1) / 2;
    const perfil = 1 - 0.22 * Math.pow(t, 2.2) + 0.03 * Math.pow(1 - t, 3);
    mp.setXYZ(i, mv.x * perfil, mv.y * (1 + 0.28 * Math.pow(t, 1.6)), mv.z * perfil);
    const n =
      hash(Math.round(mv.x * 6), Math.round(mv.y * 6), Math.round(mv.z * 6)) * 0.5 +
      hash(Math.round(mv.x * 14), Math.round(mv.y * 14), Math.round(mv.z * 14)) * 0.35 +
      hash(Math.round(mv.x * 30), Math.round(mv.y * 30), Math.round(mv.z * 30)) * 0.15;
    manchas[i] = Math.max(0, Math.min(1, (n - 0.55) * 2.4));
  }
  manchaGeo.setAttribute('aMancha', new THREE.BufferAttribute(manchas, 1));
  manchaGeo.computeVertexNormals();
  const manchaMat = new THREE.MeshStandardMaterial({
    color: 0xd9b48c,
    roughness: 0.9,
    transparent: true,
    opacity: 0.32,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  manchaMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aMancha;\nvarying float vMancha;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvMancha = aMancha;',
    );
    sh.fragmentShader = 'varying float vMancha;\n' + sh.fragmentShader.replace(
      '#include <dithering_fragment>',
      'gl_FragColor.a *= vMancha;\n#include <dithering_fragment>',
    );
  };
  const manchasMesh = new THREE.Mesh(manchaGeo, manchaMat);
  manchasMesh.rotation.copy(ovo.rotation);
  cena.add(manchasMesh);

  // --- piso invisível (mesa): recebe a sombra projetada do ovo ---
  const piso = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.ShadowMaterial({ opacity: 0.22 }),
  );
  piso.rotation.x = -Math.PI / 2;
  piso.position.y = -1.02;
  piso.receiveShadow = true;
  cena.add(piso);

  // Sombra de contato: mancha elíptica suave logo abaixo da barriga,
  // para o ovo não "flutuar" nem com a sombra projetada difusa.
  const sombraGeo = new THREE.PlaneGeometry(2.9, 0.95);
  const sombraPos = sombraGeo.attributes.position;
  const sombraUV = sombraGeo.attributes.uv;
  const sombraAlpha = new Float32Array(sombraPos.count);
  for (let i = 0; i < sombraPos.count; i++) {
    const x = sombraPos.getX(i) / 1.45;
    const y = sombraPos.getY(i) / 0.475;
    const d = Math.sqrt(x * x + y * y);
    sombraAlpha[i] = Math.max(0, 1 - d);
  }
  sombraGeo.setAttribute('aSombra', new THREE.BufferAttribute(sombraAlpha, 1));
  const sombraMat = new THREE.MeshBasicMaterial({
    color: 0x8a6a48,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  sombraMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aSombra;\nvarying float vSombra;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvSombra = aSombra;',
    );
    sh.fragmentShader = 'varying float vSombra;\n' + sh.fragmentShader.replace(
      '#include <dithering_fragment>',
      'gl_FragColor.a *= vSombra;\n#include <dithering_fragment>',
    );
  };
  const sombraContato = new THREE.Mesh(sombraGeo, sombraMat);
  sombraContato.rotation.x = -Math.PI / 2;
  sombraContato.position.set(0.06, -1.005, 0);
  cena.add(sombraContato);

  // --- tamanho: o ovo ocupa o container (a elipse), com folga pequena ---
  const FRAC = 0.72; // o ovo ocupa ~72% da elipse: fica “dentro” dela, sem cobrir os satélites
  function ajustar() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const fovV = THREE.MathUtils.degToRad(camera.fov);
    const visivelH = 2 * Math.tan(fovV / 2) * camera.position.z;
    const visivelW = visivelH * camera.aspect;
    const custoW = (2 * 1.28 * FRAC) / visivelW; // largura do ovo caído ≈ 2.56
    const custoH = (2 * 1.0 * FRAC) / visivelH; // altura do ovo caído ≈ 2.0
    const escala = Math.min(1 / custoW, 1 / custoH);
    ovo.scale.setScalar(escala);
    manchasMesh.scale.copy(ovo.scale);
    camera.updateProjectionMatrix();
  }
  ajustar();
  new ResizeObserver(ajustar).observe(container);

  // --- animação: respiração mínima, sem girar ---
  const relogio = new THREE.Clock();
  let vivo = true;
  const io = new IntersectionObserver(
    (entradas) => { vivo = entradas.some((e) => e.isIntersecting); },
    { threshold: 0.05 },
  );
  io.observe(container);

  function quadro() {
    requestAnimationFrame(quadro);
    if (!vivo) return;
    if (!reduzido) {
      const t = relogio.getElapsedTime();
      ovo.position.y = Math.sin(t * 0.8) * 0.015;
      ovo.rotation.x = Math.sin(t * 0.35) * 0.03;
      manchasMesh.position.copy(ovo.position);
      manchasMesh.rotation.copy(ovo.rotation);
    }
    renderer.render(cena, camera);
  }
  quadro();
}
