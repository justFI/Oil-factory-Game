import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BuildingInstance, FluidType } from '../../sim/types';
import {
  getFluidMaterial,
  MAT_BLUE_BRAND,
  MAT_CHARCOAL,
  MAT_CHROME,
  MAT_CONCRETE_LIGHT,
  MAT_CONCRETE_PAD,
  MAT_COPPER,
  MAT_CUTAWAY_RIM,
  MAT_CUTAWAY_SHELL_DOUBLE,
  MAT_DARK_STEEL,
  MAT_GLASS_WINDOW,
  MAT_RUBBER,
  MAT_SAFETY_RED,
  MAT_SAFETY_YELLOW,
  MAT_STEEL,
  MAT_WHITE_PANEL,
} from '../CutawayMaterials';
import { ScaleWorker } from '../ScaleWorker';

const MAT_FRAC_GLOW = new THREE.MeshStandardMaterial({
  color: '#ff7b00',
  emissive: '#ff5500',
  emissiveIntensity: 1.5,
  transparent: true,
  opacity: 0.72,
  toneMapped: false,
});

const MAT_SIGN_GLOW = new THREE.MeshStandardMaterial({
  color: '#fef08a',
  emissive: '#facc15',
  emissiveIntensity: 1.4,
  toneMapped: false,
});

