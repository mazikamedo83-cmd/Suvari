import * as THREE from 'three';

export interface ExplodeEntry {
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  deltaPos: THREE.Vector3;
  deltaRot?: THREE.Euler;
}

export interface SuvariModelParts {
  group: THREE.Group;
  explodeOffsets: ExplodeEntry[];
  disposables: Array<{ dispose: () => void }>;
  leatherMaterials: THREE.MeshStandardMaterial[];
  metalMaterials: THREE.MeshPhysicalMaterial[];
  fabricMaterials: THREE.MeshPhysicalMaterial[];
}

export function applyExplode(model: SuvariModelParts, amount: number): void {
  const t = THREE.MathUtils.clamp(amount, 0, 1);
  for (let i = 0; i < model.explodeOffsets.length; i++) {
    const entry = model.explodeOffsets[i];
    entry.mesh.position.copy(entry.basePos).addScaledVector(entry.deltaPos, t);
    if (entry.deltaRot) {
      entry.mesh.rotation.set(
        entry.baseRot.x + entry.deltaRot.x * t,
        entry.baseRot.y + entry.deltaRot.y * t,
        entry.baseRot.z + entry.deltaRot.z * t
      );
    }
  }
}

// Deterministic hash-based PRNG so textures look consistent across sessions
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, maxAniso);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** High-resolution pebbled full-grain calfskin PBR texture set (albedo tint, bump, roughness). */
function createLeatherTextures(
  baseHex: string,
  maxAniso: number
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rng = makeRng(104729);
  const baseColor = new THREE.Color(baseHex);
  const r0 = Math.round(baseColor.r * 255);
  const g0 = Math.round(baseColor.g * 255);
  const b0 = Math.round(baseColor.b * 255);

  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;
  cCtx.fillStyle = `rgb(${r0},${g0},${b0})`;
  cCtx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#5c5c5c';
  bCtx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, size, size);

  // Subtle organic hides tone variation
  for (let i = 0; i < 65; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 28 + rng() * 68;
    const grad = cCtx.createRadialGradient(x, y, 2, x, y, rad);
    const delta = rng() > 0.5 ? 14 : -14;
    grad.addColorStop(
      0,
      `rgba(${Math.max(0, Math.min(255, r0 + delta))},${Math.max(0, Math.min(255, g0 + delta))},${Math.max(0, Math.min(255, b0 + delta))},0.16)`
    );
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Dense natural pebble cells
  for (let i = 0; i < 5200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 1.6 + rng() * 3.4;
    const ry = rx * (0.72 + rng() * 0.45);
    const angle = rng() * Math.PI;
    const shade = 118 + Math.floor(rng() * 112);

    bCtx.save();
    bCtx.translate(x, y);
    bCtx.rotate(angle);
    bCtx.beginPath();
    bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    bCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    bCtx.fill();
    bCtx.restore();

    const tone = (shade - 155) * 0.22;
    cCtx.save();
    cCtx.translate(x, y);
    cCtx.rotate(angle);
    cCtx.beginPath();
    cCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    cCtx.fillStyle = `rgba(${Math.max(0, Math.min(255, r0 + tone))},${Math.max(0, Math.min(255, g0 + tone))},${Math.max(0, Math.min(255, b0 + tone))},0.35)`;
    cCtx.fill();
    cCtx.restore();

    const rShade = 128 + Math.floor((255 - shade) * 0.42);
    rCtx.save();
    rCtx.translate(x, y);
    rCtx.rotate(angle);
    rCtx.beginPath();
    rCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    rCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    rCtx.fill();
    rCtx.restore();
  }

  // Subtle horizontal edge-crease lines near V=0.08 & V=0.92 (dress belt creasing)
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, Math.floor(size * 0.08), size, 5);
  bCtx.fillRect(0, Math.floor(size * 0.91), size, 5);

  return {
    map: configureTexture(colCanvas, 5, 1, maxAniso, true),
    bumpMap: configureTexture(bumpCanvas, 5, 1, maxAniso, false),
    roughnessMap: configureTexture(roughCanvas, 5, 1, maxAniso, false),
  };
}

/** Anisotropic brushed metallic hairline texture (bump & roughness). */
function createBrushedMetalTextures(maxAniso: number): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rng = makeRng(21931);
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#404040';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const v = 104 + Math.floor(rng() * 68);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(0, y, size, 1);

    const rv = 42 + Math.floor(rng() * 54);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, size, 1);
  }
  // Fine long scratches
  for (let i = 0; i < 480; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 30 + rng() * 140;
    const v = rng() > 0.5 ? 168 : 88;
    bCtx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    bCtx.fillRect(x, y, len, 1);
  }

  return {
    bumpMap: configureTexture(bumpCanvas, 2, 2, maxAniso, false),
    roughnessMap: configureTexture(roughCanvas, 2, 2, maxAniso, false),
  };
}

