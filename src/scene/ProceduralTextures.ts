import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic fast PRNG for crisp procedural textures */
function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Stylized miniature meadow grass texture with subtle organic modulation */
function buildGrassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRand(101);
  ctx.fillStyle = '#5da449';
  ctx.fillRect(0, 0, 256, 256);

  // Soft sunlit patches
  for (let i = 0; i < 48; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 16 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const bright = rand() > 0.45;
    g.addColorStop(0, bright ? 'rgba(132, 198, 92, 0.24)' : 'rgba(58, 114, 48, 0.22)');
    g.addColorStop(1, 'rgba(93, 164, 73, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle turf grain
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(165, 224, 112, 0.14)' : 'rgba(42, 85, 36, 0.14)';
    ctx.fillRect(x, y, 2, 3);
  }
  return finalizeTexture(canvas, 6, 8);
}

/** Industrial precast concrete pad with subtle expansion joints & grit */
function buildConcreteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRand(202);
  ctx.fillStyle = '#bcc4ce';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle tonal panel variation
  const tile = 64;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const shade = Math.floor((rand() - 0.5) * 10);
      ctx.fillStyle = `rgb(${188 + shade}, ${196 + shade}, ${206 + shade})`;
      ctx.fillRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
    }
  }

  // Expansion joint grid lines
  ctx.strokeStyle = 'rgba(72, 84, 100, 0.28)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 256; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // Fine mineral aggregate speckle
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(50,60,74,0.1)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  return finalizeTexture(canvas, 5, 10);
}

/** Dark highway asphalt with fine aggregate and subtle tire wear tracks */
function buildAsphaltTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  const rand = seededRand(303);
  ctx.fillStyle = '#2d333c';
  ctx.fillRect(0, 0, 128, 256);

  // Tire wear lanes
  ctx.fillStyle = 'rgba(20, 24, 30, 0.28)';
  ctx.fillRect(20, 0, 18, 256);
  ctx.fillRect(90, 0, 18, 256);

  // Edge white shoulder lines
  ctx.fillStyle = 'rgba(235, 240, 246, 0.78)';
  ctx.fillRect(5, 0, 3, 256);
  ctx.fillRect(120, 0, 3, 256);

  // Aggregate grain
  for (let i = 0; i < 1400; i++) {
    const x = rand() * 128;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(140,152,168,0.14)' : 'rgba(12,15,20,0.22)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  return finalizeTexture(canvas, 1, 10);
}

/** Sedimentary geological strata cross-section texture */
function buildStrataTexture(
  baseHex: string,
  bandHexA: string,
  bandHexB: string,
  seed: number,
  fractured = false
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  const rand = seededRand(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 128);

  // Horizontal sedimentary wavy bands
  for (let b = 0; b < 14; b++) {
    const yBase = (b / 14) * 128;
    const h = 4 + rand() * 9;
    ctx.fillStyle = b % 2 === 0 ? bandHexA : bandHexB;
    ctx.globalAlpha = 0.25 + rand() * 0.25;
    ctx.beginPath();
    ctx.moveTo(0, yBase);
    for (let x = 0; x <= 256; x += 32) {
      const wave = Math.sin((x / 256) * Math.PI * 2 + b * 1.1) * 2.5;
      ctx.lineTo(x, yBase + wave);
    }
    ctx.lineTo(256, yBase + h);
    ctx.lineTo(0, yBase + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Embedded pebbles / mineral flecks
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 128;
    const sz = 1 + rand() * 2.2;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.16)';
    ctx.fillRect(x, y, sz, sz * 0.75);
  }

  // Optional diagonal micro-fractures (for deep shale / caprock)
  if (fractured) {
    ctx.strokeStyle = 'rgba(15, 18, 24, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 22; i++) {
      const x = rand() * 256;
      const y = rand() * 128;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 26, y + 6 + rand() * 14);
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, 4, 1);
}

/** Subtle brushed industrial metal roughness map */
function buildBrushedMetalTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const rand = seededRand(707);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y++) {
    const v = 112 + Math.floor(rand() * 32);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 128, 1);
  }
  // Subtle panel seam line
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 63, 128, 2);

  return finalizeTexture(canvas, 2, 2, false);
}

/** Hazard yellow-black stripe texture for refinery curbs / loading bays */
function buildHazardStripeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#f5b700';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1e242d';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i + 16 + 128, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(canvas, 14, 1);
}

