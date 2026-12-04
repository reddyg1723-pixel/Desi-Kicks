import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { ProductGender } from '../types/product';
import type {
  Footwear3DProfile,
  FootwearSilhouette,
  ShoeStance,
} from './footwear3dProfile';

export const FALLBACK_SNEAKER_GLB =
  'https://modelviewer.dev/shared-assets/models/glTF-Sample-Assets/Models/MaterialsVariantsShoe/glTF-Binary/MaterialsVariantsShoe.glb';

// Cache generated Blob URLs by deterministic key so switching stances/reopening is instant
const stanceBlobCache = new Map<string, string>();
const sourceSceneCache = new Map<string, Promise<THREE.Group>>();

function createMicroGrainTexture(
  baseHex: string,
  grainHex: string,
  repeat = 4
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = grainHex;
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      if (((x * 13 + y * 7) % 11) < 3) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Anatomical 2D footprint outline oriented along X (heel at -0.135, toe at +0.135)
 * and width along Z (medial arch inward, lateral edge rounded).
 */
function createAnatomicalFootShape(
  length = 0.27,
  width = 0.098,
  taperedToe = false
): THREE.Shape {
  const hl = length / 2;
  const hw = width / 2;
  const shape = new THREE.Shape();

  // Start at back center of heel
  shape.moveTo(-hl, 0);
  // Lateral (outer) side: heel -> midfoot -> ball -> toe tip
  shape.bezierCurveTo(
    -hl,
    -hw * 0.78,
    -hl * 0.35,
    -hw * 0.86,
    hl * 0.25,
    -hw * 0.98
  );
  shape.bezierCurveTo(
    hl * 0.72,
    -hw * 0.95,
    hl * (taperedToe ? 1.04 : 1.0),
    -hw * (taperedToe ? 0.35 : 0.62),
    hl,
    0
  );
  // Medial (inner) side: toe tip -> ball -> arch waist -> heel
  shape.bezierCurveTo(
    hl * (taperedToe ? 1.04 : 1.0),
    hw * (taperedToe ? 0.32 : 0.58),
    hl * 0.68,
    hw * 0.92,
    hl * 0.22,
    hw * 0.9
  );
  shape.bezierCurveTo(
    -hl * 0.22,
    hw * 0.58,
    -hl * 0.72,
    hw * 0.78,
    -hl,
    0
  );

  return shape;
}

function extrudeFootShape(
  shape: THREE.Shape,
  depth: number,
  bevelThickness = 0.004,
  bevelSize = 0.004
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 4,
    curveSegments: 28,
  });
  // Rotate so extrusion goes upward along +Y (XZ plane is ground)
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createArchStrapGeometry(
  spanWidth: number,
  strapLength: number,
  archHeight: number,
  thickness: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.004, -spanWidth * 0.5),
    new THREE.Vector3(0, archHeight * 0.72, -spanWidth * 0.32),
    new THREE.Vector3(0, archHeight, 0),
    new THREE.Vector3(0, archHeight * 0.72, spanWidth * 0.32),
    new THREE.Vector3(0, 0.004, spanWidth * 0.5),
  ]);

  const shape = new THREE.Shape();
  const hl = strapLength / 2;
  const ht = thickness / 2;
  shape.moveTo(-hl, -ht);
  shape.lineTo(hl, -ht);
  shape.quadraticCurveTo(hl + 0.004, 0, hl, ht);
  shape.lineTo(-hl, ht);
  shape.quadraticCurveTo(-hl - 0.004, 0, -hl, -ht);

  return new THREE.ExtrudeGeometry(shape, {
    steps: 24,
    bevelEnabled: false,
    extrudePath: curve,
  });
}