/** Woven jacquard silk herringbone + subtle diamond motif PBR maps. */
function createJacquardSilkTextures(
  primaryHex: string,
  accentHex: string,
  maxAniso: number
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;
  cCtx.fillStyle = primaryHex;
  cCtx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#7a7a7a';
  rCtx.fillRect(0, 0, size, size);

  // Diagonal silk twill ribbing
  cCtx.strokeStyle = 'rgba(255,255,255,0.045)';
  bCtx.strokeStyle = '#9e9e9e';
  rCtx.strokeStyle = '#5a5a5a';
  for (let i = -size; i < size * 2; i += 6) {
    cCtx.lineWidth = 2;
    cCtx.beginPath();
    cCtx.moveTo(i, 0);
    cCtx.lineTo(i + size, size);
    cCtx.stroke();

    bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i + size, size);
    bCtx.stroke();

    rCtx.lineWidth = 1.5;
    rCtx.beginPath();
    rCtx.moveTo(i, 0);
    rCtx.lineTo(i + size, size);
    rCtx.stroke();
  }

  // Geometric Egyptian diamond jacquard lattice
  const step = 32;
  const accentCol = new THREE.Color(accentHex);
  const aR = Math.round(accentCol.r * 255);
  const aG = Math.round(accentCol.g * 255);
  const aB = Math.round(accentCol.b * 255);

  for (let y = 0; y <= size; y += step) {
    for (let x = 0; x <= size; x += step) {
      const offsetX = ((y / step) % 2 === 0 ? 0 : step * 0.5) + x;
      // Subtle diamond weave outline
      cCtx.strokeStyle = `rgba(${aR},${aG},${aB},0.28)`;
      cCtx.lineWidth = 1.25;
      cCtx.beginPath();
      cCtx.moveTo(offsetX, y - 9);
      cCtx.lineTo(offsetX + 9, y);
      cCtx.lineTo(offsetX, y + 9);
      cCtx.lineTo(offsetX - 9, y);
      cCtx.closePath();
      cCtx.stroke();

      // Tiny center woven medallion dot
      cCtx.fillStyle = `rgba(${aR},${aG},${aB},0.62)`;
      cCtx.beginPath();
      cCtx.moveTo(offsetX, y - 3.2);
      cCtx.lineTo(offsetX + 3.2, y);
      cCtx.lineTo(offsetX, y + 3.2);
      cCtx.lineTo(offsetX - 3.2, y);
      cCtx.closePath();
      cCtx.fill();

      // Raised weave bump & silk highlight
      bCtx.fillStyle = '#cfcfcf';
      bCtx.beginPath();
      bCtx.arc(offsetX, y, 3.8, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = '#383838';
      rCtx.beginPath();
      rCtx.arc(offsetX, y, 4.5, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  return {
    map: configureTexture(colCanvas, 2, 5, maxAniso, true),
    bumpMap: configureTexture(bumpCanvas, 2, 5, maxAniso, false),
    roughnessMap: configureTexture(roughCanvas, 2, 5, maxAniso, false),
  };
}

/** Subtle mineral-veined polished black onyx / obsidian stone map. */
function createOnyxTextures(
  stoneHex: string,
  maxAniso: number
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rng = makeRng(8191);
  const base = new THREE.Color(stoneHex);
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d')!;
  cCtx.fillStyle = `rgb(${Math.round(base.r * 255)},${Math.round(base.g * 255)},${Math.round(base.b * 255)})`;
  cCtx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#181818';
  rCtx.fillRect(0, 0, size, size);

  // Delicate diagonal smokey veins
  for (let v = 0; v < 7; v++) {
    cCtx.strokeStyle = v % 2 === 0 ? 'rgba(201,164,92,0.10)' : 'rgba(245,241,232,0.06)';
    cCtx.lineWidth = 0.8 + rng() * 1.4;
    cCtx.beginPath();
    let x = rng() * size * 0.4;
    let y = rng() * size;
    cCtx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += size * 0.11;
      y += (rng() - 0.5) * 32;
      cCtx.lineTo(x, y);
    }
    cCtx.stroke();
  }

  return {
    map: configureTexture(colCanvas, 1, 1, maxAniso, true),
    roughnessMap: configureTexture(roughCanvas, 1, 1, maxAniso, false),
  };
}

/** Soft radial golden spotlight glow texture for the obsidian studio floor. */
export function createRadialGlowTexture(
  innerColor = 'rgba(201, 164, 92, 0.52)',
  midColor = 'rgba(130, 95, 42, 0.18)',
  outerColor = 'rgba(9, 9, 11, 0)'
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.36, midColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft circular dust mote sprite texture for floating atmospheric gold dust. */
export function createDustSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(245, 224, 170, 0.95)');
  grad.addColorStop(0.38, 'rgba(201, 164, 92, 0.42)');
  grad.addColorStop(1, 'rgba(201, 164, 92, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Helper to loft a chamfered strap ribbon along a 3D curve (open contoured belt, not a cylinder!). */
function createLoftedStrapGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  halfHeightBase: number,
  thickness: number,
  radialOffset: number,
  taperStart = 0.88,
  taperEndFactor = 0.45
): THREE.BufferGeometry {
  // 8-point chamfered cross-section in (localOut, localUp)
  const bevel = thickness * 0.24;
  const profileBase: Array<[number, number]> = [
    [0, -1],
    [0.24, -1],
    [1 - bevel / thickness, -1],
    [1, -0.84],
    [1, 0.84],
    [1 - bevel / thickness, 1],
    [0.24, 1],
    [0, 1],
  ];
  const ringPts = profileBase.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const out = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPointAt(u, pt);
    curve.getTangentAt(u, tan).normalize();
    out.crossVectors(up, tan).normalize();

    // Rounded English-point billet tip taper at u > taperStart
    let hScale = 1.0;
    if (u > taperStart) {
      const k = (u - taperStart) / (1 - taperStart);
      hScale = Math.max(taperEndFactor, Math.sqrt(Math.max(0.08, 1 - k * k * 0.86)));
    }
    const hh = halfHeightBase * hScale;

    for (let j = 0; j < ringPts; j++) {
      const [px, py] = profileBase[j];
      const o = radialOffset + px * thickness;
      const vx = pt.x + out.x * o;
      const vy = pt.y + py * hh;
      const vz = pt.z + out.z * o;
      positions.push(vx, vy, vz);
      uvs.push(u, j / (ringPts - 1));
    }
  }

  for (let i = 0; i < segments; i++) {
    const rowA = i * ringPts;
    const rowB = (i + 1) * ringPts;
    for (let j = 0; j < ringPts; j++) {
      const nextJ = (j + 1) % ringPts;
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + nextJ;
      const d = rowA + nextJ;
      indices.push(a, b, c, a, c, d);
    }
  }

  // Cap start and end cleanly
  const capStartCenter = positions.length / 3;
  const startPt = curve.getPointAt(0);
  const startTan = curve.getTangentAt(0).normalize();
  const startOut = new THREE.Vector3().crossVectors(up, startTan).normalize();
  positions.push(
    startPt.x + startOut.x * (radialOffset + thickness * 0.5),
    startPt.y,
    startPt.z + startOut.z * (radialOffset + thickness * 0.5)
  );
  uvs.push(0, 0.5);
  for (let j = 0; j < ringPts; j++) {
    const nextJ = (j + 1) % ringPts;
    indices.push(capStartCenter, nextJ, j);
  }

  const capEndCenter = positions.length / 3;
  const endPt = curve.getPointAt(1);
  const endTan = curve.getTangentAt(1).normalize();
  const endOut = new THREE.Vector3().crossVectors(up, endTan).normalize();
  positions.push(
    endPt.x + endOut.x * (radialOffset + thickness * 0.5),
    endPt.y,
    endPt.z + endOut.z * (radialOffset + thickness * 0.5)
  );
  uvs.push(1, 0.5);
  const endRow = segments * ringPts;
  for (let j = 0; j < ringPts; j++) {
    const nextJ = (j + 1) % ringPts;
    indices.push(capEndCenter, endRow + j, endRow + nextJ);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * MODEL 1 — Realistic Open-Arc Tailored Dress Belt
 * Features chamfered full-grain calfskin strap with English-point tapered billet tip,
 * inner nubuck lining, dual-row angled InstancedMesh saddle stitches, 5 punched oval belt holes,
 * folded turnback heel tab with 2 brushed brass Chicago screw rivets, sculpted beveled brass
 * buckle frame, separate roller barrel, hinged curved prong tongue, center pivot bar,
 * stitched leather keeper loop, and diamond SUVARI brass crest medallion.
 */
export function buildBeltModel(
  leatherHex: string,
  metalHex: string,
  maxAniso: number
): SuvariModelParts {
  const group = new THREE.Group();
  const explodeOffsets: ExplodeEntry[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const leatherMaterials: THREE.MeshStandardMaterial[] = [];
  const metalMaterials: THREE.MeshPhysicalMaterial[] = [];
  const fabricMaterials: THREE.MeshPhysicalMaterial[] = [];

  const leatherTex = createLeatherTextures(leatherHex, maxAniso);
  const brushTex = createBrushedMetalTextures(maxAniso);
  disposables.push(
    leatherTex.map,
    leatherTex.bumpMap,
    leatherTex.roughnessMap,
    brushTex.bumpMap,
    brushTex.roughnessMap
  );

  const leatherMat = new THREE.MeshStandardMaterial({
    map: leatherTex.map,
    bumpMap: leatherTex.bumpMap,
    bumpScale: 0.016,
    roughnessMap: leatherTex.roughnessMap,
    roughness: 0.62,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  const backingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1c130e'),
    bumpMap: leatherTex.bumpMap,
    bumpScale: 0.008,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const edgePaintMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(leatherHex).multiplyScalar(0.32),
    roughness: 0.34,
    metalness: 0.08,
  });

  const holeWellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#09090b'),
    roughness: 0.95,
    metalness: 0.0,
  });

  const stitchMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b49664'),
    roughness: 0.88,
    metalness: 0.02,
  });

  const metalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(metalHex),
    metalness: 0.97,
    roughness: 0.2,
    anisotropy: 0.78,
    anisotropyRotation: Math.PI * 0.5,
    bumpMap: brushTex.bumpMap,
    bumpScale: 0.0045,
    roughnessMap: brushTex.roughnessMap,
    clearcoat: 0.28,
    clearcoatRoughness: 0.18,
  });

  leatherMaterials.push(leatherMat);
  metalMaterials.push(metalMat);
  disposables.push(leatherMat, backingMat, edgePaintMat, holeWellMat, stitchMat, metalMat);

  // Open sculpted elliptical dress-belt sweep (front open toward viewer so buckle & tip shine!)
  const ctrlPts: THREE.Vector3[] = [];
  const totalCtrl = 18;
  const rx = 1.48;
  const rz = 0.96;
  const startAngle = -0.34; // heel end (front-right from viewer)
  const endAngle = Math.PI * 2 - 0.66; // tapered tip swings gracefully to front-left
  // Wait: draw buckle at front-center-left and tip wrapping cleanly near front-center-right
  for (let i = 0; i <= totalCtrl; i++) {
    const t = i / totalCtrl;
    const angle = startAngle + t * (endAngle - startAngle);
    const radialBreath = Math.sin(t * Math.PI) * 0.08;
    const x = Math.cos(angle) * (rx + radialBreath);
    const z = Math.sin(angle) * (rz + radialBreath * 0.7);
    const y = Math.sin(t * Math.PI) * 0.04;
    ctrlPts.push(new THREE.Vector3(x, y, z));
  }
  const strapCurve = new THREE.CatmullRomCurve3(ctrlPts, false, 'centripetal', 0.5);

  const halfH = 0.175;
  const outerThickness = 0.056;
  const liningThickness = 0.028;

  // 1. Primary outer full-grain calfskin strap
  const outerStrapGeo = createLoftedStrapGeometry(
    strapCurve,
    128,
    halfH,
    outerThickness,
    0.0,
    0.89,
    0.26
  );
  disposables.push(outerStrapGeo);
  const outerStrap = new THREE.Mesh(outerStrapGeo, leatherMat);
  outerStrap.castShadow = true;
  outerStrap.receiveShadow = true;
  group.add(outerStrap);
  explodeOffsets.push({
    mesh: outerStrap,
    basePos: outerStrap.position.clone(),
    baseRot: outerStrap.rotation.clone(),
    deltaPos: new THREE.Vector3(0, 0.28, -0.32),
  });

  // 2. Separate inner nubuck suede lining layer
  const liningGeo = createLoftedStrapGeometry(
    strapCurve,
    112,
    halfH * 0.94,
    liningThickness,
    -liningThickness - 0.004,
    0.9,
    0.3
  );
  disposables.push(liningGeo);
  const liningMesh = new THREE.Mesh(liningGeo, backingMat);
  liningMesh.castShadow = true;
  liningMesh.receiveShadow = true;
  group.add(liningMesh);
  explodeOffsets.push({
    mesh: liningMesh,
    basePos: liningMesh.position.clone(),
    baseRot: liningMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(0, -0.58, -0.18),
  });

  // 3. Dual-row angled InstancedMesh saddle stitches (attached to outer strap group)
  const stitchCount = 94;
  const stitchGeo = new THREE.CapsuleGeometry(0.0085, 0.056, 3, 6);
  stitchGeo.rotateZ(Math.PI / 2);
  disposables.push(stitchGeo);
  const stitchInst = new THREE.InstancedMesh(stitchGeo, stitchMat, stitchCount * 2);
  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const sPt = new THREE.Vector3();
  const sTan = new THREE.Vector3();
  const sOut = new THREE.Vector3();
  let sIdx = 0;

  for (let i = 0; i < stitchCount; i++) {
    const u = 0.03 + (i / (stitchCount - 1)) * 0.875;
    strapCurve.getPointAt(u, sPt);
    strapCurve.getTangentAt(u, sTan).normalize();
    sOut.crossVectors(up, sTan).normalize();

    let hScale = 1.0;
    if (u > 0.89) {
      const k = (u - 0.89) / 0.11;
      hScale = Math.max(0.45, Math.sqrt(Math.max(0.15, 1 - k * k * 0.86)));
    }
    const stitchY = (halfH - 0.034) * hScale;

    for (const sign of [-1, 1]) {
      dummy.position.set(
        sPt.x + sOut.x * (outerThickness + 0.002),
        sPt.y + sign * stitchY,
        sPt.z + sOut.z * (outerThickness + 0.002)
      );
      dummy.lookAt(
        dummy.position.x + sOut.x,
        dummy.position.y,
        dummy.position.z + sOut.z
      );
      // Authentic slanted saddle-stitch rake angle
      dummy.rotateZ(sign * 0.22);
      dummy.updateMatrix();
      stitchInst.setMatrixAt(sIdx++, dummy.matrix);
    }
  }
  stitchInst.instanceMatrix.needsUpdate = true;
  stitchInst.computeBoundingSphere();
  outerStrap.add(stitchInst);

  // 4. Five punched oval belt holes seated along the billet end
  const holesGroup = new THREE.Group();
  const holeGeo = new THREE.CylinderGeometry(0.036, 0.036, outerThickness + 0.045, 16);
  holeGeo.rotateX(Math.PI / 2);
  holeGeo.scale(1.38, 0.86, 1.0);
  const rimGeo = new THREE.TorusGeometry(0.038, 0.007, 8, 18);
  rimGeo.scale(1.38, 0.86, 1.0);
  disposables.push(holeGeo, rimGeo);

  for (let i = 0; i < 5; i++) {
    const u = 0.72 + i * 0.039;
    const hPt = strapCurve.getPointAt(u);
    const hTan = strapCurve.getTangentAt(u).normalize();
    const hOut = new THREE.Vector3().crossVectors(up, hTan).normalize();

    const holeUnit = new THREE.Group();
    holeUnit.position.set(
      hPt.x + hOut.x * (outerThickness * 0.5),
      hPt.y,
      hPt.z + hOut.z * (outerThickness * 0.5)
    );
    holeUnit.lookAt(holeUnit.position.x + hOut.x, holeUnit.position.y, holeUnit.position.z + hOut.z);

    const well = new THREE.Mesh(holeGeo, holeWellMat);
    const rim = new THREE.Mesh(rimGeo, edgePaintMat);
    rim.position.z = outerThickness * 0.5 + 0.003;
    holeUnit.add(well, rim);
    holesGroup.add(holeUnit);
  }
  outerStrap.add(holesGroup);

  // Heel orientation frame (where buckle, keeper, turnback tab, and rivets attach)
  const heelPt = strapCurve.getPointAt(0);
  const heelTan = strapCurve.getTangentAt(0).normalize();
  const heelOut = new THREE.Vector3().crossVectors(up, heelTan).normalize();

  // Construct orthonormal basis for heel hardware
  const heelAnchor = new THREE.Group();
  heelAnchor.position.copy(heelPt);
  const rotMat = new THREE.Matrix4().makeBasis(heelTan, up, heelOut);
  heelAnchor.quaternion.setFromRotationMatrix(rotMat);
  group.add(heelAnchor);

  // 5. Folded leather turnback tab at heel
  const tabGeo = new THREE.BoxGeometry(0.4, halfH * 1.94, 0.044);
  disposables.push(tabGeo);
  const tabMesh = new THREE.Mesh(tabGeo, leatherMat);
  tabMesh.position.set(0.21, 0, outerThickness + 0.026);
  tabMesh.castShadow = true;
  heelAnchor.add(tabMesh);
  explodeOffsets.push({
    mesh: tabMesh,
    basePos: tabMesh.position.clone(),
    baseRot: tabMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(0.08, 0.14, 0.52),
  });

  // 6. Dual brushed brass Chicago screw rivets securing heel tab
  const rivetGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.034, 24);
  rivetGeo.rotateX(Math.PI / 2);
  const slotGeo = new THREE.BoxGeometry(0.056, 0.008, 0.014);
  disposables.push(rivetGeo, slotGeo);

  [-0.085, 0.085].forEach((yOff, idx) => {
    const rivet = new THREE.Group();
    const cap = new THREE.Mesh(rivetGeo, metalMat);
    const slot = new THREE.Mesh(slotGeo, holeWellMat);
    slot.position.z = 0.014;
    rivet.add(cap, slot);
    rivet.position.set(0.25, yOff, outerThickness + 0.056);
    heelAnchor.add(rivet);
    explodeOffsets.push({
      mesh: rivet,
      basePos: rivet.position.clone(),
      baseRot: rivet.rotation.clone(),
      deltaPos: new THREE.Vector3(0.05, yOff * 1.4, 0.96 + idx * 0.16),
      deltaRot: new THREE.Euler(0, 0, Math.PI * 0.5),
    });
  });

  // 7. Hollow beveled leather keeper loop + saddle stitches + faceted brass medallion
  const keeperGroup = new THREE.Group();
  const kw = 0.21;
  const kh = halfH + 0.065;
  const kd = outerThickness + liningThickness + 0.088;
  const wall = 0.036;
  const kOuter = new THREE.Shape();
  kOuter.moveTo(-kd / 2, -kh);
  kOuter.lineTo(kd / 2, -kh);
  kOuter.lineTo(kd / 2, kh);
  kOuter.lineTo(-kd / 2, kh);
  kOuter.closePath();
  const kInner = new THREE.Path();
  kInner.moveTo(-kd / 2 + wall, -kh + wall);
  kInner.lineTo(kd / 2 - wall, -kh + wall);
  kInner.lineTo(kd / 2 - wall, kh - wall);
  kInner.lineTo(-kd / 2 + wall, kh - wall);
  kInner.closePath();
  kOuter.holes.push(kInner);
  const loopGeo = new THREE.ExtrudeGeometry(kOuter, {
    depth: kw,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  loopGeo.center();
  loopGeo.rotateY(Math.PI / 2);
  disposables.push(loopGeo);
  const keeperMesh = new THREE.Mesh(loopGeo, leatherMat);
  keeperMesh.castShadow = true;
  keeperGroup.add(keeperMesh);

  const keeperBandGeo = new THREE.BoxGeometry(kw * 0.86, 0.015, kd + 0.022);
  disposables.push(keeperBandGeo);
  for (const sY of [-kh + 0.055, kh - 0.055]) {
    const kStitch = new THREE.Mesh(keeperBandGeo, stitchMat);
    kStitch.position.y = sY;
    keeperGroup.add(kStitch);
  }
  keeperGroup.position.set(0.56, 0, outerThickness * 0.35);
  heelAnchor.add(keeperGroup);
  explodeOffsets.push({
    mesh: keeperGroup,
    basePos: keeperGroup.position.clone(),
    baseRot: keeperGroup.rotation.clone(),
    deltaPos: new THREE.Vector3(0.18, 0.72, 0.62),
    deltaRot: new THREE.Euler(0.16, 0.24, -0.14),
  });

  // Diamond brass crest medallion on keeper loop
  const crestShape = new THREE.Shape();
  crestShape.moveTo(0, 0.095);
  crestShape.lineTo(0.068, 0);
  crestShape.lineTo(0, -0.095);
  crestShape.lineTo(-0.068, 0);
  crestShape.closePath();
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  crestGeo.center();
  disposables.push(crestGeo);
  const crestMedallion = new THREE.Mesh(crestGeo, metalMat);
  crestMedallion.position.set(0.56, 0, outerThickness * 0.35 + kd * 0.5 + 0.022);
  heelAnchor.add(crestMedallion);
  explodeOffsets.push({
    mesh: crestMedallion,
    basePos: crestMedallion.position.clone(),
    baseRot: crestMedallion.rotation.clone(),
    deltaPos: new THREE.Vector3(0.26, 1.05, 1.15),
    deltaRot: new THREE.Euler(0, 0.45, Math.PI * 0.25),
  });

  // 8. Sculpted beveled solid brass buckle frame (proportioned to 35mm strap!)
  const bOuter = new THREE.Shape();
  const bw = 0.36;
  const bh = 0.245;
  const ch = 0.065;
  bOuter.moveTo(-bw + ch, -bh);
  bOuter.lineTo(bw - ch, -bh);
  bOuter.lineTo(bw, -bh + ch);
  bOuter.lineTo(bw, bh - ch);
  bOuter.lineTo(bw - ch, bh);
  bOuter.lineTo(-bw + ch, bh);
  bOuter.lineTo(-bw, bh - ch);
  bOuter.lineTo(-bw, -bh + ch);
  bOuter.closePath();

  const bHole = new THREE.Path();
  const iw = 0.235;
  const ih = 0.16;
  const ich = 0.036;
  bHole.moveTo(-iw + ich, -ih);
  bHole.lineTo(iw - ich, -ih);
  bHole.lineTo(iw, -ih + ich);
  bHole.lineTo(iw, ih - ich);
  bHole.lineTo(iw - ich, ih);
  bHole.lineTo(-iw + ich, ih);
  bHole.lineTo(-iw, ih - ich);
  bHole.lineTo(-iw, -ih + ich);
  bHole.closePath();
  bOuter.holes.push(bHole);

  const frameGeo = new THREE.ExtrudeGeometry(bOuter, {
    depth: 0.072,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.018,
    bevelThickness: 0.018,
  });
  frameGeo.center();
  disposables.push(frameGeo);

  const buckleFrame = new THREE.Mesh(frameGeo, metalMat);
  buckleFrame.position.set(-0.28, 0, outerThickness * 0.52 + 0.018);
  buckleFrame.castShadow = true;
  heelAnchor.add(buckleFrame);
  explodeOffsets.push({
    mesh: buckleFrame,
    basePos: buckleFrame.position.clone(),
    baseRot: buckleFrame.rotation.clone(),
    deltaPos: new THREE.Vector3(-0.88, 0.2, 0.72),
    deltaRot: new THREE.Euler(0.18, -0.32, 0.08),
  });

  // 9. Separate roller barrel spinning on front edge of buckle frame
  const rollerGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.34, 24);
  disposables.push(rollerGeo);
  const rollerMesh = new THREE.Mesh(rollerGeo, metalMat);
  rollerMesh.position.set(-0.58, 0, outerThickness * 0.52 + 0.018);
  rollerMesh.castShadow = true;
  heelAnchor.add(rollerMesh);
  explodeOffsets.push({
    mesh: rollerMesh,
    basePos: rollerMesh.position.clone(),
    baseRot: rollerMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(-1.32, -0.16, 0.98),
    deltaRot: new THREE.Euler(0, 0, Math.PI * 0.35),
  });

  // 10. Center pivot pin bar
  const pivotBarGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.44, 18);
  disposables.push(pivotBarGeo);
  const pivotBar = new THREE.Mesh(pivotBarGeo, metalMat);
  pivotBar.position.set(-0.04, 0, outerThickness * 0.52 + 0.018);
  heelAnchor.add(pivotBar);
  explodeOffsets.push({
    mesh: pivotBar,
    basePos: pivotBar.position.clone(),
    baseRot: pivotBar.rotation.clone(),
    deltaPos: new THREE.Vector3(-0.44, -0.58, 0.48),
  });

  // 11. Curved forged prong tongue
  const prongCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.18, 0, 0.042),
    new THREE.Vector3(-0.42, 0, 0.068),
    new THREE.Vector3(-0.58, 0, 0.012),
  ]);
  const prongGeo = new THREE.TubeGeometry(prongCurve, 22, 0.02, 12, false);
  disposables.push(prongGeo);
  const prongMesh = new THREE.Mesh(prongGeo, metalMat);
  prongMesh.position.set(-0.04, 0, outerThickness * 0.52 + 0.022);
  prongMesh.castShadow = true;
  heelAnchor.add(prongMesh);
  explodeOffsets.push({
    mesh: prongMesh,
    basePos: prongMesh.position.clone(),
    baseRot: prongMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(-0.58, 0.65, 1.18),
    deltaRot: new THREE.Euler(0, -0.3, -0.18),
  });

  // Rotate slightly so the buckle + tapered billet holes face hero camera cleanly
  group.rotation.y = Math.PI * 0.42;

  // Ground cleanly at Y = 0
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  group.position.y = -box.min.y + 0.04;

  return { group, explodeOffsets, disposables, leatherMaterials, metalMaterials, fabricMaterials };
}

