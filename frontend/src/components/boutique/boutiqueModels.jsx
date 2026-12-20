import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { extend } from '@react-three/fiber';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

extend({ RoundedBoxGeometry });

export const COLORS = {
  facade: '#f2e7d5',
  trim: '#e6d8c1',
  base: '#d7c5ad',
  forest: '#2f6b4f',
  forestDark: '#24523d',
  clay: '#b4552d',
  clayLight: '#c96a43',
  cream: '#f7efe2',
  ink: '#171614',
  brass: '#c9a35c',
  wood: '#5a4636',
  pot: '#b86a47',
  leafA: '#2f6b4f',
  leafB: '#3b7d5c',
  leafC: '#28573f',
  ground: '#e8dfd1',
  groundDark: '#d5c8b5',
};

/* Shared helpers ---------------------------------------------------- */

function makeArchGeometry(width, height, depth = 0.06) {
  const r = width / 2;
  const straight = Math.max(height - r, 0.01);
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(-r, straight);
  shape.absarc(0, straight, r, Math.PI, 0, true);
  shape.lineTo(r, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 });
  geo.translate(0, 0, -depth / 2);

  // Normalise UVs so canvas textures map cleanly onto the arch (0..1).
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, (pos.getX(i) + r) / width, pos.getY(i) / height);
  }
  uv.needsUpdate = true;
  return geo;
}

function useArch(width, height, depth) {
  const geo = useMemo(() => makeArchGeometry(width, height, depth), [width, height, depth]);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

const brassMaterial = {
  color: COLORS.brass,
  metalness: 0.72,
  roughness: 0.28,
};

/* Display platform -------------------------------------------------- */

export function Stage({ shadowTex }) {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.66, 0.45]} renderOrder={-1}>
        <planeGeometry args={[15, 11]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.85} depthWrite={false} toneMapped={false} />
      </mesh>

      {/* stepped stone base */}
      <mesh position={[0, -0.53, 0.45]} receiveShadow>
        <roundedBoxGeometry args={[10.9, 0.24, 7.6, 3, 0.1]} />
        <meshStandardMaterial color={COLORS.groundDark} roughness={0.95} />
      </mesh>
      <mesh position={[0, -0.21, 0.45]} receiveShadow castShadow>
        <roundedBoxGeometry args={[10.3, 0.42, 6.9, 4, 0.14]} />
        <meshStandardMaterial color={COLORS.ground} roughness={0.92} />
      </mesh>

      {/* forecourt paving */}
      <mesh position={[0, 0.016, 2.95]} receiveShadow>
        <boxGeometry args={[7.1, 0.032, 1.5]} />
        <meshStandardMaterial color="#efe7da" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.018, 2.95]} receiveShadow>
        <boxGeometry args={[5.6, 0.036, 0.04]} />
        <meshStandardMaterial color="#d9cdbb" roughness={0.95} />
      </mesh>

      {/* doorstep */}
      <mesh position={[0, 0.07, 1.92]} receiveShadow castShadow>
        <roundedBoxGeometry args={[2.2, 0.14, 0.72, 2, 0.05]} />
        <meshStandardMaterial color="#e4d9c8" roughness={0.9} />
      </mesh>
      {/* welcome mat */}
      <mesh position={[0, 0.035, 2.4]} receiveShadow>
        <boxGeometry args={[1.36, 0.03, 0.46]} />
        <meshStandardMaterial color={COLORS.forest} roughness={0.95} />
      </mesh>
    </group>
  );
}

/* The boutique building --------------------------------------------- */

