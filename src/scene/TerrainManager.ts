import * as THREE from 'three';
import { BUILDING_CATALOG, CELL_SIZE, GRID_DEPTH, GRID_WIDTH } from '../sim/catalog';
import { BuildingKind, Reservoir, SimulationState } from '../sim/types';
import { canPlaceBuilding, gridToWorldX, gridToWorldZ } from '../sim/worldGen';
import { ActiveTool } from '../store/useGameStore';
import {
  MAT_CHARCOAL,
  MAT_CUTAWAY_RIM,
  MAT_GHOST_FOOTPRINT_INVALID,
  MAT_GHOST_FOOTPRINT_VALID,
  MAT_GHOST_RIM_INVALID,
  MAT_GHOST_RIM_VALID,
  MAT_INVISIBLE_HIT,
  MAT_STEEL,
  MAT_ZONE_OFFSHORE,
  MAT_ZONE_OILFIELD,
  MAT_ZONE_REFINERY,
  strataClipPlane,
} from './CutawayMaterials';
import { getProceduralTextures } from './ProceduralTextures';
import {
  addMesh,
  boxGeo,
  coneGeo,
  cylGeo,
  disableRaycastRecursive,
  planeGeo,
  ringGeo,
} from './models/MeshHelpers';

const MAP_W = GRID_WIDTH * CELL_SIZE; // 72
const MAP_D = GRID_DEPTH * CELL_SIZE; // 44
const OILFIELD_W = 14 * CELL_SIZE; // 28
const REFINERY_W = 10 * CELL_SIZE; // 20
const HIGHWAY_W = 6 * CELL_SIZE; // 12
const OFFSHORE_W = 6 * CELL_SIZE; // 12

const TREES: Array<[number, number, number]> = [
  [-34.2, -19.2, 1.15],
  [-32.1, -20.1, 0.92],
  [-29.4, -19.5, 1.05],
  [-34.6, -14.8, 0.98],
  [-33.8, -8.2, 1.12],
  [-34.5, -2.0, 0.95],
  [-33.6, 4.5, 1.18],
  [-34.4, 11.2, 1.02],
  [-33.5, 18.8, 0.9],
  [-31.2, 20.1, 1.1],
  [-24.2, -20.0, 1.0],
  [-18.6, -19.8, 0.95],
  [-12.2, -20.2, 1.08],
  [-10.4, -19.1, 0.85],
  [-21.5, 20.0, 0.92],
  [-13.0, 19.9, 1.05],
  [21.6, -19.2, 1.0],
  [20.2, -17.8, 0.85],
  [21.8, -12.5, 1.08],
  [21.4, -7.8, 0.92],
  [21.6, 8.8, 1.05],
  [20.5, 12.6, 0.88],
  [21.5, 17.5, 1.1],
  [19.4, 19.6, 0.95],
  [17.5, -19.4, 0.9],
];

const ROCKS: Array<[number, number, number]> = [
  [-33.2, -16.8, 0.55],
  [-32.5, 16.5, 0.62],
  [-26.5, -19.0, 0.45],
  [-15.2, 19.4, 0.5],
  [22.4, -15.4, 0.48],
  [22.6, 10.4, 0.52],
  [22.3, 18.5, 0.44],
  [-33.9, 1.2, 0.58],
  [-10.8, -18.0, 0.42],
];

const LAMPS = [-18, -10.5, -3, 4.5, 12, 19];

interface ReservoirVisual {
  id: string;
  root: THREE.Group;
  undiscoveredMesh: THREE.Mesh;
  discoveredGroup: THREE.Group;
  oilPocketMesh: THREE.Mesh;
  wasDiscovered: boolean;
  revealAge: number;
  revealGroup: THREE.Group;
  revealBeamMat: THREE.MeshBasicMaterial;
  revealRing: THREE.Mesh;
  revealRingMat: THREE.MeshBasicMaterial;
}

interface PingVisual {
  group: THREE.Group;
  waveMat: THREE.ShaderMaterial;
  beamMesh: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  subConeMesh: THREE.Mesh;
  subConeMat: THREE.MeshBasicMaterial;
  bearingGroup: THREE.Group | null;
  bearingArrowMesh: THREE.Mesh | null;
  bearingMat: THREE.MeshBasicMaterial | null;
  radiusWorld: number;
}

export class TerrainManager {
  public readonly root = new THREE.Group();
  private readonly hitPlane: THREE.Mesh;
  private readonly oceanSurfaceMat: THREE.ShaderMaterial;
  private readonly waterCutFace: THREE.Mesh;
  private readonly waterCutMat: THREE.ShaderMaterial;
  private readonly cutawayFrameGroup = new THREE.Group();

  private readonly zoneOilfield: THREE.Mesh;
  private readonly zoneRefinery: THREE.Mesh;
  private readonly zoneOffshore: THREE.Mesh;

  private readonly surveyCursor: THREE.Mesh;
  private readonly surveyCursorMat: THREE.ShaderMaterial;
  private readonly buildFootprintGroup = new THREE.Group();
  private readonly footprintFill: THREE.Mesh;
  private readonly rimNorth: THREE.Mesh;
  private readonly rimSouth: THREE.Mesh;
  private readonly rimWest: THREE.Mesh;
  private readonly rimEast: THREE.Mesh;

  private readonly reservoirsGroup = new THREE.Group();
  private readonly reservoirVisuals = new Map<string, ReservoirVisual>();
  private readonly reservoirSharedMats: Record<
    'undiscovered' | 'convPocket' | 'shalePocket' | 'offshorePocket' | 'convAccent' | 'shaleAccent' | 'offshoreAccent' | 'convMarker' | 'shaleMarker' | 'offshoreMarker',
    THREE.Material
  >;

  private readonly pingsGroup = new THREE.Group();
  private readonly pingVisuals = new Map<string, PingVisual>();
  private readonly livePingIds = new Set<string>();

  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedInstanced: THREE.InstancedMesh[] = [];