/**
 * MODEL 2 — Realistic Sculpted Jacquard Silk Necktie
 * Features volumetric folded Windsor knot with dimple pinch, curved collar neckband loop,
 * contoured draping 8cm front blade with center pleat ridge, self-tipping silk lining bevel,
 * narrow rear tail blade, woven keeper loop, and gold bar-tack anchor stitch.
 */
export function buildNecktieModel(
  silkHex: string,
  accentHex: string,
  maxAniso: number
): SuvariModelParts {
  const group = new THREE.Group();
  const explodeOffsets: ExplodeEntry[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const fabricMaterials: THREE.MeshPhysicalMaterial[] = [];
  const metalMaterials: THREE.MeshPhysicalMaterial[] = [];

  const silkTex = createJacquardSilkTextures(silkHex, accentHex, maxAniso);
  const brushTex = createBrushedMetalTextures(maxAniso);
  disposables.push(silkTex.map, silkTex.bumpMap, silkTex.roughnessMap, brushTex.bumpMap, brushTex.roughnessMap);

  const silkMat = new THREE.MeshPhysicalMaterial({
    map: silkTex.map,
    bumpMap: silkTex.bumpMap,
    bumpScale: 0.018,
    roughnessMap: silkTex.roughnessMap,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.35,
    sheen: 0.32,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(accentHex).multiplyScalar(0.65),
    side: THREE.DoubleSide,
  });

  const liningMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(silkHex).multiplyScalar(0.45),
    roughness: 0.72,
    metalness: 0.04,
    envMapIntensity: 0.28,
    sheen: 0.25,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(accentHex).multiplyScalar(0.5),
    side: THREE.DoubleSide,
  });

  const goldThreadMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentHex),
    metalness: 0.92,
    roughness: 0.25,
    bumpMap: brushTex.bumpMap,
    bumpScale: 0.003,
  });

  fabricMaterials.push(silkMat, liningMat);
  metalMaterials.push(goldThreadMat);
  disposables.push(silkMat, liningMat, goldThreadMat);

  // Build sculpted front blade mesh with subtle convex roll, drape wave & pointed diamond tip
  const buildBladeGeometry = (
    topY: number,
    tipStartY: number,
    bottomY: number,
    topHalfW: number,
    maxHalfW: number,
    depthThickness: number,
    waveAmp: number,
    dimpleStrength: number
  ): THREE.BufferGeometry => {
    const rows = 36;
    const cols = 16;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      const y = THREE.MathUtils.lerp(topY, bottomY, v);

      let hw: number;
      if (y > tipStartY) {
        const k = (topY - y) / (topY - tipStartY);
        hw = THREE.MathUtils.lerp(topHalfW, maxHalfW, Math.pow(k, 0.92));
      } else {
        const k = (tipStartY - y) / (tipStartY - bottomY);
        hw = maxHalfW * Math.max(0.0, 1 - k);
      }

      // Gentle graceful fabric S-drape forward/back
      const drapeZ = Math.sin(v * Math.PI * 1.15) * waveAmp;
      const dimpleDecay = Math.exp(-v * 6.5) * dimpleStrength;

      // Front face (cols+1 verts) + Back face (cols+1 verts) for realistic cloth volume
      for (let side = 0; side < 2; side++) {
        const zSign = side === 0 ? 1 : -1;
        for (let c = 0; c <= cols; c++) {
          const u = c / cols;
          const xNorm = u * 2 - 1; // -1 .. 1
          const x = xNorm * hw;
          // Convex cushion across blade width + pinched Windsor dimple near top
          const edgeRoll = Math.sqrt(Math.max(0.02, 1 - xNorm * xNorm * 0.92));
          const dimple = side === 0 ? -Math.exp(-xNorm * xNorm * 9.5) * dimpleDecay : 0;
          const z = drapeZ + zSign * depthThickness * edgeRoll + dimple;
          positions.push(x, y, z);
          uvs.push(u * 0.65 + (side === 1 ? 0.2 : 0), v * 1.0);
        }
      }
    }

    const rowStride = (cols + 1) * 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Front face
        const fA = r * rowStride + c;
        const fB = (r + 1) * rowStride + c;
        const fC = (r + 1) * rowStride + c + 1;
        const fD = r * rowStride + c + 1;
        indices.push(fA, fB, fC, fA, fC, fD);

        // Back face (reversed winding)
        const bOff = cols + 1;
        const bA = r * rowStride + bOff + c;
        const bB = (r + 1) * rowStride + bOff + c;
        const bC = (r + 1) * rowStride + bOff + c + 1;
        const bD = r * rowStride + bOff + c + 1;
        indices.push(bA, bC, bB, bA, bD, bC);
      }

      // Stitch left and right folded cloth seams cleanly
      const lF0 = r * rowStride;
      const lF1 = (r + 1) * rowStride;
      const lB0 = r * rowStride + (cols + 1);
      const lB1 = (r + 1) * rowStride + (cols + 1);
      indices.push(lF0, lB0, lB1, lF0, lB1, lF1);

      const rF0 = r * rowStride + cols;
      const rF1 = (r + 1) * rowStride + cols;
      const rB0 = r * rowStride + cols * 2 + 1;
      const rB1 = (r + 1) * rowStride + cols * 2 + 1;
      indices.push(rF0, rF1, rB1, rF0, rB1, rB0);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // 1. Front Main Blade (8cm classic taper with top dimple fold)
  const frontBladeGeo = buildBladeGeometry(1.18, -0.78, -1.24, 0.145, 0.42, 0.042, 0.11, 0.068);
  disposables.push(frontBladeGeo);
  const frontBlade = new THREE.Mesh(frontBladeGeo, silkMat);
  frontBlade.castShadow = true;
  frontBlade.receiveShadow = true;
  group.add(frontBlade);
  explodeOffsets.push({
    mesh: frontBlade,
    basePos: frontBlade.position.clone(),
    baseRot: frontBlade.rotation.clone(),
    deltaPos: new THREE.Vector3(-0.06, -0.05, 0.3),
    deltaRot: new THREE.Euler(0.03, -0.08, 0.01),
  });

  // 2. Self-Tipping Silk Lining Layer peeking behind blade
  const liningGeo = buildBladeGeometry(-0.18, -0.78, -1.21, 0.28, 0.385, 0.022, 0.1, 0);
  disposables.push(liningGeo);
  const liningMesh = new THREE.Mesh(liningGeo, liningMat);
  liningMesh.position.z = -0.056;
  group.add(liningMesh);
  explodeOffsets.push({
    mesh: liningMesh,
    basePos: liningMesh.position.clone(),
    baseRot: liningMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(0.28, -0.08, -0.06),
    deltaRot: new THREE.Euler(0, 0.12, -0.02),
  });

  // 3. Sculpted Windsor Knot with Recessed Dimple
  const knotRows = 16;
  const knotCols = 24;
  const kPos: number[] = [];
  const kUv: number[] = [];
  const kIdx: number[] = [];
  for (let r = 0; r <= knotRows; r++) {
    const v = r / knotRows;
    const y = THREE.MathUtils.lerp(1.56, 1.08, v);
    const rx = THREE.MathUtils.lerp(0.28, 0.155, Math.pow(v, 0.85));
    const rz = THREE.MathUtils.lerp(0.145, 0.125, v);
    for (let c = 0; c <= knotCols; c++) {
      const u = c / knotCols;
      const theta = u * Math.PI * 2;
      const nx = Math.cos(theta);
      const nz = Math.sin(theta);
      // Iconic Windsor knot dimple crease on lower front
      const frontMask = Math.max(0, nz);
      const dimple = Math.exp(-nx * nx * 7.5) * frontMask * Math.pow(v, 1.6) * 0.052;
      kPos.push(nx * rx, y, nz * rz - dimple + 0.04);
      kUv.push(u * 0.8, v * 0.45);
    }
  }
  for (let r = 0; r < knotRows; r++) {
    for (let c = 0; c < knotCols; c++) {
      const a = r * (knotCols + 1) + c;
      const b = (r + 1) * (knotCols + 1) + c;
      const d = a + 1;
      const e = b + 1;
      kIdx.push(a, b, e, a, e, d);
    }
  }
  const knotGeo = new THREE.BufferGeometry();
  knotGeo.setAttribute('position', new THREE.Float32BufferAttribute(kPos, 3));
  knotGeo.setAttribute('uv', new THREE.Float32BufferAttribute(kUv, 2));
  knotGeo.setIndex(kIdx);
  knotGeo.computeVertexNormals();
  disposables.push(knotGeo);
  const knotMesh = new THREE.Mesh(knotGeo, silkMat);
  knotMesh.castShadow = true;
  group.add(knotMesh);
  explodeOffsets.push({
    mesh: knotMesh,
    basePos: knotMesh.position.clone(),
    baseRot: knotMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(0, 0.34, 0.14),
    deltaRot: new THREE.Euler(-0.08, 0.08, 0),
  });

  // 4. Curved Collar Neckband Loop arcing cleanly behind the knot
  const neckCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.18, 1.44, -0.02),
      new THREE.Vector3(-0.56, 1.62, -0.34),
      new THREE.Vector3(-0.48, 1.72, -0.82),
      new THREE.Vector3(0.0, 1.74, -1.0),
      new THREE.Vector3(0.48, 1.72, -0.82),
      new THREE.Vector3(0.56, 1.62, -0.34),
      new THREE.Vector3(0.18, 1.44, -0.02),
    ],
    false
  );
  const neckGeo = createLoftedStrapGeometry(neckCurve, 64, 0.088, 0.036, 0, 1.0, 1.0);
  disposables.push(neckGeo);
  const neckBand = new THREE.Mesh(neckGeo, silkMat);
  neckBand.castShadow = true;
  group.add(neckBand);
  explodeOffsets.push({
    mesh: neckBand,
    basePos: neckBand.position.clone(),
    baseRot: neckBand.rotation.clone(),
    deltaPos: new THREE.Vector3(0, 0.44, -0.38),
    deltaRot: new THREE.Euler(-0.12, 0, 0),
  });

  // 5. Rear Narrow Tail Blade peeking behind main blade
  const tailGeo = buildBladeGeometry(1.12, -0.45, -0.76, 0.11, 0.21, 0.024, 0.05, 0);
  disposables.push(tailGeo);
  const tailBlade = new THREE.Mesh(tailGeo, silkMat);
  tailBlade.position.set(0.16, 0.08, -0.14);
  tailBlade.rotation.z = -0.09;
  tailBlade.castShadow = true;
  group.add(tailBlade);
  explodeOffsets.push({
    mesh: tailBlade,
    basePos: tailBlade.position.clone(),
    baseRot: tailBlade.rotation.clone(),
    deltaPos: new THREE.Vector3(0.46, 0.02, -0.26),
    deltaRot: new THREE.Euler(0, -0.14, -0.08),
  });

  // 6. Woven Back Keeper Loop (Passantino)
  const keeperGeo = new THREE.TorusGeometry(0.16, 0.028, 10, 28);
  keeperGeo.scale(1.55, 0.42, 0.72);
  disposables.push(keeperGeo);
  const keeperLoop = new THREE.Mesh(keeperGeo, liningMat);
  keeperLoop.position.set(0, -0.14, -0.095);
  group.add(keeperLoop);
  explodeOffsets.push({
    mesh: keeperLoop,
    basePos: keeperLoop.position.clone(),
    baseRot: keeperLoop.rotation.clone(),
    deltaPos: new THREE.Vector3(-0.42, -0.06, -0.2),
    deltaRot: new THREE.Euler(0, 0.25, 0),
  });

  // 7. Signature Gold Bar-Tack Stitch Accent near front blade tip
  const bartackGeo = new THREE.CapsuleGeometry(0.011, 0.072, 4, 8);
  bartackGeo.rotateZ(Math.PI / 2);
  disposables.push(bartackGeo);
  const barTack = new THREE.Mesh(bartackGeo, goldThreadMat);
  barTack.position.set(0, -0.96, 0.045);
  group.add(barTack);
  explodeOffsets.push({
    mesh: barTack,
    basePos: barTack.position.clone(),
    baseRot: barTack.rotation.clone(),
    deltaPos: new THREE.Vector3(0, -0.14, 0.45),
    deltaRot: new THREE.Euler(0, 0, Math.PI * 0.12),
  });

  // Center necktie vertically around Y = 0 so it frames cleanly in both Cinema and Atelier
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const centerY = (box.min.y + box.max.y) * 0.5;
  group.position.y = -centerY;

  return { group, explodeOffsets, disposables, leatherMaterials: [], metalMaterials, fabricMaterials };
}