export function Boutique({ textures }) {
  const doorFrameGeo = useArch(2.04, 3.26, 0.12);
  const doorLeafGeo = useArch(1.7, 2.92, 0.05);
  const winFrameGeo = useArch(2.04, 2.86, 0.12);
  const winGlassGeo = useArch(1.72, 2.54, 0.04);

  const stripeCount = 9;
  const awningWidth = 2.36;
  const stripeW = awningWidth / stripeCount;
  const slope = 0.405;
  const awningLen = 1.14;

  return (
    <group>
      {/* main volume */}
      <mesh position={[0, 2.3, -0.55]} castShadow receiveShadow>
        <boxGeometry args={[7.4, 4.6, 4.3]} />
        <meshStandardMaterial color={COLORS.facade} roughness={0.92} />
      </mesh>
      {/* cornice / roof slab */}
      <mesh position={[0, 4.73, -0.55]} castShadow receiveShadow>
        <roundedBoxGeometry args={[7.78, 0.26, 4.66, 3, 0.07]} />
        <meshStandardMaterial color={COLORS.trim} roughness={0.88} />
      </mesh>
      <mesh position={[0, 4.9, -0.55]} castShadow receiveShadow>
        <roundedBoxGeometry args={[7.2, 0.12, 4.1, 2, 0.05]} />
        <meshStandardMaterial color="#e0d1ba" roughness={0.9} />
      </mesh>
      {/* plinth + corner pilasters */}
      <mesh position={[0, 0.15, 1.64]} receiveShadow>
        <boxGeometry args={[7.44, 0.3, 0.14]} />
        <meshStandardMaterial color={COLORS.base} roughness={0.92} />
      </mesh>
      {[-3.56, 3.56].map((x) => (
        <mesh key={x} position={[x, 2.32, 1.66]} castShadow receiveShadow>
          <boxGeometry args={[0.3, 4.36, 0.16]} />
          <meshStandardMaterial color={COLORS.trim} roughness={0.9} />
        </mesh>
      ))}

      {/* arched display windows */}
      {[-2.28, 2.28].map((x, i) => (
        <group key={x} position={[x, 0.78, 0]}>
          <mesh geometry={winFrameGeo} position={[0, 0, 1.68]} castShadow receiveShadow>
            <meshStandardMaterial color={COLORS.forest} roughness={0.55} />
          </mesh>
          <mesh geometry={winGlassGeo} position={[0, 0.16, 1.755]}>
            <meshStandardMaterial
              map={i === 0 ? textures.windowWomen : textures.windowKids}
              emissiveMap={i === 0 ? textures.windowWomen : textures.windowKids}
              emissive="#ffd9a4"
              emissiveIntensity={0.42}
              roughness={0.45}
            />
          </mesh>
          {/* sill */}
          <mesh position={[0, -0.08, 1.8]} castShadow receiveShadow>
            <boxGeometry args={[2.16, 0.14, 0.3]} />
            <meshStandardMaterial color={COLORS.trim} roughness={0.85} />
          </mesh>
          {/* mullion */}
          <mesh position={[0, 0.95, 1.775]}>
            <boxGeometry args={[0.055, 1.7, 0.035]} />
            <meshStandardMaterial color={COLORS.forest} roughness={0.55} />
          </mesh>
        </group>
      ))}

      {/* side elevation windows */}
      {[1, -1].map((side) => (
        <group key={side} position={[side * 3.72, 1.15, -0.55]} rotation-y={(Math.PI / 2) * side}>
          <mesh geometry={winFrameGeo} scale={0.82} castShadow>
            <meshStandardMaterial color={COLORS.forest} roughness={0.55} />
          </mesh>
          <mesh geometry={winGlassGeo} scale={0.82} position={[0, 0.13, 0.08]}>
            <meshStandardMaterial
              color="#f4cf98"
              emissive="#f4c88b"
              emissiveIntensity={0.55}
              roughness={0.5}
            />
          </mesh>
        </group>
      ))}

      {/* arched entrance */}
      <group position={[0, 0.1, 0]}>
        <mesh geometry={doorFrameGeo} position={[0, 0, 1.69]} castShadow receiveShadow>
          <meshStandardMaterial color={COLORS.forest} roughness={0.55} />
        </mesh>
        <mesh geometry={doorLeafGeo} position={[0, 0.12, 1.765]}>
          <meshStandardMaterial
            map={textures.door}
            emissiveMap={textures.door}
            emissive="#ffcf96"
            emissiveIntensity={0.22}
            roughness={0.6}
          />
        </mesh>
        {/* brass pull handle */}
        <mesh position={[0.58, 1.5, 1.835]} castShadow>
          <cylinderGeometry args={[0.028, 0.028, 0.42, 12]} />
          <meshStandardMaterial {...brassMaterial} />
        </mesh>
        {[-0.15, 0.15].map((dy) => (
          <mesh key={dy} position={[0.58, 1.5 + dy, 1.81]}>
            <cylinderGeometry args={[0.016, 0.016, 0.06, 8]} />
            <meshStandardMaterial {...brassMaterial} />
          </mesh>
        ))}
        {/* brass kick plate */}
        <mesh position={[0, 0.24, 1.795]}>
          <boxGeometry args={[1.5, 0.12, 0.02]} />
          <meshStandardMaterial {...brassMaterial} />
        </mesh>
      </group>

      {/* striped awning above the door */}
      <group position={[0, 3.3, 1.6]} rotation-x={slope}>
        {Array.from({ length: stripeCount }).map((_, i) => (
          <mesh
            key={i}
            position={[-awningWidth / 2 + stripeW * (i + 0.5), 0, awningLen / 2]}
            castShadow
          >
            <boxGeometry args={[stripeW - 0.012, 0.045, awningLen]} />
            <meshStandardMaterial color={i % 2 === 0 ? COLORS.clay : COLORS.cream} roughness={0.85} />
          </mesh>
        ))}
      </group>
      {Array.from({ length: stripeCount }).map((_, i) => (
        <mesh
          key={`valance-${i}`}
          position={[-awningWidth / 2 + stripeW * (i + 0.5), 2.745, 2.645]}
          castShadow
        >
          <boxGeometry args={[stripeW - 0.012, 0.2, 0.04]} />
          <meshStandardMaterial color={i % 2 === 0 ? COLORS.clay : COLORS.cream} roughness={0.85} />
        </mesh>
      ))}
      {/* awning brackets */}
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} position={[x, 3.06, 1.8]} rotation-x={-0.9}>
          <cylinderGeometry args={[0.018, 0.018, 0.55, 8]} />
          <meshStandardMaterial color={COLORS.forestDark} roughness={0.6} />
        </mesh>
      ))}

      {/* signboard */}
      <mesh position={[0, 4.02, 1.67]} castShadow>
        <roundedBoxGeometry args={[3.26, 0.74, 0.1, 3, 0.035]} />
        <meshStandardMaterial color={COLORS.ink} roughness={0.7} />
      </mesh>
      <mesh position={[0, 4.02, 1.726]}>
        <planeGeometry args={[3.18, 0.71]} />
        <meshBasicMaterial map={textures.sign} toneMapped={false} />
      </mesh>

      {/* wall sconces either side of the sign */}
      {[-2.28, 2.28].map((x) => (
        <group key={`sconce-${x}`} position={[x, 4.02, 1.66]}>
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.035, 0.035, 0.14, 10]} />
            <meshStandardMaterial {...brassMaterial} />
          </mesh>
          <mesh position={[0, 0, 0.12]}>
            <sphereGeometry args={[0.085, 16, 12]} />
            <meshStandardMaterial
              color="#fff0cf"
              emissive="#ffb85c"
              emissiveIntensity={1.8}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* Dress form mannequins --------------------------------------------- */

export function DressForm({ position, rotation = 0, dressColor, beltColor, scale = 1 }) {
  const dressGeo = useMemo(() => {
    const profile = [
      [0, 0], [0.5, 0], [0.48, 0.14], [0.4, 0.55], [0.29, 0.86],
      [0.23, 1.02], [0.31, 1.22], [0.34, 1.34], [0.27, 1.45],
      [0.12, 1.52], [0, 1.54],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(profile, 36);
  }, []);
  useEffect(() => () => dressGeo.dispose(), [dressGeo]);

  return (
    <group position={position} rotation-y={rotation} scale={scale}>
      <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.34, 0.39, 0.09, 28]} />
        <meshStandardMaterial color="#2a2521" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.028, 0.028, 0.84, 12]} />
        <meshStandardMaterial {...brassMaterial} />
      </mesh>
      <mesh geometry={dressGeo} position={[0, 0.84, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={dressColor} roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.84 + 1.02, 0]} rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[0.238, 0.032, 10, 32]} />
        <meshStandardMaterial color={beltColor} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.84 + 1.56, 0]} castShadow>
        <sphereGeometry args={[0.09, 16, 12]} />
        <meshStandardMaterial color={COLORS.wood} roughness={0.6} />
      </mesh>
    </group>
  );
}

