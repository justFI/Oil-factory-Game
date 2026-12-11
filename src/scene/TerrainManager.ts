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
  MAT_SURVEY_CURSOR,
  MAT_ZONE_OFFSHORE,
  MAT_ZONE_OILFIELD,
  MAT_ZONE_REFINERY,
  strataClipPlane,
} from './CutawayMaterials';
import { getProceduralTextures } from './ProceduralTextures';
import {
  addMesh,
  boxGeo,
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
}

interface PingVisual {
  group: THREE.Group;
  topRing: THREE.Mesh;
  subRing: THREE.Mesh;
  topMat: THREE.MeshBasicMaterial;
  subMat: THREE.MeshBasicMaterial;
}

export class TerrainManager {
  public readonly root = new THREE.Group();
  private readonly hitPlane: THREE.Mesh;
  private readonly waterMesh: THREE.Mesh;
  private readonly oceanSurfaceMat: THREE.ShaderMaterial;
  private readonly foamMesh: THREE.Mesh;
  private readonly cutawayFrameGroup = new THREE.Group();

  private readonly zoneOilfield: THREE.Mesh;
  private readonly zoneRefinery: THREE.Mesh;
  private readonly zoneOffshore: THREE.Mesh;

  private readonly surveyCursor: THREE.Mesh;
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
    const waterMat = mkMat(
      new THREE.MeshStandardMaterial({
        color: '#1785cc',
        emissive: '#08385c',
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 0.62,
        roughness: 0.14,
        metalness: 0.18,
        envMapIntensity: 1.25,
        clippingPlanes: [strataClipPlane],
      })
    );
    const foamMat = mkMat(
      new THREE.MeshBasicMaterial({
        color: '#e0f7ff',
        transparent: true,
        opacity: 0.62,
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
    // 3. Highway Zone, Asphalt Road, Curbs, Coast Sand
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
    addMesh(terrainVisuals, boxGeo(1.6, 0.34, MAP_D), sandMat, {
      pos: [23.3, -0.12, 0],
      receiveShadow: true,
    });

    // 4. Offshore Seabed, Animated Water Volume & Custom GLSL Ocean Surface Shader (#05)
    addMesh(terrainVisuals, boxGeo(OFFSHORE_W, 0.6, MAP_D), seabedMat, {
      pos: [MAP_W / 2 - OFFSHORE_W / 2, -3.2, 0],
      receiveShadow: true,
    });
    this.waterMesh = addMesh(terrainVisuals, boxGeo(OFFSHORE_W, 2.78, MAP_D), waterMat, {
      pos: [MAP_W / 2 - OFFSHORE_W / 2, -1.52, 0],
    });
    this.oceanSurfaceMat = mkMat(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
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
            float w1 = sin(vUv.x * 22.0 + uTime * 1.9 + sin(vUv.y * 14.0 - uTime * 1.1) * 0.7);
            float w2 = cos(vUv.y * 34.0 - uTime * 1.45 + vUv.x * 10.0);
            float crest = smoothstep(0.55, 0.98, 0.5 + 0.25 * w1 + 0.25 * w2);
            float shoreBand = smoothstep(0.14, 0.0, vUv.x);
            float shoreRipple = smoothstep(0.35, 0.85, sin(vUv.x * 55.0 - uTime * 2.8) * 0.5 + 0.5);
            vec3 base = mix(uShallowColor, uDeepColor, smoothstep(0.05, 0.85, vUv.x));
            vec3 col = mix(base, uFoamColor, clamp(crest * 0.34 + shoreBand * shoreRipple * 0.75, 0.0, 1.0));
            float alpha = mix(0.68, 0.82, crest * 0.4 + shoreBand * 0.5);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    addMesh(terrainVisuals, planeGeo(OFFSHORE_W, MAP_D), this.oceanSurfaceMat, {
      pos: [MAP_W / 2 - OFFSHORE_W / 2, -0.11, 0],
      rot: [-Math.PI / 2, 0, 0],
    });
    this.foamMesh = addMesh(terrainVisuals, boxGeo(0.42, 0.05, MAP_D - 0.4), foamMat, {
      pos: [24.15, -0.09, 0],
    });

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

    // Survey Hover Cursor
    this.surveyCursor = addMesh(
      terrainVisuals,
      ringGeo(CELL_SIZE * 2.6, CELL_SIZE * 3.1, 36),
      MAT_SURVEY_CURSOR,
      { pos: [0, 0.12, 0], rot: [-Math.PI / 2, 0, 0] }
    );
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

      const fillRatio = Math.max(0.15, res.remaining / res.capacity);
      vis.oilPocketMesh.scale.y = fillRatio;
      vis.discoveredGroup.visible = res.discovered;
      // Never spoil undiscovered reservoirs in cutaway view — seismic survey must genuinely uncover them!
      vis.undiscoveredMesh.visible = false;
    }

    for (const [id, vis] of this.reservoirVisuals) {
      if (!activeIds.has(id)) {
        this.reservoirsGroup.remove(vis.root);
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

    return { id: res.id, root, undiscoveredMesh, discoveredGroup, oilPocketMesh };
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
      const radScale = sim.unlockedTechs?.includes('seismic_3d') ? 1.35 : 1.0;
      this.surveyCursor.scale.setScalar(radScale);
      this.surveyCursor.position.set(gridToWorldX(hoverCell.gx), 0.12, gridToWorldZ(hoverCell.gz));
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

  public update(elapsed: number, sim: SimulationState): void {
    const wave = Math.sin(elapsed * 1.45) * 0.045;
    this.waterMesh.position.y = -1.52 + wave;
    this.foamMesh.position.x = 24.15 + Math.sin(elapsed * 1.8) * 0.14;
    this.oceanSurfaceMat.uniforms.uTime.value = elapsed;
    this.oceanSurfaceMat.uniforms.uClipZ.value = strataClipPlane.constant;

    // Live reservoir depletion fill scale (no rebuild!)
    for (const res of sim.reservoirs) {
      const vis = this.reservoirVisuals.get(res.id);
      if (vis && res.discovered) {
        vis.oilPocketMesh.scale.y = Math.max(0.15, res.remaining / res.capacity);
      }
    }

    // Live animated seismic survey rings
    if (sim.seismicPings.length === 0 && this.pingVisuals.size === 0) return;

    this.livePingIds.clear();
    for (const ping of sim.seismicPings) {
      this.livePingIds.add(ping.id);
      let pv = this.pingVisuals.get(ping.id);
      if (!pv) {
        const group = new THREE.Group();
        group.position.set(gridToWorldX(ping.gx), 0.14, gridToWorldZ(ping.gz));
        const topMat = new THREE.MeshBasicMaterial({
          color: ping.foundCount > 0 ? '#ff8c00' : '#38bdf8',
          transparent: true,
          opacity: 1,
          side: THREE.DoubleSide,
        });
        const subMat = new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.7,
          side: THREE.DoubleSide,
        });
        const topRing = addMesh(group, ringGeo(1.4, 1.75, 40), topMat, {
          rot: [-Math.PI / 2, 0, 0],
          noRaycast: true,
        });
        const subRing = addMesh(group, ringGeo(1.1, 1.35, 32), subMat, {
          rot: [-Math.PI / 2, 0, 0],
          noRaycast: true,
        });
        pv = { group, topRing, subRing, topMat, subMat };
        this.pingVisuals.set(ping.id, pv);
        this.pingsGroup.add(group);
      }

      const scale = 1 + ping.age * 4.5;
      const opacity = Math.max(0, 1 - ping.age / 3.5);
      pv.topRing.scale.set(scale, scale, 1);
      pv.topMat.opacity = opacity;
      pv.subRing.position.y = -ping.age * 2.2;
      pv.subRing.scale.set(scale * 0.8, scale * 0.8, 1);
      pv.subMat.opacity = opacity * 0.7;
    }

    for (const [id, pv] of this.pingVisuals) {
      if (!this.livePingIds.has(id)) {
        this.pingsGroup.remove(pv.group);
        pv.topMat.dispose();
        pv.subMat.dispose();
        this.pingVisuals.delete(id);
      }
    }
  }

  public dispose(): void {
    for (const pv of this.pingVisuals.values()) {
      pv.topMat.dispose();
      pv.subMat.dispose();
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