export const FrackingRigModel: React.FC<{
  efficiency: number;
  cutaway: boolean;
  isGhost?: boolean;
}> = React.memo(({ efficiency, cutaway, isGhost = false }) => {
  const pulseRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (isGhost || !pulseRef.current) return;
    const s = 1 + Math.sin(clock.elapsedTime * 5.2) * 0.12 * (0.4 + efficiency);
    pulseRef.current.scale.set(1, s, s);
  });

  return (
    <group>
      {/* Gravel & Concrete Drilling Pad */}
      <mesh position={[0, 0.1, 0]} receiveShadow castShadow={!isGhost}>
        <boxGeometry args={[5.55, 0.2, 3.6]} />
        <meshStandardMaterial color="#b9ae9a" roughness={0.9} />
      </mesh>
      <mesh position={[1.45, 0.22, 0.35]} material={MAT_CONCRETE_PAD}>
        <boxGeometry args={[1.6, 0.1, 1.5]} />
      </mesh>

      {/* 3 Detailed High-Pressure Frac Pump Trucks */}
      {[-1.75, -0.68, 0.38].map((x, idx) => (
        <group key={idx} position={[x, 0.2, -0.82]}>
          {/* Chassis & High-Pressure Pump Skid */}
          <mesh position={[0, 0.34, -0.15]} material={MAT_SAFETY_RED} castShadow={!isGhost}>
            <boxGeometry args={[0.74, 0.56, 1.38]} />
          </mesh>
          <mesh position={[0, 0.68, -0.2]} material={MAT_CHROME}>
            <cylinderGeometry args={[0.16, 0.16, 0.95, 10]} />
          </mesh>
          {/* Cab & Windshield */}
          <mesh position={[0, 0.34, 0.78]} material={MAT_WHITE_PANEL} castShadow={!isGhost}>
            <boxGeometry args={[0.68, 0.52, 0.44]} />
          </mesh>
          <mesh position={[0, 0.44, 1.01]} material={MAT_GLASS_WINDOW}>
            <boxGeometry args={[0.56, 0.22, 0.03]} />
          </mesh>
          {/* Wheels */}
          {[-0.55, 0.15, 0.78].map((wz, wi) => (
            <React.Fragment key={wi}>
              <mesh position={[-0.38, 0.14, wz]} rotation={[0, 0, Math.PI / 2]} material={MAT_RUBBER}>
                <cylinderGeometry args={[0.14, 0.14, 0.09, 8]} />
              </mesh>
              <mesh position={[0.38, 0.14, wz]} rotation={[0, 0, Math.PI / 2]} material={MAT_RUBBER}>
                <cylinderGeometry args={[0.14, 0.14, 0.09, 8]} />
              </mesh>
            </React.Fragment>
          ))}
        </group>
      ))}

      {/* Proppant Sand Silo & High-Pressure Manifold */}
      <group position={[-1.95, 0.2, 0.92]}>
        <mesh position={[0, 0.92, 0]} material={MAT_STEEL} castShadow={!isGhost}>
          <cylinderGeometry args={[0.46, 0.46, 1.65, 14]} />
        </mesh>
        <mesh position={[0, 1.85, 0]} material={MAT_SAFETY_YELLOW}>
          <coneGeometry args={[0.46, 0.38, 14]} />
        </mesh>
      </group>
      <mesh position={[-0.25, 0.42, 0.65]} rotation={[0, 0, Math.PI / 2]} material={MAT_COPPER}>
        <cylinderGeometry args={[0.1, 0.1, 2.8, 10]} />
      </mesh>

      {/* Workover Mast / Lattice Derrick with Crown Block */}
      <group position={[1.45, 0.25, 0.35]}>
        <mesh position={[0, 1.95, 0]} material={MAT_DARK_STEEL} castShadow={!isGhost}>
          <cylinderGeometry args={[0.18, 0.44, 3.8, 4]} />
        </mesh>
        <mesh position={[0, 3.92, 0]} material={MAT_SAFETY_YELLOW}>
          <boxGeometry args={[0.46, 0.22, 0.46]} />
        </mesh>
        {/* Frac Tree Valve Stack */}
        <mesh position={[0, 0.48, 0]} material={MAT_SAFETY_RED}>
          <cylinderGeometry args={[0.22, 0.26, 0.72, 12]} />
        </mesh>
      </group>

      {/* Deep Vertical + 90-Degree Horizontal Shale Wellbore & Multi-Stage Fractures */}
      {!isGhost && (
        <group position={[1.45, 0, 0.35]}>
          {/* Vertical Section Down to -6.85 */}
          <mesh position={[0, -3.4, 0]} material={MAT_STEEL}>
            <cylinderGeometry args={[0.16, 0.16, 6.8, 12]} />
          </mesh>
          {/* Kick-Off Curve Elbow */}
          <mesh position={[-0.45, -6.7, 0]} rotation={[0, 0, -Math.PI / 2]} material={MAT_STEEL}>
            <torusGeometry args={[0.45, 0.15, 8, 12, Math.PI / 2]} />
          </mesh>
          {/* 90° Horizontal Leg Inside Deep Shale Layer */}
          <mesh position={[-2.65, -7.15, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT_STEEL}>
            <cylinderGeometry args={[0.15, 0.15, 4.4, 12]} />
          </mesh>
          {/* Multi-Stage Glowing Hydraulic Fracturing Discs */}
          <group ref={pulseRef} position={[-2.65, -7.15, 0]}>
            {[-1.7, -0.85, 0, 0.85, 1.7].map((fx, fi) => (
              <mesh key={fi} position={[fx, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT_FRAC_GLOW}>
                <cylinderGeometry args={[cutaway ? 1.15 : 0.78, cutaway ? 1.15 : 0.78, 0.16, 14]} />
              </mesh>
            ))}
          </group>
        </group>
      )}
    </group>
  );
});