function createPaletteForProduct(
  silhouette: FootwearSilhouette,
  productName: string,
  gender: ProductGender
) {
  const lower = productName.toLowerCase();

  let upperColor = '#3E2723';
  let accentColor = '#D4AF37';
  let soleColor = '#1E1E22';
  let footbedColor = '#D7C4A3';

  if (lower.includes('velvet') || lower.includes('royal') || lower.includes('maharaja')) {
    upperColor = '#6B1222';
    accentColor = '#E2B44F';
    soleColor = '#3A2318';
    footbedColor = '#C99E5C';
  } else if (lower.includes('metallic') || lower.includes('aura') || lower.includes('stella') || lower.includes('shimmer')) {
    upperColor = '#C9A86A';
    accentColor = '#F3DFB0';
    soleColor = '#2A211B';
    footbedColor = '#EAD9C3';
  } else if (lower.includes('white') || lower.includes('cloud') || lower.includes('breeze')) {
    upperColor = '#E7E5E0';
    accentColor = '#AA3000';
    soleColor = '#F5F5F4';
    footbedColor = '#D4D4D8';
  } else if (lower.includes('tan') || lower.includes('brown') || lower.includes('penny') || lower.includes('heritage')) {
    upperColor = '#7C3F1D';
    accentColor = '#B4723C';
    soleColor = '#2B1B12';
    footbedColor = '#C99E70';
  } else if (silhouette === 'chappal') {
    upperColor = gender === 'Women' ? '#8C4A32' : '#2E3440';
    accentColor = '#C89B54';
    soleColor = '#18181B';
    footbedColor = lower.includes('cork') ? '#B88B5A' : '#3F3F46';
  } else if (silhouette === 'boot') {
    upperColor = '#2C221E';
    accentColor = '#18181B';
    soleColor = '#141416';
    footbedColor = '#6E4C36';
  } else if (silhouette === 'sandal') {
    upperColor = '#B78456';
    accentColor = '#E7C88B';
    soleColor = '#2E221B';
    footbedColor = '#E5D3BE';
  }

  return { upperColor, accentColor, soleColor, footbedColor };
}