/**
 * MODEL 3 — Sculpted Architectural Multi-Part Lapel Pin
 * Stepped octagonal gold bezel, recessed obsidian enamel collar ring, faceted pyramid crest,
 * micro-faceted center cabochon stud, rear collar flange, fluted tapered needle stem,
 * and grooved knurled clutch backing cap with InstancedMesh ribs & spring wing ears.
 */
export function buildLapelPinModel(
  metalHex: string,
  maxAniso: number
): SuvariModelParts {
  const group = new THREE.Group();
  const explodeOffsets: ExplodeEntry[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const metalMaterials: THREE.MeshPhysicalMaterial[] = [];

  const brushTex = createBrushedMetalTextures(maxAniso);
  const onyxTex = createOnyxTextures('#0e0e11', maxAniso);
  disposables.push(brushTex.bumpMap, brushTex.roughnessMap, onyxTex.map, onyxTex.roughnessMap);

  const metalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(metalHex),
    metalness: 0.98,
    roughness: 0.19,
    anisotropy: 0.82,
    anisotropyRotation: 0,
    bumpMap: brushTex.bumpMap,
    bumpScale: 0.004,
    roughnessMap: brushTex.roughnessMap,
    clearcoat: 0.42,
    clearcoatRoughness: 0.14,
  });

  const enamelMat = new THREE.MeshPhysicalMaterial({
    map: onyxTex.map,
    roughnessMap: onyxTex.roughnessMap,
    roughness: 0.09,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0,
  });

  metalMaterials.push(metalMat);
  disposables.push(metalMat, enamelMat);

  // Helper to build beveled octagonal ring shape
  const makeOctagonShape = (outerR: number, innerR?: number): THREE.Shape => {
    const sh = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * outerR;
      const y = Math.sin(a) * outerR;
      if (i === 0) sh.moveTo(x, y);
      else sh.lineTo(x, y);
    }
    sh.closePath();
    if (innerR && innerR > 0) {
      const hole = new THREE.Path();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const x = Math.cos(a) * innerR;
        const y = Math.sin(a) * innerR;
        if (i === 0) hole.moveTo(x, y);
        else hole.lineTo(x, y);
      }
      hole.closePath();
      sh.holes.push(hole);
    }
    return sh;
  };

  // 1. Stepped architectural octagonal outer bezel frame
  const bezelGeo = new THREE.ExtrudeGeometry(makeOctagonShape(0.86, 0.56), {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  bezelGeo.center();
  disposables.push(bezelGeo);
  const bezelMesh = new THREE.Mesh(bezelGeo, metalMat);
  bezelMesh.position.set(0, 1.05, 0.25);
  bezelMesh.castShadow = true;
  group.add(bezelMesh);
  explodeOffsets.push({
    mesh: bezelMesh,
    basePos: bezelMesh.position.clone(),
    baseRot: bezelMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(0, 0, 0.22),
    deltaRot: new THREE.Euler(0, 0, Math.PI * 0.125),
  });

  // 2. Recessed obsidian onyx enamel ring
  const enamelGeo = new THREE.ExtrudeGeometry(makeOctagonShape(0.62, 0.26), {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  enamelGeo.center();
  disposables.push(enamelGeo);
  const enamelMesh = new THREE.Mesh(enamelGeo, enamelMat);
  enamelMesh.position.set(0, 1.05, 0.34);
  group.add(enamelMesh);
  explodeOffsets.push({
    mesh: enamelMesh,
    basePos: enamelMesh.position.clone(),
    baseRot: enamelMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(0, 0, 0.68),
  });

  // 3. Raised sculpted Egyptian pyramid crest core
  const pyramidGeo = new THREE.CylinderGeometry(0.11, 0.39, 0.26, 4);
  pyramidGeo.rotateX(Math.PI / 2);
  pyramidGeo.rotateZ(Math.PI / 4);
  disposables.push(pyramidGeo);
  const pyramidMesh = new THREE.Mesh(pyramidGeo, metalMat);
  pyramidMesh.position.set(0, 1.05, 0.44);
  pyramidMesh.castShadow = true;
  group.add(pyramidMesh);
  explodeOffsets.push({
    mesh: pyramidMesh,
    basePos: pyramidMesh.position.clone(),
    baseRot: pyramidMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(0, 0, 1.16),
    deltaRot: new THREE.Euler(0, 0, -Math.PI * 0.25),
  });

  // 4. Micro-faceted center onyx/diamond cabochon stud
  const studGeo = new THREE.OctahedronGeometry(0.125, 0);
  disposables.push(studGeo);
  const studMesh = new THREE.Mesh(studGeo, enamelMat);
  studMesh.position.set(0, 1.05, 0.64);
  group.add(studMesh);
  explodeOffsets.push({
    mesh: studMesh,
    basePos: studMesh.position.clone(),
    baseRot: studMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(0, 0, 1.62),
    deltaRot: new THREE.Euler(0.35, 0.4, 0),
  });

  // 5. Rear stepped backing plate & soldered collar flange
  const flangeGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.76, 0.0),
      new THREE.Vector2(0.76, 0.07),
      new THREE.Vector2(0.28, 0.14),
      new THREE.Vector2(0.16, 0.22),
      new THREE.Vector2(0.0, 0.22),
    ],
    32
  );
  flangeGeo.rotateX(-Math.PI / 2);
  disposables.push(flangeGeo);
  const flangeMesh = new THREE.Mesh(flangeGeo, metalMat);
  flangeMesh.position.set(0, 1.05, 0.12);
  group.add(flangeMesh);
  explodeOffsets.push({
    mesh: flangeMesh,
    basePos: flangeMesh.position.clone(),
    baseRot: flangeMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(0, 0, -0.34),
  });

  // 6. Long tapered fluted needle stem
  const stemGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.008, 0.06),
      new THREE.Vector2(0.036, 0.22),
      new THREE.Vector2(0.036, 1.62),
      new THREE.Vector2(0.062, 1.64),
      new THREE.Vector2(0.0, 1.64),
    ],
    24
  );
  stemGeo.rotateX(Math.PI / 2);
  disposables.push(stemGeo);
  const stemMesh = new THREE.Mesh(stemGeo, metalMat);
  stemMesh.position.set(0, 1.05, -1.62);
  stemMesh.castShadow = true;
  group.add(stemMesh);
  explodeOffsets.push({
    mesh: stemMesh,
    basePos: stemMesh.position.clone(),
    baseRot: stemMesh.rotation.clone(),
    deltaPos: new THREE.Vector3(0, 0, -0.82),
  });

  // 7. Precision knurled clutch backing cap with InstancedMesh grip ribs & pinch wings
  const clutchGroup = new THREE.Group();
  const clutchBodyGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.25, 0.11),
      new THREE.Vector2(0.19, 0.16),
      new THREE.Vector2(0.2, 0.34),
      new THREE.Vector2(0.14, 0.42),
      new THREE.Vector2(0.0, 0.44),
    ],
    32
  );
  clutchBodyGeo.rotateX(-Math.PI / 2);
  disposables.push(clutchBodyGeo);
  const clutchBody = new THREE.Mesh(clutchBodyGeo, metalMat);
  clutchGroup.add(clutchBody);

  // Knurled grip ribs around clutch body
  const ribCount = 24;
  const ribGeo = new THREE.BoxGeometry(0.016, 0.022, 0.16);
  disposables.push(ribGeo);
  const ribInst = new THREE.InstancedMesh(ribGeo, metalMat, ribCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.195, Math.sin(a) * 0.195, -0.25);
    dummy.rotation.set(0, 0, a);
    dummy.updateMatrix();
    ribInst.setMatrixAt(i, dummy.matrix);
  }
  ribInst.instanceMatrix.needsUpdate = true;
  ribInst.computeBoundingSphere();
  clutchGroup.add(ribInst);

  // Delicate spring pinch wing ears
  const wingGeo = new THREE.BoxGeometry(0.16, 0.06, 0.036);
  disposables.push(wingGeo);
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, metalMat);
    wing.position.set(s * 0.28, 0, -0.06);
    wing.rotation.z = s * 0.2;
    clutchGroup.add(wing);
  }

  clutchGroup.position.set(0, 1.05, -1.24);
  group.add(clutchGroup);
  explodeOffsets.push({
    mesh: clutchGroup,
    basePos: clutchGroup.position.clone(),
    baseRot: clutchGroup.rotation.clone(),
    deltaPos: new THREE.Vector3(0, 0, -1.48),
    deltaRot: new THREE.Euler(0, 0, Math.PI * 0.25),
  });

  // Present at graceful sculptural 3/4 diagonal angle
  group.rotation.y = -0.45;
  group.rotation.x = 0.08;

  return { group, explodeOffsets, disposables, leatherMaterials: [], metalMaterials, fabricMaterials: [] };
}