/* Clothing rail ------------------------------------------------------ */

export function ClothingRack({ position, rotation = 0 }) {
  const garments = [
    { x: -0.62, h: 0.92, color: COLORS.clay },
    { x: -0.31, h: 1.04, color: '#f1e4cf' },
    { x: 0.0, h: 0.86, color: COLORS.forest },
    { x: 0.31, h: 0.98, color: '#1e1d1b' },
    { x: 0.62, h: 0.9, color: '#d7a183' },
  ];
  const barY = 1.62;

  return (
    <group position={position} rotation-y={rotation}>
      <mesh position={[0, barY, 0]} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.028, 0.028, 1.84, 12]} />
        <meshStandardMaterial {...brassMaterial} />
      </mesh>
      {[-0.86, 0.86].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, barY / 2, 0]} castShadow>
            <cylinderGeometry args={[0.026, 0.026, barY, 12]} />
            <meshStandardMaterial {...brassMaterial} />
          </mesh>
          <mesh position={[0, 0.035, 0]} rotation-x={Math.PI / 2} castShadow receiveShadow>
            <cylinderGeometry args={[0.026, 0.026, 0.78, 12]} />
            <meshStandardMaterial {...brassMaterial} />
          </mesh>
        </group>
      ))}
      {garments.map((g, i) => {
        const top = barY - 0.1;
        const bodyTop = top - 0.16;
        const tilt = (i - 2) * 0.045;
        return (
          <group key={i} position={[g.x, 0, (i % 2 === 0 ? 1 : -1) * 0.035]} rotation-y={0.18 + tilt}>
            {/* hanger hook */}
            <mesh position={[0, top - 0.06, 0]}>
              <cylinderGeometry args={[0.011, 0.011, 0.18, 6]} />
              <meshStandardMaterial {...brassMaterial} />
            </mesh>
            {/* shoulders */}
            <mesh position={[0, bodyTop, 0]} castShadow>
              <boxGeometry args={[0.36, 0.09, 0.055]} />
              <meshStandardMaterial color={g.color} roughness={0.85} />
            </mesh>
            {/* garment body */}
            <mesh position={[0, bodyTop - 0.05 - (g.h - 0.09) / 2, 0]} castShadow>
              <boxGeometry args={[0.3, g.h - 0.09, 0.05]} />
              <meshStandardMaterial color={g.color} roughness={0.85} />
            </mesh>
          </group>
        );
      })}
      {/* shopping bag on the floor beside the rail */}
      <group position={[1.12, 0, 0.18]} rotation-y={-0.3}>
        <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.4, 0.16]} />
          <meshStandardMaterial color="#d9b48c" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.41, 0]} rotation-x={Math.PI / 2} castShadow>
          <torusGeometry args={[0.09, 0.015, 8, 20]} />
          <meshStandardMaterial color={COLORS.clay} roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.24, 0.083]}>
          <planeGeometry args={[0.24, 0.12]} />
          <meshStandardMaterial color={COLORS.clay} roughness={0.85} />
        </mesh>
      </group>
    </group>
  );
}