function buildProceduralRightShoe(
  silhouette: FootwearSilhouette,
  productName: string,
  gender: ProductGender
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'RightShoe';

  const palette = createPaletteForProduct(silhouette, productName, gender);
  const widthScale = gender === 'Women' ? 0.9 : 1.0;

  const upperTex = createMicroGrainTexture(palette.upperColor, 'rgba(0,0,0,0.14)', 4);
  const soleMat = new THREE.MeshStandardMaterial({
    color: palette.soleColor,
    roughness: 0.72,
    metalness: 0.08,
  });
  const footbedMat = new THREE.MeshStandardMaterial({
    color: palette.footbedColor,
    roughness: 0.78,
    metalness: 0.04,
  });
  const upperMat = new THREE.MeshStandardMaterial({
    color: palette.upperColor,
    map: upperTex,
    roughness: silhouette === 'ethnic' ? 0.65 : silhouette === 'sandal' ? 0.32 : 0.42,
    metalness: silhouette === 'sandal' ? 0.45 : 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accentColor,
    roughness: 0.28,
    metalness: 0.65,
  });

  if (silhouette === 'chappal') {
    const soleShape = createAnatomicalFootShape(0.27, 0.102 * widthScale, false);
    const outsole = new THREE.Mesh(extrudeFootShape(soleShape, 0.011, 0.003, 0.003), soleMat);
    outsole.position.y = 0.003;
    group.add(outsole);

    const footbed = new THREE.Mesh(
      extrudeFootShape(createAnatomicalFootShape(0.262, 0.095 * widthScale, false), 0.01, 0.004, 0.002),
      footbedMat
    );
    footbed.position.y = 0.014;
    group.add(footbed);

    const isKolhapuri = productName.toLowerCase().includes('kolhapuri');
    // Broad vamp strap
    const mainStrap = new THREE.Mesh(
      createArchStrapGeometry(0.094 * widthScale, isKolhapuri ? 0.032 : 0.068, 0.044, 0.008),
      upperMat
    );
    mainStrap.position.set(isKolhapuri ? 0.025 : 0.018, 0.018, 0);
    group.add(mainStrap);

    // Decorative trim / contrast stitch band
    const trim = new THREE.Mesh(
      createArchStrapGeometry(0.092 * widthScale, 0.01, 0.046, 0.003),
      accentMat
    );
    trim.position.set(isKolhapuri ? 0.025 : 0.04, 0.021, 0);
    group.add(trim);

    if (isKolhapuri) {
      const toeLoop = new THREE.Mesh(
        new THREE.TorusGeometry(0.017, 0.0045, 12, 24),
        upperMat
      );
      toeLoop.rotation.y = Math.PI / 2;
      toeLoop.rotation.x = 0.35;
      toeLoop.position.set(0.095, 0.031, 0.016);
      group.add(toeLoop);
    }
  } else if (silhouette === 'sandal') {
    // Sleek elevated sandal sole with curved heel arch
    const soleShape = createAnatomicalFootShape(0.255, 0.088 * widthScale, true);
    const soleGeo = extrudeFootShape(soleShape, 0.008, 0.002, 0.002);

    // Curve vertices smoothly upward toward heel for block heel elevation
    const pos = soleGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const t = Math.max(0, Math.min(1, (0.045 - x) / 0.175));
      const lift = Math.pow(t, 1.35) * 0.058;
      pos.setY(i, pos.getY(i) + lift);
    }
    soleGeo.computeVertexNormals();

    const soleMesh = new THREE.Mesh(soleGeo, soleMat);
    soleMesh.position.y = 0.004;
    group.add(soleMesh);

    const insoleGeo = soleGeo.clone();
    const insoleMesh = new THREE.Mesh(insoleGeo, footbedMat);
    insoleMesh.scale.set(0.96, 0.55, 0.92);
    insoleMesh.position.y = 0.01;
    group.add(insoleMesh);

    // Sculpted block heel
    const blockHeel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026 * widthScale, 0.023 * widthScale, 0.06, 20),
      upperMat
    );
    blockHeel.scale.set(1.15, 1, 0.92);
    blockHeel.position.set(-0.095, 0.032, 0);
    group.add(blockHeel);

    const heelCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.023 * widthScale, 0.023 * widthScale, 0.005, 20),
      soleMat
    );
    heelCap.scale.set(1.15, 1, 0.92);
    heelCap.position.set(-0.095, 0.0025, 0);
    group.add(heelCap);

    // Forefoot toe strap
    const frontStrap = new THREE.Mesh(
      createArchStrapGeometry(0.082 * widthScale, 0.026, 0.034, 0.005),
      upperMat
    );
    frontStrap.position.set(0.068, 0.012, 0);
    group.add(frontStrap);

    // Midfoot cross accent strap
    const midStrap = new THREE.Mesh(
      createArchStrapGeometry(0.078 * widthScale, 0.016, 0.044, 0.0045),
      accentMat
    );
    midStrap.position.set(0.015, 0.025, 0);
    group.add(midStrap);

    // Ankle cuff & heel counter
    const ankleCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.036 * widthScale, 0.0055, 12, 28, Math.PI * 1.45),
      upperMat
    );
    ankleCollar.rotation.x = Math.PI / 2;
    ankleCollar.rotation.z = Math.PI * 0.28;
    ankleCollar.position.set(-0.075, 0.112, 0);
    group.add(ankleCollar);

    const heelBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034 * widthScale, 0.035 * widthScale, 0.055, 18, 1, true, Math.PI * 0.6, Math.PI * 0.8),
      upperMat
    );
    heelBack.material = upperMat.clone();
    heelBack.material.side = THREE.DoubleSide;
    heelBack.position.set(-0.088, 0.088, 0);
    group.add(heelBack);
  } else if (silhouette === 'boot') {
    // Lugged sole + stacked boot heel
    const soleShape = createAnatomicalFootShape(0.28, 0.104 * widthScale, false);
    const outsole = new THREE.Mesh(extrudeFootShape(soleShape, 0.016, 0.003, 0.003), soleMat);
    outsole.position.y = 0.004;
    group.add(outsole);

    const heelBlock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038 * widthScale, 0.036 * widthScale, 0.024, 20),
      soleMat
    );
    heelBlock.scale.set(1.25, 1, 1);
    heelBlock.position.set(-0.088, 0.014, 0);
    group.add(heelBlock);

    // Lower boot vamp + sculpted toe dome
    const upperFoot = new THREE.Mesh(
      extrudeFootShape(createAnatomicalFootShape(0.268, 0.096 * widthScale, false), 0.038, 0.012, 0.008),
      upperMat
    );
    upperFoot.position.y = 0.022;
    group.add(upperFoot);

    const toeDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.044 * widthScale, 24, 16),
      upperMat
    );
    toeDome.scale.set(1.55, 0.62, 1.0);
    toeDome.position.set(0.06, 0.044, 0);
    group.add(toeDome);

    // Tall Chelsea ankle shaft
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044 * widthScale, 0.048 * widthScale, 0.135, 24),
      upperMat
    );
    shaft.scale.set(1.22, 1, 0.96);
    shaft.position.set(-0.056, 0.11, 0);
    group.add(shaft);

    // Elastic Chelsea side gussets
    const gussetMat = new THREE.MeshStandardMaterial({
      color: '#111115',
      roughness: 0.9,
    });
    const gusset = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0455 * widthScale, 0.0475 * widthScale, 0.095, 20, 1, false, -0.45, 0.9),
      gussetMat
    );
    gusset.scale.set(1.23, 1, 0.99);
    gusset.position.set(-0.056, 0.12, 0);
    group.add(gusset);

    const gussetOpposite = gusset.clone();
    gussetOpposite.rotation.y = Math.PI;
    group.add(gussetOpposite);

    // Heel pull tab
    const pullTab = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.028, 0.016),
      accentMat
    );
    pullTab.rotation.z = 0.2;
    pullTab.position.set(-0.108, 0.185, 0);
    group.add(pullTab);
  } else if (silhouette === 'ethnic') {
    // Mojari / Jutti silhouette
    const soleShape = createAnatomicalFootShape(0.272, 0.094 * widthScale, true);
    const sole = new THREE.Mesh(extrudeFootShape(soleShape, 0.008, 0.002, 0.002), soleMat);
    sole.position.y = 0.003;
    group.add(sole);

    const body = new THREE.Mesh(
      extrudeFootShape(createAnatomicalFootShape(0.264, 0.088 * widthScale, true), 0.032, 0.008, 0.005),
      upperMat
    );
    body.position.y = 0.012;
    group.add(body);

    // Slightly upturned curved toe tip (Mojari heritage curl)
    const toeTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.028 * widthScale, 0.052, 20),
      upperMat
    );
    toeTip.rotation.z = -Math.PI / 2 + 0.38;
    toeTip.position.set(0.118, 0.032, 0);
    group.add(toeTip);

    // Inner opening collar & padded memory foam footbed
    const innerCavity = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035 * widthScale, 0.032 * widthScale, 0.018, 22),
      footbedMat
    );
    innerCavity.scale.set(1.75, 1, 0.92);
    innerCavity.position.set(-0.045, 0.042, 0);
    group.add(innerCavity);

    // Gold Zari embroidered vamp band
    const zariBand = new THREE.Mesh(
      createArchStrapGeometry(0.08 * widthScale, 0.034, 0.032, 0.004),
      accentMat
    );
    zariBand.position.set(0.038, 0.025, 0);
    group.add(zariBand);
  } else {
    // Loafer / Formal / Slip-On
    const soleShape = createAnatomicalFootShape(0.275, 0.098 * widthScale, true);
    const outsole = new THREE.Mesh(extrudeFootShape(soleShape, 0.011, 0.0025, 0.0025), soleMat);
    outsole.position.y = 0.003;
    group.add(outsole);

    const stackedHeel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036 * widthScale, 0.035 * widthScale, 0.018, 20),
      soleMat
    );
    stackedHeel.scale.set(1.2, 1, 1);
    stackedHeel.position.set(-0.088, 0.011, 0);
    group.add(stackedHeel);

    const body = new THREE.Mesh(
      extrudeFootShape(createAnatomicalFootShape(0.266, 0.092 * widthScale, true), 0.04, 0.01, 0.006),
      upperMat
    );
    body.position.y = 0.014;
    group.add(body);

    const vampDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.04 * widthScale, 24, 16),
      upperMat
    );
    vampDome.scale.set(1.65, 0.52, 0.96);
    vampDome.position.set(0.052, 0.036, 0);
    group.add(vampDome);

    const collarFootbed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036 * widthScale, 0.034 * widthScale, 0.014, 22),
      footbedMat
    );
    collarFootbed.scale.set(1.7, 1, 0.92);
    collarFootbed.position.set(-0.048, 0.052, 0);
    group.add(collarFootbed);

    // Classic penny saddle strap
    const pennyStrap = new THREE.Mesh(
      createArchStrapGeometry(0.086 * widthScale, 0.026, 0.04, 0.0045),
      accentMat
    );
    pennyStrap.position.set(0.022, 0.024, 0);
    group.add(pennyStrap);
  }

  // Center ground at y = 0 and X/Z centered
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const center = box.getCenter(new THREE.Vector3());
  group.position.set(-center.x, -box.min.y, -center.z);

  const wrapper = new THREE.Group();
  wrapper.add(group);
  return wrapper;
}