  constructor() {
    const tex = getProceduralTextures();
    const mkMat = <T extends THREE.Material>(m: T): T => {
      this.ownedMaterials.push(m);
      return m;
    };
    const mkStrata = (map: THREE.CanvasTexture, roughness = 0.9) =>
      mkMat(
        new THREE.MeshStandardMaterial({
          map,
          normalMap: tex.strataNormal,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness,
          metalness: 0.04,
          side: THREE.DoubleSide,
          clippingPlanes: [strataClipPlane],
        })
      );

    const grassMat = mkMat(
      new THREE.MeshStandardMaterial({
        map: tex.grass,
        roughness: 0.88,
        metalness: 0.02,
        clippingPlanes: [strataClipPlane],
      })
    );
    const highwayGrassMat = mkMat(
      new THREE.MeshStandardMaterial({
        map: tex.grass,
        color: '#b7ddb0',
        roughness: 0.88,
        metalness: 0.02,
        clippingPlanes: [strataClipPlane],
      })
    );
    const concreteMat = mkMat(
      new THREE.MeshStandardMaterial({
        map: tex.concrete,
        normalMap: tex.concreteNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.78,
        metalness: 0.08,
        clippingPlanes: [strataClipPlane],
      })
    );
    const asphaltMat = mkMat(
      new THREE.MeshStandardMaterial({
        map: tex.asphalt,
        normalMap: tex.asphaltNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.84,
        metalness: 0.06,
        clippingPlanes: [strataClipPlane],
      })
    );
    const hazardMat = mkMat(
      new THREE.MeshStandardMaterial({
        map: tex.hazardStripe,
        roughness: 0.55,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -4,
        clippingPlanes: [strataClipPlane],
      })
    );
    const curbMat = mkMat(
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.82,
        clippingPlanes: [strataClipPlane],
      })
    );
    const sandMat = mkMat(
      new THREE.MeshStandardMaterial({
        color: '#e6d3a3',
        roughness: 0.92,
        clippingPlanes: [strataClipPlane],
      })
    );
    const waterSideMat = mkMat(
      new THREE.MeshStandardMaterial({
        color: '#116eb0',
        emissive: '#073152',
        emissiveIntensity: 0.24,
        transparent: true,
        opacity: 0.56,
        roughness: 0.2,
        metalness: 0.1,
        depthWrite: false,
        side: THREE.DoubleSide,
        clippingPlanes: [strataClipPlane],
      })
    );

    const topsoilMat = mkStrata(tex.topsoil, 0.94);
    const sandstoneMat = mkStrata(tex.sandstone, 0.88);
    const caprockMat = mkStrata(tex.caprock, 0.84);
    const shaleMat = mkStrata(tex.shale, 0.8);
    const bedrockMat = mkStrata(tex.bedrock, 0.94);
    const seabedMat = mkStrata(tex.seabed, 0.9);

    // Invisible Surface Interaction Raycast Plane
    this.hitPlane = addMesh(this.root, planeGeo(MAP_W, MAP_D), MAT_INVISIBLE_HIT, {
      pos: [0, 0.02, 0],
      rot: [-Math.PI / 2, 0, 0],
    });
    this.hitPlane.userData = { hitKind: 'terrain' };

    const terrainVisuals = new THREE.Group();
    this.root.add(terrainVisuals);

    const landW = OILFIELD_W + REFINERY_W + HIGHWAY_W; // 60
    const landCenterX = -MAP_W / 2 + landW / 2; // -6

    // 1. Oilfield Meadow
    addMesh(terrainVisuals, boxGeo(OILFIELD_W, 0.3, MAP_D), grassMat, {
      pos: [-MAP_W / 2 + OILFIELD_W / 2, -0.15, 0],
      receiveShadow: true,
    });
    // 2. Refinery Concrete Pad & Hazard Curbs
    addMesh(terrainVisuals, boxGeo(REFINERY_W, 0.34, MAP_D), concreteMat, {
      pos: [-MAP_W / 2 + OILFIELD_W + REFINERY_W / 2, -0.13, 0],
      receiveShadow: true,
    });
    addMesh(terrainVisuals, boxGeo(0.28, 0.04, MAP_D - 0.6), hazardMat, {
      pos: [-MAP_W / 2 + OILFIELD_W + 0.16, 0.055, 0],
    });
    addMesh(terrainVisuals, boxGeo(0.28, 0.04, MAP_D - 0.6), hazardMat, {
      pos: [-MAP_W / 2 + OILFIELD_W + REFINERY_W - 0.16, 0.055, 0],
    });
    // 3. Highway Zone, Asphalt Road, Curbs, Coast Sand (ends cleanly at x = 24.0, no water overlap!)
    addMesh(terrainVisuals, boxGeo(HIGHWAY_W, 0.3, MAP_D), highwayGrassMat, {
      pos: [-MAP_W / 2 + OILFIELD_W + REFINERY_W + HIGHWAY_W / 2, -0.15, 0],
      receiveShadow: true,
    });
    addMesh(terrainVisuals, boxGeo(CELL_SIZE * 2, 0.06, MAP_D), asphaltMat, {
      pos: [14, 0.025, 0],
      receiveShadow: true,
    });
    addMesh(terrainVisuals, boxGeo(0.18, 0.12, MAP_D), curbMat, {
      pos: [11.95, 0.06, 0],
      receiveShadow: true,
    });
    addMesh(terrainVisuals, boxGeo(0.18, 0.12, MAP_D), curbMat, {
      pos: [16.05, 0.06, 0],
      receiveShadow: true,
    });
    addMesh(terrainVisuals, boxGeo(1.6, 0.3, MAP_D), sandMat, {
      pos: [23.2, -0.15, 0],
      receiveShadow: true,
    });

    // 4. Offshore Seabed + Non-Overlapping Open-Top Water Walls + GLSL Water Cutaway Face + GLSL Ocean Surface
    const offshoreCenterX = MAP_W / 2 - OFFSHORE_W / 2; // 30
    const waterDepthH = 2.76; // spans y = -2.90 to -0.14 (strictly below oceanSurface at -0.12!)
    const waterMidY = -1.52;

    addMesh(terrainVisuals, boxGeo(OFFSHORE_W, 0.6, MAP_D), seabedMat, {
      pos: [offshoreCenterX, -3.2, 0],
      receiveShadow: true,
    });

    // Open-top underwater enclosure walls (East, North, Coast West) — zero overlapping top face!
    const eastWaterWall = addMesh(terrainVisuals, planeGeo(MAP_D, waterDepthH), waterSideMat, {
      pos: [MAP_W / 2, waterMidY, 0],
      rot: [0, Math.PI / 2, 0],
    });
    eastWaterWall.renderOrder = 1;

    const northWaterWall = addMesh(terrainVisuals, planeGeo(OFFSHORE_W, waterDepthH), waterSideMat, {
      pos: [offshoreCenterX, waterMidY, -MAP_D / 2],
      rot: [0, Math.PI, 0],
    });
    northWaterWall.renderOrder = 1;

    const coastWaterWall = addMesh(terrainVisuals, planeGeo(MAP_D, waterDepthH), waterSideMat, {
      pos: [MAP_W / 2 - OFFSHORE_W + 0.01, waterMidY, 0],
      rot: [0, -Math.PI / 2, 0],
    });
    coastWaterWall.renderOrder = 1;

    // Dedicated Front Water Cutaway Cross-Section Plane (tracks strataSliceZ, crisp gradient & meniscus!)
    this.waterCutMat = mkMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uTopColor: { value: new THREE.Color('#2ca8e8') },
          uBotColor: { value: new THREE.Color('#093c6e') },
          uMeniscusColor: { value: new THREE.Color('#d8f5ff') },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uTopColor;
          uniform vec3 uBotColor;
          uniform vec3 uMeniscusColor;
          varying vec2 vUv;
          void main() {
            vec3 grad = mix(uBotColor, uTopColor, smoothstep(0.0, 0.96, vUv.y));
            // Subtle sunlit underwater caustics near top
            float shaft1 = sin(vUv.x * 18.0 + uTime * 0.9 + vUv.y * 3.0) * 0.5 + 0.5;
            float shaft2 = sin(vUv.x * 31.0 - uTime * 0.65 - vUv.y * 2.2) * 0.5 + 0.5;
            float caustic = pow(shaft1 * shaft2, 2.0) * smoothstep(0.15, 0.92, vUv.y) * 0.16;
            // Crisp bright meniscus line along the water surface edge
            float meniscus = smoothstep(0.955, 0.995, vUv.y);
            vec3 col = mix(grad + vec3(0.25, 0.55, 0.7) * caustic, uMeniscusColor, meniscus * 0.72);
            float alpha = mix(0.68, 0.58, vUv.y) + meniscus * 0.22;
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.9));
          }
        `,
      })
    );
    this.waterCutFace = addMesh(
      terrainVisuals,
      planeGeo(OFFSHORE_W, waterDepthH + 0.02),
      this.waterCutMat,
      { pos: [offshoreCenterX, waterMidY + 0.01, MAP_D / 2] }
    );
    this.waterCutFace.renderOrder = 2;

    // Steady, Z-Fight-Free GLSL Ocean Surface with Integrated Animated Shore Foam
    this.oceanSurfaceMat = mkMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uClipZ: { value: 22.5 },
          uShallowColor: { value: new THREE.Color('#38bdf8') },
          uDeepColor: { value: new THREE.Color('#0c63a5') },
          uFoamColor: { value: new THREE.Color('#effaff') },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uClipZ;
          uniform vec3 uShallowColor;
          uniform vec3 uDeepColor;
          uniform vec3 uFoamColor;
          varying vec2 vUv;
          varying vec3 vWorldPos;
          void main() {
            if (vWorldPos.z > uClipZ) discard;
            float w1 = sin(vUv.x * 20.0 + uTime * 1.6 + sin(vUv.y * 12.0 - uTime * 0.95) * 0.65);
            float w2 = cos(vUv.y * 30.0 - uTime * 1.25 + vUv.x * 9.0);
            float crest = smoothstep(0.58, 0.96, 0.5 + 0.25 * w1 + 0.25 * w2);
            float shoreWave = sin(vUv.y * 18.0 + uTime * 1.8) * 0.014;
            float shoreDist = max(0.0, vUv.x + shoreWave);
            float shoreLine = smoothstep(0.055, 0.008, shoreDist);
            float shoreBand = smoothstep(0.15, 0.01, shoreDist);
            float shoreRipple = smoothstep(0.38, 0.86, sin(vUv.x * 52.0 - uTime * 2.4) * 0.5 + 0.5);
            vec3 base = mix(uShallowColor, uDeepColor, smoothstep(0.06, 0.85, vUv.x));
            float foamAmt = clamp(crest * 0.28 + shoreLine * 0.82 + shoreBand * shoreRipple * 0.48, 0.0, 1.0);
            vec3 col = mix(base, uFoamColor, foamAmt);
            float alpha = mix(0.74, 0.88, clamp(crest * 0.35 + shoreLine * 0.55, 0.0, 1.0));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    const oceanSurfMesh = addMesh(terrainVisuals, planeGeo(OFFSHORE_W, MAP_D), this.oceanSurfaceMat, {
      pos: [offshoreCenterX, -0.12, 0],
      rot: [-Math.PI / 2, 0, 0],
    });
    oceanSurfMesh.renderOrder = 3;

    // Subsurface Geological Strata & Diorama Plinth
    addMesh(terrainVisuals, boxGeo(landW, 1.6, MAP_D), topsoilMat, { pos: [landCenterX, -1.1, 0] });
    addMesh(terrainVisuals, boxGeo(landW, 2.0, MAP_D), sandstoneMat, { pos: [landCenterX, -2.9, 0] });
    addMesh(terrainVisuals, boxGeo(landW, 1.4, MAP_D), caprockMat, { pos: [landCenterX, -4.6, 0] });
    addMesh(terrainVisuals, boxGeo(landW, 2.8, MAP_D), shaleMat, { pos: [landCenterX, -6.7, 0] });
    addMesh(terrainVisuals, boxGeo(MAP_W, 2.2, MAP_D), bedrockMat, { pos: [0, -9.2, 0] });
    addMesh(terrainVisuals, boxGeo(MAP_W + 0.8, 0.52, MAP_D + 0.8), MAT_CHARCOAL, {
      pos: [0, -10.55, 0],
    });

    // Glowing Orange Cutaway Frame Along Front Diorama Slice Edge
    addMesh(this.cutawayFrameGroup, boxGeo(MAP_W, 0.14, 0.12), MAT_CUTAWAY_RIM, {
      pos: [0, -0.02, MAP_D / 2 + 0.05],
    });
    addMesh(this.cutawayFrameGroup, boxGeo(0.12, 10.35, 0.12), MAT_CUTAWAY_RIM, {
      pos: [-MAP_W / 2 - 0.04, -5.15, MAP_D / 2 + 0.05],
    });
    addMesh(this.cutawayFrameGroup, boxGeo(0.12, 10.35, 0.12), MAT_CUTAWAY_RIM, {
      pos: [MAP_W / 2 + 0.04, -5.15, MAP_D / 2 + 0.05],
    });
    terrainVisuals.add(this.cutawayFrameGroup);

    // Scenic Instanced Props (Trees, Rocks, Road Stripes, Lamps)
    this.buildScenicProps(terrainVisuals, mkMat);

    // Valid-Zone Highlight Guides (visible only in build mode)
    this.zoneOilfield = addMesh(
      terrainVisuals,
      planeGeo(OILFIELD_W - 0.3, MAP_D - 0.3),
      MAT_ZONE_OILFIELD,
      { pos: [-MAP_W / 2 + OILFIELD_W / 2, 0.06, 0], rot: [-Math.PI / 2, 0, 0] }
    );
    this.zoneRefinery = addMesh(
      terrainVisuals,
      planeGeo(REFINERY_W - 0.4, MAP_D - 0.4),
      MAT_ZONE_REFINERY,
      { pos: [-MAP_W / 2 + OILFIELD_W + REFINERY_W / 2, 0.07, 0], rot: [-Math.PI / 2, 0, 0] }
    );
    this.zoneOffshore = addMesh(
      terrainVisuals,
      planeGeo(OFFSHORE_W - 0.3, MAP_D - 0.3),
      MAT_ZONE_OFFSHORE,
      { pos: [MAP_W / 2 - OFFSHORE_W / 2, 0.05, 0], rot: [-Math.PI / 2, 0, 0] }
    );
    this.zoneOilfield.visible = false;
    this.zoneRefinery.visible = false;
    this.zoneOffshore.visible = false;

    // Shared Reservoir Materials
    this.reservoirSharedMats = {
      undiscovered: mkMat(
        new THREE.MeshStandardMaterial({
          color: '#181d25',
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
      ),
      convPocket: mkMat(
        new THREE.MeshStandardMaterial({
          color: '#0b0e12',
          metalness: 0.62,
          roughness: 0.16,
          emissive: '#1a1106',
          emissiveIntensity: 0.4,
        })
      ),
      shalePocket: mkMat(
        new THREE.MeshStandardMaterial({
          color: '#14171c',
          metalness: 0.62,
          roughness: 0.16,
          emissive: '#1a1106',
          emissiveIntensity: 0.4,
        })
      ),
      offshorePocket: mkMat(
        new THREE.MeshStandardMaterial({
          color: '#0b0e12',
          metalness: 0.62,
          roughness: 0.16,
          emissive: '#0d2b3e',
          emissiveIntensity: 0.4,
        })
      ),
      convAccent: mkMat(
        new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          emissive: '#d97706',
          emissiveIntensity: 1.45,
          side: THREE.DoubleSide,
          toneMapped: false,
        })
      ),
      shaleAccent: mkMat(
        new THREE.MeshStandardMaterial({
          color: '#ff8c2b',
          emissive: '#ff6a00',
          emissiveIntensity: 1.45,
          side: THREE.DoubleSide,
          toneMapped: false,
        })
      ),
      offshoreAccent: mkMat(
        new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 1.45,
          side: THREE.DoubleSide,
          toneMapped: false,
        })
      ),
      convMarker: mkMat(
        new THREE.MeshBasicMaterial({
          color: '#f59e0b',
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
        })
      ),
      shaleMarker: mkMat(
        new THREE.MeshBasicMaterial({
          color: '#ff8c2b',
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
        })
      ),
      offshoreMarker: mkMat(
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
        })
      ),
    };

    terrainVisuals.add(this.reservoirsGroup);
    terrainVisuals.add(this.pingsGroup);

    // Animated GLSL Tactical Sonar Hover Reticle (matches exact scan radius!)
    this.surveyCursorMat = mkMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color('#38bdf8') },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv * 2.0 - 1.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float r = length(vUv);
            if (r > 1.0) discard;
            float ang = atan(vUv.y, vUv.x);
            // Crisp outer boundary ring + dashed inner range rings
            float outer = smoothstep(0.955, 0.978, r) * (1.0 - smoothstep(0.985, 1.0, r));
            float tickDash = step(0.0, sin(ang * 18.0));
            float midRing = smoothstep(0.648, 0.662, r) * (1.0 - smoothstep(0.668, 0.682, r)) * (0.35 + 0.65 * tickDash);
            float innerRing = smoothstep(0.32, 0.334, r) * (1.0 - smoothstep(0.34, 0.354, r)) * 0.55;
            // Center precision crosshair
            float crossX = (1.0 - smoothstep(0.008, 0.016, abs(vUv.y))) * step(r, 0.16) * step(0.035, r);
            float crossY = (1.0 - smoothstep(0.008, 0.016, abs(vUv.x))) * step(r, 0.16) * step(0.035, r);
            float centerDot = 1.0 - smoothstep(0.02, 0.036, r);
            // Rotating radar sweep beam
            float sweepAng = mod(ang + uTime * 2.6 + 6.2831853, 6.2831853);
            float sweep = exp(-sweepAng * 2.4) * (1.0 - smoothstep(0.96, 1.0, r));
            float sweepEdge = smoothstep(0.045, 0.0, sweepAng) * (1.0 - smoothstep(0.97, 1.0, r));
            float fill = (1.0 - r * r) * 0.09;
            float alpha = clamp(outer * 0.92 + midRing * 0.45 + innerRing * 0.4 + (crossX + crossY) * 0.75 + centerDot * 0.9 + sweep * 0.24 + sweepEdge * 0.65 + fill, 0.0, 0.92);
            vec3 col = mix(uColor, vec3(0.88, 0.98, 1.0), clamp(outer + sweepEdge + centerDot, 0.0, 1.0));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    const baseScanDiameter = 6.2 * CELL_SIZE * 2;
    this.surveyCursor = addMesh(
      terrainVisuals,
      planeGeo(baseScanDiameter, baseScanDiameter),
      this.surveyCursorMat,
      { pos: [0, 0.14, 0], rot: [-Math.PI / 2, 0, 0] }
    );
    this.surveyCursor.renderOrder = 5;
    this.surveyCursor.visible = false;

    // Build Footprint Highlight & Glowing Perimeter Rim (scaled dynamically, 0 rebuilds)
    this.footprintFill = addMesh(
      this.buildFootprintGroup,
      planeGeo(1, 1),
      MAT_GHOST_FOOTPRINT_VALID,
      { rot: [-Math.PI / 2, 0, 0] }
    );
    this.rimNorth = addMesh(this.buildFootprintGroup, boxGeo(1, 0.06, 0.12), MAT_GHOST_RIM_VALID);
    this.rimSouth = addMesh(this.buildFootprintGroup, boxGeo(1, 0.06, 0.12), MAT_GHOST_RIM_VALID);
    this.rimWest = addMesh(this.buildFootprintGroup, boxGeo(0.12, 0.06, 1), MAT_GHOST_RIM_VALID);
    this.rimEast = addMesh(this.buildFootprintGroup, boxGeo(0.12, 0.06, 1), MAT_GHOST_RIM_VALID);
    this.buildFootprintGroup.visible = false;
    terrainVisuals.add(this.buildFootprintGroup);

    // Disable raycasting on all decorative terrain meshes (only hitPlane is raycasted!)
    disableRaycastRecursive(terrainVisuals);
  }

  private buildScenicProps(
    parent: THREE.Group,
    mkMat: <T extends THREE.Material>(m: T) => T
  ): void {
    const dummy = new THREE.Object3D();

    const trunkGeo = cylGeo(0.1, 0.14, 0.7, 6);
    const trunkMat = mkMat(
      new THREE.MeshStandardMaterial({
        color: '#6e4a2e',
        roughness: 0.92,
        clippingPlanes: [strataClipPlane],
      })
    );
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, TREES.length);

    const botGeo = new THREE.ConeGeometry(0.65, 1.35, 7);
    const topGeo = new THREE.ConeGeometry(0.56, 1.15, 7);
    const rockGeo = new THREE.DodecahedronGeometry(0.7, 0);
    this.ownedGeometries.push(botGeo, topGeo, rockGeo);

    const botMat = mkMat(
      new THREE.MeshStandardMaterial({
        color: '#2f7d3a',
        roughness: 0.85,
        clippingPlanes: [strataClipPlane],
      })
    );
    const topMat = mkMat(
      new THREE.MeshStandardMaterial({
        color: '#3c9446',
        roughness: 0.82,
        clippingPlanes: [strataClipPlane],
      })
    );
    const botMesh = new THREE.InstancedMesh(botGeo, botMat, TREES.length);
    botMesh.castShadow = true;
    const topMesh = new THREE.InstancedMesh(topGeo, topMat, TREES.length);
    topMesh.castShadow = true;

    TREES.forEach(([x, z, s], i) => {
      dummy.position.set(x, 0.35 * s, z);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 1.05 * s, z);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      botMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 1.68 * s, z);
      dummy.scale.set(s * 0.78, s * 0.85, s * 0.78);
      dummy.updateMatrix();
      topMesh.setMatrixAt(i, dummy.matrix);
    });
    trunkMesh.instanceMatrix.needsUpdate = true;
    botMesh.instanceMatrix.needsUpdate = true;
    topMesh.instanceMatrix.needsUpdate = true;

    const rockMat = mkMat(
      new THREE.MeshStandardMaterial({
        color: '#838c96',
        roughness: 0.92,
        clippingPlanes: [strataClipPlane],
      })
    );
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, ROCKS.length);
    ROCKS.forEach(([x, z, s], i) => {
      dummy.position.set(x, s * 0.32, z);
      dummy.rotation.set(i * 0.5, i * 1.1, 0.2);
      dummy.scale.set(s * 1.35, s * 0.75, s);
      dummy.updateMatrix();
      rockMesh.setMatrixAt(i, dummy.matrix);
    });
    rockMesh.instanceMatrix.needsUpdate = true;

    const stripeMat = mkMat(
      new THREE.MeshStandardMaterial({
        color: '#f5c542',
        roughness: 0.45,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -4,
        clippingPlanes: [strataClipPlane],
      })
    );
    const stripeMesh = new THREE.InstancedMesh(boxGeo(0.16, 0.015, 1.5), stripeMat, 14);
    for (let i = 0; i < 14; i++) {
      dummy.position.set(14, 0.06, -MAP_D / 2 + 1.6 + i * 3.1);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stripeMesh.setMatrixAt(i, dummy.matrix);
    }
    stripeMesh.instanceMatrix.needsUpdate = true;

    const lampPostMesh = new THREE.InstancedMesh(cylGeo(0.06, 0.08, 3.1, 6), MAT_STEEL, LAMPS.length);
    const lampHeadMat = mkMat(
      new THREE.MeshStandardMaterial({
        color: '#fff7db',
        emissive: '#fde68a',
        emissiveIntensity: 0.85,
        roughness: 0.3,
      })
    );
    const lampHeadMesh = new THREE.InstancedMesh(boxGeo(0.68, 0.1, 0.2), lampHeadMat, LAMPS.length);
    LAMPS.forEach((z, i) => {
      dummy.position.set(11.75, 1.55, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampPostMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(12.22, 3.05, z);
      dummy.updateMatrix();
      lampHeadMesh.setMatrixAt(i, dummy.matrix);
    });
    lampPostMesh.instanceMatrix.needsUpdate = true;
    lampHeadMesh.instanceMatrix.needsUpdate = true;

    this.ownedInstanced.push(
      trunkMesh,
      botMesh,
      topMesh,
      rockMesh,
      stripeMesh,
      lampPostMesh,
      lampHeadMesh
    );
    parent.add(trunkMesh, botMesh, topMesh, rockMesh, stripeMesh, lampPostMesh, lampHeadMesh);
  }

  public getHitPlane(): THREE.Mesh {
    return this.hitPlane;
  }

  public setCutaway(cutaway: boolean): void {
    this.cutawayFrameGroup.visible = cutaway;
  }

  public syncReservoirs(reservoirs: Reservoir[], _cutaway: boolean): void {
    const activeIds = new Set<string>();

    for (const res of reservoirs) {
      activeIds.add(res.id);
      let vis = this.reservoirVisuals.get(res.id);
      if (!vis) {
        vis = this.createReservoirVisual(res);
        this.reservoirVisuals.set(res.id, vis);
        this.reservoirsGroup.add(vis.root);
      }

      // Trigger celebratory discovery reveal pillar when newly uncovered by sonar!
      if (res.discovered && !vis.wasDiscovered) {
        vis.wasDiscovered = true;
        vis.revealAge = 0.001;
        vis.revealGroup.visible = true;
      } else if (!res.discovered) {
        vis.wasDiscovered = false;
        vis.revealAge = -1;
        vis.revealGroup.visible = false;
      }

      const fillRatio = Math.max(0.15, res.remaining / res.capacity);
      vis.oilPocketMesh.scale.y = fillRatio;
      vis.discoveredGroup.visible = res.discovered;
      // Never spoil undiscovered reservoirs in cutaway view — seismic survey must genuinely uncover them!
      vis.undiscoveredMesh.visible = false;
    }

    for (const [id, vis] of this.reservoirVisuals) {
      if (!activeIds.has(id)) {
        this.reservoirsGroup.remove(vis.root);
        vis.revealBeamMat.dispose();
        vis.revealRingMat.dispose();
        this.reservoirVisuals.delete(id);
      }
    }
  }

  private createReservoirVisual(res: Reservoir): ReservoirVisual {
    const root = new THREE.Group();
    root.position.set(gridToWorldX(res.gx), res.depth, gridToWorldZ(res.gz));

    const rWorld = res.radius * CELL_SIZE * 0.72;
    const height = res.kind === 'shale' ? 1.4 : 1.9;

    const undiscoveredMesh = addMesh(
      root,
      cylGeo(rWorld * 0.75, rWorld * 0.85, height * 0.7, 16),
      this.reservoirSharedMats.undiscovered,
      { noRaycast: true }
    );
    undiscoveredMesh.visible = false;

    const discoveredGroup = new THREE.Group();
    root.add(discoveredGroup);

    const pocketMat =
      res.kind === 'shale'
        ? this.reservoirSharedMats.shalePocket
        : res.kind === 'offshore'
          ? this.reservoirSharedMats.offshorePocket
          : this.reservoirSharedMats.convPocket;
    const accentMat =
      res.kind === 'shale'
        ? this.reservoirSharedMats.shaleAccent
        : res.kind === 'offshore'
          ? this.reservoirSharedMats.offshoreAccent
          : this.reservoirSharedMats.convAccent;
    const markerMat =
      res.kind === 'shale'
        ? this.reservoirSharedMats.shaleMarker
        : res.kind === 'offshore'
          ? this.reservoirSharedMats.offshoreMarker
          : this.reservoirSharedMats.convMarker;

    const oilPocketMesh = addMesh(
      discoveredGroup,
      cylGeo(rWorld * 0.86, rWorld, height, 24),
      pocketMat,
      { noRaycast: true }
    );
    addMesh(discoveredGroup, ringGeo(rWorld * 0.76, rWorld * 0.94, 32), accentMat, {
      pos: [0, height * 0.52, 0],
      rot: [-Math.PI / 2, 0, 0],
      noRaycast: true,
    });
    addMesh(discoveredGroup, ringGeo(rWorld * 0.54, rWorld * 0.68, 28), markerMat, {
      pos: [0, -res.depth + 0.09, 0],
      rot: [-Math.PI / 2, 0, 0],
      noRaycast: true,
    });

    // Newly-discovered lock-on reveal beam + expanding ground highlight ring
    const accentHex =
      res.kind === 'shale' ? '#ff8c2b' : res.kind === 'offshore' ? '#38bdf8' : '#f59e0b';
    const revealGroup = new THREE.Group();
    revealGroup.visible = false;
    root.add(revealGroup);

    const revealBeamMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const beamH = Math.abs(res.depth) + 4.8;
    const beamMesh = addMesh(revealGroup, cylGeo(0.28, 0.85, beamH, 16, 1, true), revealBeamMat, {
      pos: [0, beamH * 0.5 - Math.abs(res.depth) * 0.15, 0],
      noRaycast: true,
    });
    beamMesh.renderOrder = 6;

    const revealRingMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const revealRing = addMesh(revealGroup, ringGeo(0.85, 1.0, 32), revealRingMat, {
      pos: [0, -res.depth + 0.16, 0],
      rot: [-Math.PI / 2, 0, 0],
      noRaycast: true,
    });
    revealRing.renderOrder = 6;

    return {
      id: res.id,
      root,
      undiscoveredMesh,
      discoveredGroup,
      oilPocketMesh,
      wasDiscovered: res.discovered,
      revealAge: -1,
      revealGroup,
      revealBeamMat,
      revealRing,
      revealRingMat,
    };
  }

  public updateToolAndHover(
    activeTool: ActiveTool,
    buildKind: BuildingKind,
    buildRotation: 0 | 1 | 2 | 3,
    hoverCell: { gx: number; gz: number } | null,
    sim: SimulationState
  ): { isValid: boolean } {
    const allowedZones = activeTool === 'build' ? BUILDING_CATALOG[buildKind].allowedZones : [];
    this.zoneOilfield.visible = activeTool === 'build' && allowedZones.includes('oilfield');
    this.zoneRefinery.visible = activeTool === 'build' && allowedZones.includes('refinery');
    this.zoneOffshore.visible = activeTool === 'build' && allowedZones.includes('offshore');

    if (activeTool === 'survey' && hoverCell) {
      this.surveyCursor.visible = true;
      const radScale = sim.unlockedTechs?.includes('seismic_3d') ? 8.4 / 6.2 : 1.0;
      this.surveyCursor.scale.set(radScale, radScale, 1);
      this.surveyCursor.position.set(gridToWorldX(hoverCell.gx), 0.14, gridToWorldZ(hoverCell.gz));
    } else {
      this.surveyCursor.visible = false;
    }

    if (activeTool === 'build' && hoverCell) {
      const check = canPlaceBuilding(
        buildKind,
        hoverCell.gx,
        hoverCell.gz,
        buildRotation,
        sim.buildings,
        sim.zones,
        sim.reservoirs
      );
      const base = BUILDING_CATALOG[buildKind].size;
      const wCells = buildRotation % 2 === 0 ? base.w : base.d;
      const dCells = buildRotation % 2 === 0 ? base.d : base.w;
      const wx = gridToWorldX(hoverCell.gx) + ((wCells - 1) * CELL_SIZE) / 2;
      const wz = gridToWorldZ(hoverCell.gz) + ((dCells - 1) * CELL_SIZE) / 2;
      const fw = wCells * CELL_SIZE;
      const fd = dCells * CELL_SIZE;

      this.buildFootprintGroup.visible = true;
      this.buildFootprintGroup.position.set(wx, 0.09, wz);

      this.footprintFill.scale.set(fw - 0.1, fd - 0.1, 1);
      this.footprintFill.material = check.ok
        ? MAT_GHOST_FOOTPRINT_VALID
        : MAT_GHOST_FOOTPRINT_INVALID;

      const rimMat = check.ok ? MAT_GHOST_RIM_VALID : MAT_GHOST_RIM_INVALID;
      this.rimNorth.material = rimMat;
      this.rimNorth.scale.set(fw, 1, 1);
      this.rimNorth.position.set(0, 0.02, -fd / 2 + 0.08);

      this.rimSouth.material = rimMat;
      this.rimSouth.scale.set(fw, 1, 1);
      this.rimSouth.position.set(0, 0.02, fd / 2 - 0.08);

      this.rimWest.material = rimMat;
      this.rimWest.scale.set(1, 1, fd);
      this.rimWest.position.set(-fw / 2 + 0.08, 0.02, 0);

      this.rimEast.material = rimMat;
      this.rimEast.scale.set(1, 1, fd);
      this.rimEast.position.set(fw / 2 - 0.08, 0.02, 0);

      return { isValid: check.ok };
    }

    this.buildFootprintGroup.visible = false;
    return { isValid: false };
  }

  private lastElapsed = 0;

  private createPingVisual(
    gx: number,
    gz: number,
    foundCount: number,
    nearestBearingRad: number | undefined,
    has3d: boolean
  ): PingVisual {
    const group = new THREE.Group();
    group.position.set(gridToWorldX(gx), 0.16, gridToWorldZ(gz));

    const radiusWorld = (has3d ? 8.4 : 6.2) * CELL_SIZE;
    const isHit = foundCount > 0;
    const hasEcho = !isHit && typeof nearestBearingRad === 'number';
    const primaryHex = isHit ? '#ff9f1c' : '#38bdf8';
    const secondaryHex = isHit ? '#fde047' : '#7dd3fc';

    // 1. High-precision GLSL surface seismic P-wave + S-wave + grid illumination shader
    const waveMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uHit: { value: isHit ? 1.0 : 0.0 },
        uHasEcho: { value: hasEcho ? 1.0 : 0.0 },
        uBearing: { value: nearestBearingRad ?? 0.0 },
        uPrimary: { value: new THREE.Color(primaryHex) },
        uSecondary: { value: new THREE.Color(secondaryHex) },
      },
      vertexShader: `
        varying vec2 vLocal;
        void main() {
          vLocal = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        uniform float uTime;
        uniform float uHit;
        uniform float uHasEcho;
        uniform float uBearing;
        uniform vec3 uPrimary;
        uniform vec3 uSecondary;
        varying vec2 vLocal;
        void main() {
          float r = length(vLocal);
          if (r > 1.0) discard;

          // Ease-out P-wave front (fast crisp leading wave) & S-wave (secondary geological ripple)
          float pFront = 1.0 - pow(1.0 - clamp(uProgress * 1.45, 0.0, 1.0), 3.0);
          float sFront = 1.0 - pow(1.0 - clamp((uProgress - 0.14) * 1.25, 0.0, 1.0), 2.4);

          float pBand = exp(-pow((r - pFront) / 0.028, 2.0));
          float pTrail = smoothstep(pFront - 0.24, pFront, r) * (1.0 - smoothstep(pFront, pFront + 0.018, r)) * 0.34;
          float sBand = exp(-pow((r - sFront) / 0.045, 2.0)) * 0.62 * step(0.14, uProgress);

          // Crisp scanline grid illuminated ONLY behind the passing wavefront
          float gridX = abs(fract(vLocal.x * 6.5) - 0.5);
          float gridY = abs(fract(vLocal.y * 6.5) - 0.5);
          float gridLine = (1.0 - smoothstep(0.0, 0.055, min(gridX, gridY))) * smoothstep(pFront + 0.02, pFront - 0.02, r);
          float gridFade = smoothstep(pFront - 0.35, pFront, r);

          // Outer boundary lock-on flash when scan reaches perimeter
          float edgeLock = exp(-pow((r - 0.985) / 0.022, 2.0)) * smoothstep(0.45, 0.8, pFront);

          // Directional sonar echo wedge pointing toward nearest hidden reservoir!
          float echoWedge = 0.0;
          if (uHasEcho > 0.5) {
            // Note: Plane rotated -PI/2 around X maps local +Y -> world -Z, so world angle = atan(-vLocal.y, vLocal.x)
            float ang = atan(-vLocal.y, vLocal.x);
            float diff = abs(atan(sin(ang - uBearing), cos(ang - uBearing)));
            float sector = (1.0 - smoothstep(0.14, 0.42, diff)) * smoothstep(0.18, 0.98, r);
            float pulse = 0.55 + 0.45 * sin(r * 22.0 - uTime * 9.0);
            echoWedge = sector * pulse * smoothstep(0.12, 0.38, uProgress) * 0.72;
          }

          // Center impact flash
          float coreFlash = exp(-r * 6.5) * max(0.0, 1.0 - uProgress * 3.8);

          float env = 1.0 - smoothstep(0.68, 1.0, uProgress);
          float intensity = (pBand * 1.15 + pTrail + sBand + gridLine * gridFade * 0.42 + edgeLock * (0.45 + uHit * 0.75) + coreFlash * 1.2 + echoWedge) * env;
          if (intensity < 0.01) discard;

          vec3 col = mix(uPrimary, uSecondary, clamp(pBand * 0.7 + coreFlash + echoWedge * 0.6, 0.0, 1.0));
          if (uHit > 0.5 && edgeLock > 0.2) {
            col = mix(col, vec3(1.0, 0.92, 0.55), edgeLock * 0.8);
          }
          gl_FragColor = vec4(col, clamp(intensity, 0.0, 0.95));
        }
      `,
    });
    const wavePlane = addMesh(group, planeGeo(radiusWorld * 2, radiusWorld * 2), waveMat, {
      rot: [-Math.PI / 2, 0, 0],
      noRaycast: true,
    });
    wavePlane.renderOrder = 6;

    // 2. Vertical seismic impact pulse pillar at epicenter
    const beamMat = new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const beamMesh = addMesh(group, cylGeo(0.08, 0.32, 6.2, 14, 1, true), beamMat, {
      pos: [0, 3.1, 0],
      noRaycast: true,
    });
    beamMesh.renderOrder = 7;

    // 3. Subsurface downward acoustic scan cone penetrating into strata cutaway
    const subConeMat = new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const subConeMesh = addMesh(group, cylGeo(0.25, 1.0, 1.0, 28, 1, true), subConeMat, {
      pos: [0, -0.5, 0],
      noRaycast: true,
    });
    subConeMesh.renderOrder = 5;

    // 4. 3D Directional Echo Bearing Pointer (animated glowing chevron gliding toward hidden reservoir!)
    let bearingGroup: THREE.Group | null = null;
    let bearingArrowMesh: THREE.Mesh | null = null;
    let bearingMat: THREE.MeshBasicMaterial | null = null;

    if (hasEcho && typeof nearestBearingRad === 'number') {
      bearingGroup = new THREE.Group();
      // World direction = (cos(bearing), 0, sin(bearing)); align local +X with that direction
      bearingGroup.rotation.y = -nearestBearingRad;
      group.add(bearingGroup);

      bearingMat = new THREE.MeshBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      // Sleek forward-pointing directional chevron arrow gliding outward along +X
      bearingArrowMesh = addMesh(bearingGroup, coneGeo(0.65, 1.6, 4), bearingMat, {
        pos: [radiusWorld * 0.55, 0.42, 0],
        rot: [0, 0, -Math.PI / 2],
        noRaycast: true,
      });
      bearingArrowMesh.renderOrder = 7;
    }

    return {
      group,
      waveMat,
      beamMesh,
      beamMat,
      subConeMesh,
      subConeMat,
      bearingGroup,
      bearingArrowMesh,
      bearingMat,
      radiusWorld,
    };
  }

  public update(elapsed: number, sim: SimulationState): void {
    const dt = Math.min(0.05, Math.max(0, elapsed - this.lastElapsed));
    this.lastElapsed = elapsed;

    // Sync steady GLSL ocean surface, water cutaway cross-section & orange cutaway frame to strataSliceZ
    const sliceZ = strataClipPlane.constant;
    this.oceanSurfaceMat.uniforms.uTime.value = elapsed;
    this.oceanSurfaceMat.uniforms.uClipZ.value = sliceZ;
    this.waterCutMat.uniforms.uTime.value = elapsed;
    this.waterCutFace.position.z = Math.min(MAP_D / 2, Math.max(-MAP_D / 2, sliceZ));
    this.cutawayFrameGroup.position.z = Math.min(0, sliceZ - MAP_D / 2);

    if (this.surveyCursor.visible) {
      this.surveyCursorMat.uniforms.uTime.value = elapsed;
    }

    // Live reservoir depletion fill scale & newly-discovered lock-on beacon animation
    for (const res of sim.reservoirs) {
      const vis = this.reservoirVisuals.get(res.id);
      if (!vis) continue;
      if (res.discovered) {
        vis.oilPocketMesh.scale.y = Math.max(0.15, res.remaining / res.capacity);
      }
      if (vis.revealAge >= 0) {
        vis.revealAge += dt;
        const t = vis.revealAge / 2.4;
        if (t >= 1) {
          vis.revealAge = -1;
          vis.revealGroup.visible = false;
        } else {
          const ease = 1 - Math.pow(1 - t, 3);
          const fade = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
          vis.revealBeamMat.opacity = fade * 0.55;
          vis.revealRingMat.opacity = fade * 0.9;
          const ringScale = 1.2 + ease * (res.radius * CELL_SIZE * 0.95);
          vis.revealRing.scale.set(ringScale, ringScale, 1);
        }
      }
    }

    // Live animated GLSL seismic sonar waves
    if (sim.seismicPings.length === 0 && this.pingVisuals.size === 0) return;

    const has3d = sim.unlockedTechs.includes('seismic_3d');
    this.livePingIds.clear();
    for (const ping of sim.seismicPings) {
      this.livePingIds.add(ping.id);
      let pv = this.pingVisuals.get(ping.id);
      if (!pv) {
        pv = this.createPingVisual(
          ping.gx,
          ping.gz,
          ping.foundCount,
          ping.nearestBearingRad,
          has3d
        );
        this.pingVisuals.set(ping.id, pv);
        this.pingsGroup.add(pv.group);
      }

      const progress = Math.min(1, ping.age / 3.5);
      pv.waveMat.uniforms.uProgress.value = progress;
      pv.waveMat.uniforms.uTime.value = elapsed;

      // Vertical impact pulse snaps up & fades rapidly (0..0.75s)
      const beamT = Math.min(1, ping.age / 0.75);
      pv.beamMesh.visible = beamT < 1;
      if (beamT < 1) {
        const bEase = 1 - Math.pow(1 - beamT, 3);
        const sXZ = 1.0 - bEase * 0.55;
        pv.beamMesh.scale.set(sXZ, 0.35 + bEase * 0.95, sXZ);
        pv.beamMat.opacity = (1 - beamT) * 0.85;
      }

      // Subsurface downward acoustic scan cone expands through topsoil/sandstone/shale
      const subT = Math.min(1, ping.age / 1.8);
      pv.subConeMesh.visible = subT < 1;
      if (subT < 1) {
        const sEase = 1 - Math.pow(1 - subT, 2.5);
        const coneR = 0.8 + sEase * pv.radiusWorld * 0.72;
        const coneH = 0.6 + sEase * 7.6;
        pv.subConeMesh.scale.set(coneR, coneH, coneR);
        pv.subConeMesh.position.y = -coneH * 0.5;
        pv.subConeMat.opacity = (1 - subT) * 0.34;
      }

      // Directional echo pointer smoothly pulses outward toward hidden reservoir
      if (pv.bearingArrowMesh && pv.bearingMat) {
        const pulse = (ping.age * 1.45) % 1;
        const dist = pv.radiusWorld * (0.34 + pulse * 0.56);
        pv.bearingArrowMesh.position.x = dist;
        const fadeEnv = 1 - Math.max(0, (progress - 0.68) / 0.32);
        const pulseAlpha = Math.sin(pulse * Math.PI);
        pv.bearingMat.opacity = fadeEnv * (0.35 + 0.65 * pulseAlpha);
      }
    }

    for (const [id, pv] of this.pingVisuals) {
      if (!this.livePingIds.has(id)) {
        this.pingsGroup.remove(pv.group);
        pv.waveMat.dispose();
        pv.beamMat.dispose();
        pv.subConeMat.dispose();
        pv.bearingMat?.dispose();
        this.pingVisuals.delete(id);
      }
    }
  }

  public dispose(): void {
    for (const vis of this.reservoirVisuals.values()) {
      vis.revealBeamMat.dispose();
      vis.revealRingMat.dispose();
    }
    this.reservoirVisuals.clear();
    for (const pv of this.pingVisuals.values()) {
      pv.waveMat.dispose();
      pv.beamMat.dispose();
      pv.subConeMat.dispose();
      pv.bearingMat?.dispose();
    }
    this.pingVisuals.clear();
    for (const im of this.ownedInstanced) {
      im.dispose();
    }
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    for (const m of this.ownedMaterials) {
      m.dispose();
    }
    this.root.clear();
  }
}