/**
 * MODEL 4 — Mirror-Symmetric Architectural Cufflinks Pair
 * Beveled octagonal brushed-gold bezel housings, inner recessed lip, mirror-polished onyx
 * stone inlays with mineral veining, gold hairline accent frames, curved forged T-bridges,
 * pivot hinge barrels with pin caps, and weighted swivel toggle bars.
 */
export function buildCufflinksModel(
  stoneHex: string,
  metalHex: string,
  maxAniso: number
): SuvariModelParts {
  const group = new THREE.Group();
  const explodeOffsets: ExplodeEntry[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const metalMaterials: THREE.MeshPhysicalMaterial[] = [];

  const brushTex = createBrushedMetalTextures(maxAniso);
  const onyxTex = createOnyxTextures(stoneHex, maxAniso);
  disposables.push(brushTex.bumpMap, brushTex.roughnessMap, onyxTex.map, onyxTex.roughnessMap);

  const metalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(metalHex),
    metalness: 0.98,
    roughness: 0.16,
    anisotropy: 0.82,
    anisotropyRotation: Math.PI * 0.25,
    bumpMap: brushTex.bumpMap,
    bumpScale: 0.0038,
    roughnessMap: brushTex.roughnessMap,
    clearcoat: 0.48,
    clearcoatRoughness: 0.12,
  });

  const stoneMat = new THREE.MeshPhysicalMaterial({
    map: onyxTex.map,
    roughnessMap: onyxTex.roughnessMap,
    metalness: 0.12,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
  });

  metalMaterials.push(metalMat);
  disposables.push(metalMat, stoneMat);

  const makeBevelOctagon = (s: number, c: number, holeS?: number): THREE.Shape => {
    const sh = new THREE.Shape();
    sh.moveTo(-s + c, -s);
    sh.lineTo(s - c, -s);
    sh.lineTo(s, -s + c);
    sh.lineTo(s, s - c);
    sh.lineTo(s - c, s);
    sh.lineTo(-s + c, s);
    sh.lineTo(-s, s - c);
    sh.lineTo(-s, -s + c);
    sh.closePath();
    if (holeS) {
      const hc = c * 0.7;
      const hole = new THREE.Path();
      hole.moveTo(-holeS + hc, -holeS);
      hole.lineTo(holeS - hc, -holeS);
      hole.lineTo(holeS, -holeS + hc);
      hole.lineTo(holeS, holeS - hc);
      hole.lineTo(holeS - hc, holeS);
      hole.lineTo(-holeS + hc, holeS);
      hole.lineTo(-holeS, holeS - hc);
      hole.lineTo(-holeS, -holeS + hc);
      hole.closePath();
      sh.holes.push(hole);
    }
    return sh;
  };

  // Shared geometries across both cufflinks
  const housingGeo = new THREE.ExtrudeGeometry(makeBevelOctagon(0.6, 0.14), {
    depth: 0.19,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.055,
    bevelSegments: 4,
  });
  housingGeo.center();

  const innerLipGeo = new THREE.ExtrudeGeometry(makeBevelOctagon(0.51, 0.1, 0.43), {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  innerLipGeo.center();

  const stoneGeo = new THREE.ExtrudeGeometry(makeBevelOctagon(0.435, 0.085), {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 3,
  });
  stoneGeo.center();

  const accentBorderGeo = new THREE.ExtrudeGeometry(makeBevelOctagon(0.32, 0.06, 0.285), {
    depth: 0.014,
    bevelEnabled: false,
  });
  accentBorderGeo.center();

  // Forged curved T-bridge shank arms
  const makeArmGeo = (sign: number) => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, sign * 0.16, 0),
      new THREE.Vector3(0, sign * 0.19, -0.28),
      new THREE.Vector3(0, sign * 0.095, -0.62),
    ]);
    return new THREE.TubeGeometry(c, 18, 0.048, 14, false);
  };
  const armTopGeo = makeArmGeo(1);
  const armBotGeo = makeArmGeo(-1);

  const hingeBarrelGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.24, 24);
  const hingePinGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.3, 18);

  const toggleGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, -0.46),
      new THREE.Vector2(0.068, -0.44),
      new THREE.Vector2(0.082, -0.32),
      new THREE.Vector2(0.098, 0.0),
      new THREE.Vector2(0.082, 0.32),
      new THREE.Vector2(0.068, 0.44),
      new THREE.Vector2(0.0, 0.46),
    ],
    24
  );

  disposables.push(
    housingGeo,
    innerLipGeo,
    stoneGeo,
    accentBorderGeo,
    armTopGeo,
    armBotGeo,
    hingeBarrelGeo,
    hingePinGeo,
    toggleGeo
  );

  const buildUnit = (xOffset: number, rotY: number, spreadDir: number) => {
    const unit = new THREE.Group();
    unit.position.set(xOffset, 0.56, 0);
    unit.rotation.y = rotY;
    unit.rotation.x = -0.22;

    const housing = new THREE.Mesh(housingGeo, metalMat);
    housing.castShadow = true;
    housing.receiveShadow = true;
    unit.add(housing);

    const innerLip = new THREE.Mesh(innerLipGeo, metalMat);
    innerLip.position.z = 0.135;
    unit.add(innerLip);
    explodeOffsets.push({
      mesh: innerLip,
      basePos: innerLip.position.clone(),
      baseRot: innerLip.rotation.clone(),
      deltaPos: new THREE.Vector3(0, 0, 0.32),
    });

    const stone = new THREE.Mesh(stoneGeo, stoneMat);
    stone.position.z = 0.13;
    stone.castShadow = true;
    unit.add(stone);
    explodeOffsets.push({
      mesh: stone,
      basePos: stone.position.clone(),
      baseRot: stone.rotation.clone(),
      deltaPos: new THREE.Vector3(0, 0, 0.72),
      deltaRot: new THREE.Euler(0, 0, spreadDir * 0.16),
    });

    const accentBorder = new THREE.Mesh(accentBorderGeo, metalMat);
    accentBorder.position.z = 0.195;
    unit.add(accentBorder);
    explodeOffsets.push({
      mesh: accentBorder,
      basePos: accentBorder.position.clone(),
      baseRot: accentBorder.rotation.clone(),
      deltaPos: new THREE.Vector3(0, 0, 1.05),
      deltaRot: new THREE.Euler(0, 0, spreadDir * -0.24),
    });

    const bridgeGroup = new THREE.Group();
    const armTop = new THREE.Mesh(armTopGeo, metalMat);
    const armBot = new THREE.Mesh(armBotGeo, metalMat);
    bridgeGroup.add(armTop, armBot);
    bridgeGroup.position.z = -0.14;
    unit.add(bridgeGroup);
    explodeOffsets.push({
      mesh: bridgeGroup,
      basePos: bridgeGroup.position.clone(),
      baseRot: bridgeGroup.rotation.clone(),
      deltaPos: new THREE.Vector3(0, 0, -0.34),
    });

    const hingeGroup = new THREE.Group();
    hingeGroup.add(new THREE.Mesh(hingeBarrelGeo, metalMat), new THREE.Mesh(hingePinGeo, metalMat));
    hingeGroup.position.z = -0.78;
    unit.add(hingeGroup);
    explodeOffsets.push({
      mesh: hingeGroup,
      basePos: hingeGroup.position.clone(),
      baseRot: hingeGroup.rotation.clone(),
      deltaPos: new THREE.Vector3(0, 0, -0.74),
    });

    const toggle = new THREE.Mesh(toggleGeo, metalMat);
    toggle.position.z = -0.82;
    unit.add(toggle);
    explodeOffsets.push({
      mesh: toggle,
      basePos: toggle.position.clone(),
      baseRot: toggle.rotation.clone(),
      deltaPos: new THREE.Vector3(0, 0, -1.16),
      deltaRot: new THREE.Euler(0, 0, spreadDir * Math.PI * 0.48),
    });

    // Slight pair outward spread during explode
    explodeOffsets.push({
      mesh: unit,
      basePos: unit.position.clone(),
      baseRot: unit.rotation.clone(),
      deltaPos: new THREE.Vector3(spreadDir * 0.48, 0.14, 0),
      deltaRot: new THREE.Euler(0, spreadDir * 0.22, 0),
    });

    return unit;
  };

  group.add(buildUnit(-1.04, 0.34, -1));
  group.add(buildUnit(1.04, -0.32, 1));

  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  group.position.y = -box.min.y + 0.1;

  return { group, explodeOffsets, disposables, leatherMaterials: [], metalMaterials, fabricMaterials: [] };
}