/**
 * Determine which horizontal axis represents the shoe's width (side-to-side)
 * vs length (heel-to-toe) so mirroring & pair spacing work for any GLB orientation.
 */
function detectHorizontalWidthAxis(object: THREE.Object3D): 'x' | 'z' {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  // Shoes are always longer than they are wide; the shorter horizontal axis is width
  return size.z <= size.x ? 'z' : 'x';
}

function normalizeToGroundCenter(object: THREE.Object3D): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.add(object);
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(wrapper);
  const center = box.getCenter(new THREE.Vector3());
  object.position.x -= center.x;
  object.position.y -= box.min.y;
  object.position.z -= center.z;
  return wrapper;
}

function mirrorShoeAcrossAxis(source: THREE.Object3D, widthAxis: 'x' | 'z'): THREE.Group {
  const cloned = source.clone(true);
  const mirrorGroup = new THREE.Group();
  mirrorGroup.add(cloned);
  if (widthAxis === 'z') {
    mirrorGroup.scale.z = -1;
  } else {
    mirrorGroup.scale.x = -1;
  }
  return mirrorGroup;
}

function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * q)));
  return sorted[idx];
}

/**
 * Detect Heel->Toe direction (toeSign) and medial/big-toe side (medialSign) from
 * sole/footbed vertex geometry so both Left-foot and Right-foot uploaded GLBs place
 * Left on the left and Right on the right with big toes facing inward.
 */