/**
 * #12 Normal map & #13 PBR maps:
 * Converts a grayscale height canvas into a tangent-space normal map.
 * Uses linear data (NoColorSpace, NOT sRGB) as required for normal vectors.
 */
function heightCanvasToNormalTexture(
  srcCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    const idx = (wy * w + wx) * 4;
    return (srcData[idx] * 0.299 + srcData[idx + 1] * 0.587 + srcData[idx + 2] * 0.114) / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sampleH(x - 1, y);
      const hR = sampleH(x + 1, y);
      const hU = sampleH(x, y - 1);
      const hD = sampleH(x, y + 1);

      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return finalizeTexture(outCanvas, repeatX, repeatY, false);
}

export interface ProceduralTextureBundle {
  grass: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  concreteNormal: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  topsoil: THREE.CanvasTexture;
  sandstone: THREE.CanvasTexture;
  caprock: THREE.CanvasTexture;
  shale: THREE.CanvasTexture;
  bedrock: THREE.CanvasTexture;
  seabed: THREE.CanvasTexture;
  strataNormal: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  brushedMetalNormal: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
}

let cachedBundle: ProceduralTextureBundle | null = null;

export function getProceduralTextures(): ProceduralTextureBundle {
  if (cachedBundle) return cachedBundle;
  const concrete = buildConcreteTexture();
  const asphalt = buildAsphaltTexture();
  const caprock = buildStrataTexture('#707884', '#5c6470', '#87909c', 403, true);
  const brushedMetal = buildBrushedMetalTexture();

  cachedBundle = {
    grass: buildGrassTexture(),
    concrete,
    concreteNormal: heightCanvasToNormalTexture(concrete.image as HTMLCanvasElement, 1.8, 5, 10),
    asphalt,
    asphaltNormal: heightCanvasToNormalTexture(asphalt.image as HTMLCanvasElement, 1.4, 1, 10),
    topsoil: buildStrataTexture('#9b6c42', '#825530', '#b28154', 401),
    sandstone: buildStrataTexture('#caa169', '#b58a51', '#d9b580', 402),
    caprock,
    shale: buildStrataTexture('#3d434e', '#2d323b', '#505866', 404, true),
    bedrock: buildStrataTexture('#21262f', '#171b22', '#313742', 405, true),
    seabed: buildStrataTexture('#8f8567', '#786f54', '#a89e7e', 406),
    strataNormal: heightCanvasToNormalTexture(caprock.image as HTMLCanvasElement, 1.5, 4, 1),
    brushedMetal,
    brushedMetalNormal: heightCanvasToNormalTexture(brushedMetal.image as HTMLCanvasElement, 0.9, 2, 2),
    hazardStripe: buildHazardStripeTexture(),
  };
  return cachedBundle;
}

/**
 * Creates a crisp daylight architectural-studio IBL environment map via PMREMGenerator.
 * Gives metallic steel, chrome tankers, and glass pipes realistic specular reflections
 * with zero external HDR downloads.
 */
export function createDioramaEnvMap(gl: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(gl);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // Gradient sky sphere
  const skyGeo = new THREE.SphereGeometry(40, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color('#4fa3e8') },
      midColor: { value: new THREE.Color('#cbe7fc') },
      bottomColor: { value: new THREE.Color('#7a7060') },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      varying vec3 vPos;
      void main() {
        float h = vPos.y;
        vec3 col = h >= 0.0
          ? mix(midColor, topColor, pow(h, 0.65))
          : mix(midColor, bottomColor, pow(-h, 0.5));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Warm key softbox (sun specular reflection on steel towers & chrome)
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(5.5, 12, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6e5').multiplyScalar(3.5) })
  );
  sunDisc.position.set(18, 22, 18);
  envScene.add(sunDisc);

  // Cool studio fill card
  const fillCard = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 14),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#d4ecff').multiplyScalar(1.6),
      side: THREE.DoubleSide,
    })
  );
  fillCard.position.set(-22, 12, -14);
  fillCard.lookAt(0, 0, 0);
  envScene.add(fillCard);

  const renderTarget = pmrem.fromScene(envScene, 0.03);

  // Dispose temporary resources immediately
  skyGeo.dispose();
  skyMat.dispose();
  sunDisc.geometry.dispose();
  (sunDisc.material as THREE.Material).dispose();
  fillCard.geometry.dispose();
  (fillCard.material as THREE.Material).dispose();
  pmrem.dispose();

  return renderTarget.texture;
}