export const OffshoreRigModel: React.FC<{
  efficiency: number;
  cutaway: boolean;
  isGhost?: boolean;
}> = React.memo(({ efficiency, cutaway, isGhost = false }) => {
  const drillRef = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (isGhost || !drillRef.current) return;
    drillRef.current.rotation.y += Math.min(delta, 0.05) * (1.0 + efficiency * 6.5);
  });

  return (
    <group>
      {/* 4 Steel Jacket Legs Anchored to Seabed (-3.2) with Underwater X-Bracing */}
      {[
        [-1.85, -1.85],
        [1.85, -1.85],
        [-1.85, 1.85],
        [1.85, 1.85],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, -0.55, lz]} material={MAT_DARK_STEEL} castShadow={!isGhost}>
          <cylinderGeometry args={[0.25, 0.34, 5.4, 12]} />
        </mesh>
      ))}
      {/* Jacket Cross-Braces (visible through translucent sea cutaway!) */}
      <mesh position={[0, -0.6, 1.85]} rotation={[0, 0, 0.72]} material={MAT_DARK_STEEL}>
        <cylinderGeometry args={[0.09, 0.09, 4.9, 8]} />
      </mesh>
      <mesh position={[0, -0.6, 1.85]} rotation={[0, 0, -0.72]} material={MAT_DARK_STEEL}>
        <cylinderGeometry args={[0.09, 0.09, 4.9, 8]} />
      </mesh>
      <mesh position={[0, -0.6, -1.85]} rotation={[0, 0, 0.72]} material={MAT_DARK_STEEL}>
        <cylinderGeometry args={[0.09, 0.09, 4.9, 8]} />
      </mesh>
      <mesh position={[0, -0.6, -1.85]} rotation={[0, 0, -0.72]} material={MAT_DARK_STEEL}>
        <cylinderGeometry args={[0.09, 0.09, 4.9, 8]} />
      </mesh>

      {/* Main Lower & Upper Offshore Operations Decks */}
      <mesh position={[0, 1.65, 0]} material={MAT_DARK_STEEL} castShadow={!isGhost}>
        <boxGeometry args={[4.9, 0.24, 4.9]} />
      </mesh>
      <mesh position={[0, 2.25, 0]} material={MAT_SAFETY_YELLOW} castShadow={!isGhost} receiveShadow>
        <boxGeometry args={[5.35, 0.4, 5.35]} />
      </mesh>

      {/* Deck Perimeter Safety Handrails */}
      <mesh position={[0, 2.66, 2.62]} material={MAT_WHITE_PANEL}>
        <boxGeometry args={[5.3, 0.06, 0.06]} />
      </mesh>
      <mesh position={[0, 2.66, -2.62]} material={MAT_WHITE_PANEL}>
        <boxGeometry args={[5.3, 0.06, 0.06]} />
      </mesh>

      {/* Multi-Story Living Quarters & Control Bridge with Windows */}
      <group position={[1.28, 3.12, -1.15]}>
        <mesh material={MAT_WHITE_PANEL} castShadow={!isGhost}>
          <boxGeometry args={[2.18, 1.38, 2.1]} />
        </mesh>
        <mesh position={[0, 0.35, 1.07]} material={MAT_GLASS_WINDOW}>
          <boxGeometry args={[1.65, 0.28, 0.03]} />
        </mesh>
        <mesh position={[0, -0.15, 1.07]} material={MAT_GLASS_WINDOW}>
          <boxGeometry args={[1.65, 0.26, 0.03]} />
        </mesh>
        <mesh position={[-1.1, 0.35, 0]} material={MAT_GLASS_WINDOW}>
          <boxGeometry args={[0.03, 0.28, 1.4]} />
        </mesh>
      </group>

      {/* Cantilevered Helipad with Painted Yellow Circle & "H" */}
      <group position={[1.85, 3.9, -1.15]}>
        <mesh material={MAT_DARK_STEEL} castShadow={!isGhost}>
          <cylinderGeometry args={[1.25, 1.18, 0.14, 20]} />
        </mesh>
        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.88, 1.02, 24]} />
          <meshBasicMaterial color="#facc15" />
        </mesh>
        {/* Painted "H" Markings */}
        <mesh position={[-0.26, 0.085, 0]} material={MAT_WHITE_PANEL}>
          <boxGeometry args={[0.12, 0.02, 0.85]} />
        </mesh>
        <mesh position={[0.26, 0.085, 0]} material={MAT_WHITE_PANEL}>
          <boxGeometry args={[0.12, 0.02, 0.85]} />
        </mesh>
        <mesh position={[0, 0.085, 0]} material={MAT_WHITE_PANEL}>
          <boxGeometry args={[0.52, 0.02, 0.12]} />
        </mesh>
      </group>

      {/* Offshore Deck Pedestal Crane */}
      <group position={[1.75, 2.5, 1.55]}>
        <mesh position={[0, 0.45, 0]} material={MAT_SAFETY_YELLOW}>
          <cylinderGeometry args={[0.28, 0.34, 0.9, 10]} />
        </mesh>
        <mesh position={[0.55, 1.35, 0.35]} rotation={[0.45, 0.4, -0.65]} material={MAT_SAFETY_YELLOW}>
          <boxGeometry args={[0.14, 2.4, 0.14]} />
        </mesh>
      </group>

      {/* Tall Tapered Red Drilling Derrick with Crown Block */}
      <group position={[-0.85, 2.45, 0.35]}>
        <mesh position={[0, 2.25, 0]} material={MAT_SAFETY_RED} castShadow={!isGhost}>
          <cylinderGeometry args={[0.3, 0.8, 4.5, 4]} />
        </mesh>
        <mesh position={[0, 4.6, 0]} material={MAT_SAFETY_YELLOW}>
          <boxGeometry args={[0.62, 0.24, 0.62]} />
        </mesh>
        {/* Cantilevered Mini Flare Boom */}
        <mesh position={[-1.4, 0.85, -1.35]} rotation={[0.45, 0, 0.85]} material={MAT_DARK_STEEL}>
          <cylinderGeometry args={[0.07, 0.11, 2.6, 8]} />
        </mesh>
      </group>

      {/* Subsea Blowout Preventer (BOP) & Rotating Riser */}
      {!isGhost && (
        <group position={[-0.85, 0, 0.35]}>
          <mesh position={[0, -2.95, 0]} material={MAT_SAFETY_YELLOW}>
            <cylinderGeometry args={[0.48, 0.52, 0.85, 12]} />
          </mesh>
          <mesh ref={drillRef} position={[0, -2.5, 0]} material={MAT_CHARCOAL}>
            <cylinderGeometry args={[0.2, 0.2, 9.2, 12]} />
          </mesh>
          {cutaway && (
            <mesh position={[0.22, -2.5, 0.22]} material={MAT_CUTAWAY_RIM}>
              <boxGeometry args={[0.055, 9.0, 0.055]} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
});

export const LoadingBayModel: React.FC<{
  fluid?: FluidType;
  fillRatio: number;
  isGhost?: boolean;
}> = React.memo(({ fluid, fillRatio, isGhost = false }) => {
  const activeFluid = fluid ?? 'gasoline';
  const fluidMat = getFluidMaterial(activeFluid, true);

  return (
    <group>
      {/* Concrete Loading Apron */}
      <mesh position={[0, 0.1, 0]} material={MAT_CONCRETE_PAD} receiveShadow castShadow={!isGhost}>
        <boxGeometry args={[3.7, 0.2, 3.7]} />
      </mesh>
      {/* Safety Yellow Bay Guide Stripes */}
      <mesh position={[0.45, 0.21, -0.85]} material={MAT_SAFETY_YELLOW}>
        <boxGeometry args={[2.1, 0.02, 0.1]} />
      </mesh>
      <mesh position={[0.45, 0.21, 0.85]} material={MAT_SAFETY_YELLOW}>
        <boxGeometry args={[2.1, 0.02, 0.1]} />
      </mesh>

      {/* 4 Steel Gantry Columns & Branded Canopy Roof */}
      {[
        [-1.3, -1.35],
        [1.3, -1.35],
        [-1.3, 1.35],
        [1.3, 1.35],
      ].map(([cx, cz], i) => (
        <mesh key={i} position={[cx, 1.25, cz]} material={MAT_DARK_STEEL} castShadow={!isGhost}>
          <boxGeometry args={[0.18, 2.3, 0.18]} />
        </mesh>
      ))}
      <mesh position={[0, 2.45, 0]} material={MAT_BLUE_BRAND} castShadow={!isGhost}>
        <boxGeometry args={[3.4, 0.26, 3.15]} />
      </mesh>
      <mesh position={[0, 2.58, 0]} material={MAT_WHITE_PANEL}>
        <boxGeometry args={[3.2, 0.08, 2.95]} />
      </mesh>

      {/* Overhead Articulated Fuel Loading Gantry Arms */}
      {[-0.35, 0.45].map((az, i) => (
        <group key={i} position={[0.25, 1.95, az]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={MAT_CHROME}>
            <cylinderGeometry args={[0.07, 0.07, 1.3, 10]} />
          </mesh>
          <mesh position={[0.62, -0.32, 0]} material={MAT_SAFETY_YELLOW}>
            <cylinderGeometry args={[0.06, 0.06, 0.65, 10]} />
          </mesh>
        </group>
      ))}

      {/* Metering Island & Surge Buffer Tank with Live Fluid Sight-Glass */}
      <group position={[-0.95, 0.2, 0.55]}>
        <mesh position={[0, 0.92, 0]} material={MAT_STEEL} castShadow={!isGhost}>
          <cylinderGeometry args={[0.56, 0.56, 1.75, 18]} />
        </mesh>
        <mesh position={[0, 0.22 + Math.max(0.12, fillRatio) * 0.68, 0]} material={fluidMat}>
          <cylinderGeometry args={[0.59, 0.59, Math.max(0.18, fillRatio * 1.3), 18]} />
        </mesh>
        <mesh position={[0, 1.82, 0]} material={MAT_DARK_STEEL}>
          <cylinderGeometry args={[0.58, 0.58, 0.08, 18]} />
        </mesh>
      </group>
    </group>
  );
});

export const GasStationModel: React.FC<{
  building: BuildingInstance;
  cutaway: boolean;
  isGhost?: boolean;
}> = React.memo(({ building, cutaway, isGhost = false }) => {
  const entries = Object.entries(building.buffers) as Array<[FluidType, number]>;
  let dominant: FluidType = 'gasoline';
  let total = 0;
  let best = -1;
  for (const [f, amt] of entries) {
    if (!amt) continue;
    total += amt;
    if (amt > best) {
      best = amt;
      dominant = f;
    }
  }
  const fillRatio = Math.max(0.1, Math.min(0.94, total / 600));
  const fluidMat = getFluidMaterial(dominant, true);

  return (
    <group>
      {/* Forecourt Clean Concrete Pad */}
      <mesh position={[0, 0.08, 0]} material={MAT_CONCRETE_LIGHT} receiveShadow>
        <boxGeometry args={[7.5, 0.16, 7.5]} />
      </mesh>

      {/* Modern Station Convenience Store Kiosk with Glowing Glass Front */}
      <group position={[1.95, 0.16, -1.85]}>
        <mesh position={[0, 0.78, 0]} material={MAT_WHITE_PANEL} castShadow={!isGhost}>
          <boxGeometry args={[2.7, 1.56, 2.5]} />
        </mesh>
        {/* Brand Fascia Roof Band */}
        <mesh position={[0, 1.55, 0]} material={MAT_BLUE_BRAND} castShadow={!isGhost}>
          <boxGeometry args={[2.9, 0.34, 2.7]} />
        </mesh>
        <mesh position={[0, 1.44, 1.37]} material={MAT_SAFETY_YELLOW}>
          <boxGeometry args={[2.86, 0.08, 0.04]} />
        </mesh>
        {/* Storefront Glass Windows */}
        <mesh position={[0, 0.68, 1.27]} material={MAT_GLASS_WINDOW}>
          <boxGeometry args={[2.1, 0.92, 0.04]} />
        </mesh>
        <mesh position={[-1.37, 0.68, 0.15]} material={MAT_GLASS_WINDOW}>
          <boxGeometry args={[0.04, 0.92, 1.5]} />
        </mesh>
      </group>

      {/* Roadside Fuel Price Pylon Sign */}
      <group position={[-3.05, 0.16, -2.8]}>
        <mesh position={[0, 1.45, 0]} material={MAT_DARK_STEEL}>
          <boxGeometry args={[0.26, 2.9, 0.2]} />
        </mesh>
        <mesh position={[0, 2.35, 0]} material={MAT_BLUE_BRAND} castShadow={!isGhost}>
          <boxGeometry args={[1.15, 1.35, 0.3]} />
        </mesh>
        <mesh position={[0, 2.35, 0.16]} material={MAT_SIGN_GLOW}>
          <boxGeometry args={[0.88, 0.92, 0.02]} />
        </mesh>
      </group>

      {/* Fuel Canopy & Multi-Nozzle Dispenser Islands */}
      <group position={[-0.95, 0.16, 0.45]}>
        {/* Concrete Dispenser Island */}
        <mesh position={[0, 0.08, 0]} material={MAT_CONCRETE_PAD}>
          <boxGeometry args={[2.55, 0.16, 0.85]} />
        </mesh>
        {/* Canopy Columns */}
        <mesh position={[-1.45, 1.35, 0]} material={MAT_WHITE_PANEL} castShadow={!isGhost}>
          <boxGeometry args={[0.26, 2.6, 0.26]} />
        </mesh>
        <mesh position={[1.45, 1.35, 0]} material={MAT_WHITE_PANEL} castShadow={!isGhost}>
          <boxGeometry args={[0.26, 2.6, 0.26]} />
        </mesh>
        {/* Illuminated Canopy Roof + Yellow Stripe */}
        <mesh position={[0, 2.7, 0]} material={MAT_BLUE_BRAND} castShadow={!isGhost}>
          <boxGeometry args={[4.4, 0.36, 3.35]} />
        </mesh>
        <mesh position={[0, 2.55, 1.69]} material={MAT_SAFETY_YELLOW}>
          <boxGeometry args={[4.42, 0.08, 0.04]} />
        </mesh>
        {/* Two Detailed Fuel Dispensers */}
        {[-0.68, 0.68].map((px, i) => (
          <group key={i} position={[px, 0.78, 0]}>
            <mesh material={MAT_WHITE_PANEL} castShadow={!isGhost}>
              <boxGeometry args={[0.56, 1.28, 0.44]} />
            </mesh>
            <mesh position={[0, 0.66, 0]} material={MAT_BLUE_BRAND}>
              <boxGeometry args={[0.6, 0.14, 0.48]} />
            </mesh>
            <mesh position={[0, 0.28, 0.23]} material={MAT_CHARCOAL}>
              <boxGeometry args={[0.4, 0.32, 0.03]} />
            </mesh>
            {/* Side Nozzle Holster */}
            <mesh position={[0.3, 0.08, 0]} material={MAT_SAFETY_RED}>
              <boxGeometry args={[0.08, 0.36, 0.14]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* SIGNATURE EXPLODED WORKS UNDERGROUND CUTAWAY STORAGE TANK */}
      {!isGhost && (
        <group position={[0.2, -1.78, 1.5]}>
          {/* Outer Double-Wall Cylinder */}
          <mesh
            rotation={[0, 0, Math.PI / 2]}
            material={cutaway ? MAT_CUTAWAY_SHELL_DOUBLE : MAT_STEEL}
          >
            <cylinderGeometry
              args={[
                1.08,
                1.08,
                4.7,
                24,
                1,
                cutaway,
                cutaway ? Math.PI * 0.65 : 0,
                cutaway ? Math.PI * 1.35 : Math.PI * 2,
              ]}
            />
          </mesh>
          {/* Domed End Caps */}
          <mesh position={[-2.35, 0, 0]} material={MAT_STEEL}>
            <sphereGeometry args={[1.08, 18, 12]} />
          </mesh>
          <mesh position={[2.35, 0, 0]} material={MAT_STEEL}>
            <sphereGeometry args={[1.08, 18, 12]} />
          </mesh>
          {/* Glowing Orange Cutaway Rim & Dynamic Fuel Level */}
          {cutaway && (
            <group>
              <mesh position={[0, 1.05, 0.46]} material={MAT_CUTAWAY_RIM}>
                <boxGeometry args={[4.7, 0.07, 0.07]} />
              </mesh>
              <mesh position={[0, -1.05, 0.46]} material={MAT_CUTAWAY_RIM}>
                <boxGeometry args={[4.7, 0.07, 0.07]} />
              </mesh>
              <mesh
                position={[0, -0.94 + fillRatio * 0.88, 0]}
                rotation={[0, 0, Math.PI / 2]}
                material={fluidMat}
              >
                <cylinderGeometry
                  args={[0.94 * Math.sqrt(fillRatio), 0.94 * Math.sqrt(fillRatio), 4.45, 20]}
                />
              </mesh>
            </group>
          )}
          {/* Submerged Turbine Pump Riser & Manhole Access Collar */}
          <mesh position={[-1.15, 1.25, -1.0]} material={MAT_CHROME}>
            <cylinderGeometry args={[0.1, 0.1, 1.9, 10]} />
          </mesh>
          <mesh position={[0.9, 1.38, 0]} material={MAT_SAFETY_YELLOW}>
            <cylinderGeometry args={[0.32, 0.36, 0.72, 12]} />
          </mesh>
        </group>
      )}

      {!isGhost && <ScaleWorker position={[1.95, 0.16, 0.72]} rotationY={-0.6} />}
    </group>
  );
});