function detectCustomFootOrientation(
  object: THREE.Object3D,
  widthAxis: 'x' | 'z'
): { toeSign: 1 | -1; medialSign: 1 | -1 } {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const yCut = box.min.y + size.y * 0.48;

  const allPts: { l: number; w: number }[] = [];
  const solePts: { l: number; w: number }[] = [];
  const v = new THREE.Vector3();

  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const pos = child.geometry?.attributes?.position;
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 6000));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
      const l = widthAxis === 'z' ? v.x : v.z;
      const w = widthAxis === 'z' ? v.z : v.x;
      allPts.push({ l, w });
      if (v.y <= yCut) {
        solePts.push({ l, w });
      }
    }
  });

  const pts = solePts.length >= 40 ? solePts : allPts;
  if (pts.length < 20) {
    return { toeSign: 1, medialSign: 1 };
  }

  const lVals = pts.map((p) => p.l).sort((a, b) => a - b);
  const minL = quantileSorted(lVals, 0.01);
  const maxL = quantileSorted(lVals, 0.99);
  const spanL = maxL - minL || 1;

  // Forefoot/ball width (64%-84%) is wider than heel/waist (16%-36%)
  const negBandW: number[] = [];
  const posBandW: number[] = [];
  for (const p of pts) {
    const t = (p.l - minL) / spanL;
    if (t >= 0.16 && t <= 0.36) negBandW.push(p.w);
    if (t >= 0.64 && t <= 0.84) posBandW.push(p.w);
  }
  negBandW.sort((a, b) => a - b);
  posBandW.sort((a, b) => a - b);
  const negSpan =
    negBandW.length >= 8
      ? quantileSorted(negBandW, 0.95) - quantileSorted(negBandW, 0.05)
      : 0;
  const posSpan =
    posBandW.length >= 8
      ? quantileSorted(posBandW, 0.95) - quantileSorted(posBandW, 0.05)
      : 0;
  const toeSign: 1 | -1 = posSpan >= negSpan ? 1 : -1;

  const ballW: number[] = [];
  const toePts: { u: number; w: number }[] = [];
  for (const p of pts) {
    const u = toeSign > 0 ? (p.l - minL) / spanL : (maxL - p.l) / spanL;
    if (u >= 0.58 && u <= 0.80) ballW.push(p.w);
    if (u >= 0.82 && u <= 1.02) toePts.push({ u, w: p.w });
  }
  ballW.sort((a, b) => a - b);
  if (ballW.length < 6 || toePts.length < 6) {
    return { toeSign, medialSign: 1 };
  }

  const ballMin = quantileSorted(ballW, 0.05);
  const ballMax = quantileSorted(ballW, 0.95);
  const ballCenterW = (ballMin + ballMax) / 2;
  const ballHalfW = (ballMax - ballMin) / 2 || 1;

  const tipW: number[] = [];
  const negReachU: number[] = [];
  const posReachU: number[] = [];
  for (const p of toePts) {
    if (p.u >= 0.92) tipW.push(p.w);
    if (p.w >= ballCenterW) posReachU.push(p.u);
    else negReachU.push(p.u);
  }
  const tipMeanW =
    tipW.length > 0 ? tipW.reduce((sum, x) => sum + x, 0) / tipW.length : ballCenterW;
  const toeTipBias = (tipMeanW - ballCenterW) / ballHalfW;

  negReachU.sort((a, b) => a - b);
  posReachU.sort((a, b) => a - b);
  const uPos = quantileSorted(posReachU, 0.97);
  const uNeg = quantileSorted(negReachU, 0.97);
  const reachBias = (uPos - uNeg) * 4;

  const medialSign: 1 | -1 = toeTipBias + reachBias >= 0 ? 1 : -1;
  return { toeSign, medialSign };
}