/* Potted tree -------------------------------------------------------- */

export function Plant({ position, scale = 1 }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.26, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.3, 0.21, 0.52, 20]} />
        <meshStandardMaterial color={COLORS.pot} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.53, 0]} castShadow>
        <cylinderGeometry args={[0.33, 0.33, 0.07, 20]} />
        <meshStandardMaterial color="#a65a39" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.56, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.28, 20]} />
        <meshStandardMaterial color="#3d2f24" roughness={1} />
      </mesh>
      <mesh position={[0, 0.96, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.05, 0.82, 8]} />
        <meshStandardMaterial color={COLORS.wood} roughness={0.9} />
      </mesh>
      <mesh position={[0.02, 1.5, 0.02]} castShadow>
        <icosahedronGeometry args={[0.36, 1]} />
        <meshStandardMaterial color={COLORS.leafA} flatShading roughness={0.85} />
      </mesh>
      <mesh position={[-0.24, 1.28, 0.08]} castShadow>
        <icosahedronGeometry args={[0.26, 1]} />
        <meshStandardMaterial color={COLORS.leafB} flatShading roughness={0.85} />
      </mesh>
      <mesh position={[0.25, 1.3, -0.06]} castShadow>
        <icosahedronGeometry args={[0.27, 1]} />
        <meshStandardMaterial color={COLORS.leafC} flatShading roughness={0.85} />
      </mesh>
      <mesh position={[0.02, 1.82, 0.02]} castShadow>
        <icosahedronGeometry args={[0.2, 1]} />
        <meshStandardMaterial color={COLORS.leafB} flatShading roughness={0.85} />
      </mesh>
    </group>
  );
}

/* A-frame chalkboard sign -------------------------------------------- */

export function AframeSign({ position, rotation = 0, texture }) {
  return (
    <group position={position} rotation-y={rotation}>
      <mesh position={[0, 0.45, 0.085]} rotation-x={-0.2} castShadow>
        <boxGeometry args={[0.58, 0.9, 0.035]} />
        <meshStandardMaterial color={COLORS.ink} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.453, 0.108]} rotation-x={-0.2}>
        <planeGeometry args={[0.5, 0.82]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.45, -0.085]} rotation-x={0.2} castShadow>
        <boxGeometry args={[0.58, 0.9, 0.035]} />
        <meshStandardMaterial color={COLORS.ink} roughness={0.8} />
      </mesh>
    </group>
  );
}

/* Festoon string lights ---------------------------------------------- */

export function StringLights() {
  const { wireGeo, bulbs } = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 24; i += 1) {
      const t = i / 24;
      const s = Math.sin(t * Math.PI);
      pts.push(new THREE.Vector3(-3.82 + t * 7.64, 4.76 - s * 0.2, 1.78 + s * 0.42));
    }
    const wire = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.009, 6, false);
    const count = 11;
    const list = [];
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const s = Math.sin(t * Math.PI);
      list.push([-3.82 + t * 7.64, 4.76 - s * 0.2 - 0.07, 1.78 + s * 0.42]);
    }
    return { wireGeo: wire, bulbs: list };
  }, []);
  useEffect(() => () => wireGeo.dispose(), [wireGeo]);

  return (
    <group>
      <mesh geometry={wireGeo}>
        <meshStandardMaterial color="#3b2f24" roughness={0.8} />
      </mesh>
      {bulbs.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.052, 12, 10]} />
          <meshStandardMaterial
            color="#ffe1ad"
            emissive="#ffb85c"
            emissiveIntensity={2.1}
            roughness={0.4}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}