function composeStanceScene(
  singleShoeSource: THREE.Object3D,
  stance: ShoeStance,
  detectLaterality = false
): THREE.Group {
  const normalizedSource = normalizeToGroundCenter(singleShoeSource.clone(true));
  const widthAxis = detectHorizontalWidthAxis(normalizedSource);
  const box = new THREE.Box3().setFromObject(normalizedSource);
  const size = box.getSize(new THREE.Vector3());
  const shoeWidth = widthAxis === 'z' ? size.z : size.x;

  let toeSign: 1 | -1 = 1;
  let sourceIsRightShoe = true;

  if (detectLaterality) {
    const detected = detectCustomFootOrientation(normalizedSource, widthAxis);
    toeSign = detected.toeSign;
    if (widthAxis === 'x') {
      // Final Pair orients toes toward -Z:
      // - When toeSign > 0, pairGroup rotates 180deg around Y, so local medial +X maps to world -X (rightShoe).
      // - When toeSign < 0, no Y rotation, so local medial -X is already world -X (rightShoe).
      sourceIsRightShoe = toeSign > 0 ? detected.medialSign > 0 : detected.medialSign < 0;
    } else {
      // Width along Z: rightShoe sits at +Z with medial facing -Z (medialSign < 0 when toeSign > 0)
      sourceIsRightShoe = toeSign > 0 ? detected.medialSign < 0 : detected.medialSign > 0;
    }
  }

  const mirroredPartner = mirrorShoeAcrossAxis(normalizedSource, widthAxis);
  const rightTemplate = sourceIsRightShoe ? normalizedSource : mirroredPartner;
  const leftTemplate = sourceIsRightShoe ? mirroredPartner : normalizedSource;

  if (stance === 'right') {
    return normalizeToGroundCenter(rightTemplate.clone(true));
  }

  if (stance === 'left') {
    return normalizeToGroundCenter(leftTemplate.clone(true));
  }

  // Symmetrical Pair Stance (Both Shoes)
  const pairGroup = new THREE.Group();
  const halfSpacing = shoeWidth * 0.66;

  const rightShoe = rightTemplate.clone(true);
  const leftShoe = leftTemplate.clone(true);

  if (widthAxis === 'z') {
    // Shoe length along X, side-by-side along Z
    rightShoe.position.z = halfSpacing;
    leftShoe.position.z = -halfSpacing;
    rightShoe.rotation.y = -0.05;
    leftShoe.rotation.y = 0.05;
  } else if (toeSign > 0) {
    // Shoe length along +Z, side-by-side along X: place right shoe at -halfSpacing and
    // left shoe at +halfSpacing so medial/big-toe sides face the center, then rotate
    // 180deg around Y so toes face away with left shoe on left and right shoe on right
    rightShoe.position.x = -halfSpacing;
    leftShoe.position.x = halfSpacing;
    rightShoe.rotation.y = -0.05;
    leftShoe.rotation.y = 0.05;
    pairGroup.rotation.y = Math.PI;
  } else {
    // Shoe length already along -Z: left shoe directly at -halfSpacing, right shoe at +halfSpacing
    leftShoe.position.x = -halfSpacing;
    rightShoe.position.x = halfSpacing;
    leftShoe.rotation.y = 0.05;
    rightShoe.rotation.y = -0.05;
  }

  pairGroup.add(leftShoe);
  pairGroup.add(rightShoe);
  return normalizeToGroundCenter(pairGroup);
}

function exportGroupToGlbUrl(group: THREE.Group): Promise<string> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      group,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          resolve(URL.createObjectURL(blob));
        } else {
          const json = JSON.stringify(result);
          const blob = new Blob([json], { type: 'model/gltf+json' });
          resolve(URL.createObjectURL(blob));
        }
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

function loadSourceGlbScene(url: string): Promise<THREE.Group> {
  const existing = sourceSceneCache.get(url);
  if (existing) return existing;

  const loader = new GLTFLoader();
  const promise = new Promise<THREE.Group>((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        resolve(gltf.scene);
      },
      undefined,
      (err) => {
        sourceSceneCache.delete(url);
        reject(err);
      }
    );
  });

  sourceSceneCache.set(url, promise);
  return promise;
}

export async function getFootwearStanceGlbUrl(params: {
  stance: ShoeStance;
  profile: Footwear3DProfile;
  productName: string;
  customModelGlb?: string;
  customSingleGlb?: string;
}): Promise<string> {
  const { stance, profile, productName, customModelGlb, customSingleGlb } = params;
  const trimmedCustom = customModelGlb?.trim();
  const trimmedSingle = customSingleGlb?.trim();

  // If product supplies distinct pair and single GLBs explicitly, honor them directly
  if (trimmedCustom && trimmedSingle && trimmedCustom !== trimmedSingle) {
    if (stance === 'pair') return trimmedCustom;
    if (stance === 'right') return trimmedSingle;
    const cacheKey = `explicit-left::${trimmedSingle}`;
    const cached = stanceBlobCache.get(cacheKey);
    if (cached) return cached;
    try {
      const scene = await loadSourceGlbScene(trimmedSingle);
      const composed = composeStanceScene(scene, 'left');
      const url = await exportGroupToGlbUrl(composed);
      stanceBlobCache.set(cacheKey, url);
      return url;
    } catch {
      return trimmedSingle;
    }
  }

  // Use custom product GLB if provided, otherwise use photorealistic sneaker GLB for sneakers
  // or a sculpted silhouette-matched GLB for chappals, sandals/heels, boots, mojaris, loafers
  const externalSourceUrl =
    trimmedCustom || (profile.silhouette === 'sneaker' ? FALLBACK_SNEAKER_GLB : null);

  if (externalSourceUrl) {
    const cacheKey = `ext::${externalSourceUrl}::${stance}`;
    const cached = stanceBlobCache.get(cacheKey);
    if (cached) return cached;

    try {
      const scene = await loadSourceGlbScene(externalSourceUrl);

      // Check if an uploaded GLB already appears to be a side-by-side pair
      const box = new THREE.Box3().setFromObject(scene);
      const size = box.getSize(new THREE.Vector3());
      const maxHoriz = Math.max(size.x, size.z);
      const minHoriz = Math.min(size.x, size.z);
      const looksLikePairAlready = trimmedCustom ? minHoriz / (maxHoriz || 1) > 0.68 : false;

      if (looksLikePairAlready && stance === 'pair') {
        return externalSourceUrl;
      }

      const composed = composeStanceScene(scene, stance, Boolean(trimmedCustom));
      const blobUrl = await exportGroupToGlbUrl(composed);
      stanceBlobCache.set(cacheKey, blobUrl);
      return blobUrl;
    } catch (err) {
      console.warn('[Footwear3D] Falling back to direct GLB URL:', err);
      return externalSourceUrl;
    }
  }

  // Procedural category-accurate 3D footwear silhouette (Chappal, Sandal/Heel, Boot, Mojari, Loafer)
  const procKey = `proc::${profile.silhouette}::${profile.gender}::${productName}::${stance}`;
  const cachedProc = stanceBlobCache.get(procKey);
  if (cachedProc) return cachedProc;

  const singleShoe = buildProceduralRightShoe(
    profile.silhouette,
    productName,
    profile.gender
  );
  const composed = composeStanceScene(singleShoe, stance);
  const blobUrl = await exportGroupToGlbUrl(composed);
  stanceBlobCache.set(procKey, blobUrl);
  return blobUrl;
}
