import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useBoutiqueTextures } from './boutiqueTextures.js';
import {
  AframeSign,
  Boutique,
  ClothingRack,
  COLORS,
  DressForm,
  Plant,
  Stage,
  StringLights,
} from './boutiqueModels.jsx';

/* Image-based studio lighting so brass and fabrics read richly --------- */
function StudioEnvironment() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new RoomEnvironment();
    const rt = pmrem.fromScene(envScene, 0.04);
    scene.environment = rt.texture;
    if ('environmentIntensity' in scene) scene.environmentIntensity = 0.32;

    return () => {
      if (scene.environment === rt.texture) scene.environment = null;
      rt.dispose();
      pmrem.dispose();
      envScene.traverse((o) => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material?.dispose?.();
        }
      });
    };
  }, [gl, scene]);

  return null;
}

/* Lights + sun disc shift from warm late afternoon to bright day as the
   visitor scrolls past the hero (a quiet nod to the night→day story). */
function Atmosphere({ progressRef, shadows }) {
  const keyRef = useRef(null);
  const fillRef = useRef(null);
  const sunRef = useRef(null);
  const warmKey = useMemo(() => new THREE.Color('#ffd7a6'), []);
  const dayKey = useMemo(() => new THREE.Color('#fff4e2'), []);
  const lowSun = useMemo(() => new THREE.Color('#eec096'), []);
  const highSun = useMemo(() => new THREE.Color('#f8e7d1'), []);
  const tmp = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    const p = Math.max(0, Math.min(1, progressRef.current || 0));
    if (keyRef.current) {
      keyRef.current.intensity = 1.85 + p * 0.85;
      keyRef.current.color.copy(tmp.copy(warmKey).lerp(dayKey, p));
    }
    if (fillRef.current) fillRef.current.intensity = 0.42 + p * 0.2;
    if (sunRef.current) {
      sunRef.current.material.color.copy(tmp.copy(lowSun).lerp(highSun, p));
      sunRef.current.position.y = 2.9 + p * 0.85;
    }
  });

  return (
    <>
      <ambientLight intensity={0.42} color="#fff3e2" />
      <hemisphereLight args={['#fff8ec', '#b7a28c', 0.55]} />
      <directionalLight
        ref={keyRef}
        position={[6.5, 9.8, 7.6]}
        intensity={2.0}
        color="#ffd7a6"
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-8.5}
        shadow-camera-right={8.5}
        shadow-camera-top={9.5}
        shadow-camera-bottom={-4}
        shadow-camera-near={1}
        shadow-camera-far={32}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />
      <directionalLight ref={fillRef} position={[-7, 5.5, 5.5]} intensity={0.45} color="#e4edff" />

      {/* warm light spilling out of the windows and doorway */}
      <pointLight position={[-2.28, 2.55, 3.1]} intensity={5} distance={5.5} decay={2} color="#ffca85" />
      <pointLight position={[2.28, 2.55, 3.1]} intensity={5} distance={5.5} decay={2} color="#ffca85" />
      <pointLight position={[0, 2.2, 3.1]} intensity={4} distance={5} decay={2} color="#ffbf78" />

      {/* soft sun disc behind the diorama */}
      <mesh ref={sunRef} position={[0.95, 3.0, -5.8]}>
        <circleGeometry args={[3.55, 48]} />
        <meshBasicMaterial color="#eec096" transparent opacity={0.5} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}

/* Camera: responsive framing, pointer parallax and scroll-driven dolly --- */
function Rig({ progressRef, pointerRef, reducedMotion }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const azRef = useRef(-0.3);
  const distRef = useRef(19.4);
  const elevRef = useRef(0.16);
  const target = useMemo(() => new THREE.Vector3(0, 2.15, 0.45), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    camera.fov = 30;
    camera.near = 0.1;
    camera.far = 90;
    camera.updateProjectionMatrix();
  }, [camera]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const p = Math.max(0, Math.min(1, progressRef.current || 0));
    const ptr = pointerRef.current || { x: 0, y: 0 };
    const px = reducedMotion ? 0 : ptr.x;
    const py = reducedMotion ? 0 : ptr.y;
    const aspect = size.width / Math.max(size.height, 1);
    const fit = Math.min(2.05, Math.max(1, 1.3 / aspect));

    const azTarget = -0.3 + p * 0.24 + px * 0.055;
    const distTarget = (18.6 - p * 2.6) * fit;
    const elevTarget = 0.16 - p * 0.045 - py * 0.024;

    const k = 1 - Math.exp(-dt * 3);
    azRef.current += (azTarget - azRef.current) * k;
    distRef.current += (distTarget - distRef.current) * k;
    elevRef.current += (elevTarget - elevRef.current) * k;

    const ce = Math.cos(elevRef.current);
    camera.position.set(
      target.x + Math.sin(azRef.current) * ce * distRef.current,
      target.y + Math.sin(elevRef.current) * distRef.current,
      target.z + Math.cos(azRef.current) * ce * distRef.current,
    );
    look.set(target.x, target.y + p * 0.06, target.z - 0.1);
    camera.lookAt(look);
  });

  return null;
}

/* Drag-to-spin turntable with a gentle idle sway ------------------------- */
function Turntable({ dragRef, reducedMotion, children }) {
  const groupRef = useRef(null);
  const ampRef = useRef(reducedMotion ? 0 : 0.075);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const drag = dragRef.current;
    drag.current += (drag.target - drag.current) * (1 - Math.exp(-dt * 9));
    const targetAmp = reducedMotion || drag.dragging ? 0 : 0.075;
    ampRef.current += (targetAmp - ampRef.current) * (1 - Math.exp(-dt * 2.5));
    if (groupRef.current) {
      groupRef.current.rotation.y =
        drag.current + Math.sin(state.clock.elapsedTime * 0.32) * ampRef.current;
    }
  });

  return <group ref={groupRef}>{children}</group>;
}

export default function BoutiqueScene({
  dragRef,
  progressRef,
  pointerRef,
  reducedMotion = false,
  shadows = true,
  isMobile = false,
  active = true,
  onReady,
}) {
  const textures = useBoutiqueTextures();

  return (
    <Canvas
      shadows={shadows ? 'soft' : false}
      dpr={[1, isMobile ? 1.5 : 2]}
      camera={{ fov: 30, position: [0, 5.6, 20], near: 0.1, far: 90 }}
      gl={{ antialias: !isMobile, alpha: true, powerPreference: 'high-performance' }}
      frameloop={active ? 'always' : 'never'}
      style={{ touchAction: 'pan-y' }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = 1.04;
        onReady?.();
      }}
    >
      <StudioEnvironment />
      <Atmosphere progressRef={progressRef} shadows={shadows} />
      <Rig progressRef={progressRef} pointerRef={pointerRef} reducedMotion={reducedMotion} />

      <Turntable dragRef={dragRef} reducedMotion={reducedMotion}>
        <Stage shadowTex={textures.shadow} />
        <Boutique textures={textures} />

        {/* forecourt styling */}
        <Plant position={[-1.36, 0, 2.34]} scale={0.9} />
        <Plant position={[1.36, 0, 2.34]} scale={0.9} />
        <ClothingRack position={[-3.15, 0, 3.1]} rotation={0.28} />
        <AframeSign position={[-0.78, 0, 3.5]} rotation={0.2} texture={textures.aframe} />
        <DressForm
          position={[2.2, 0, 3.0]}
          rotation={-0.3}
          dressColor={COLORS.clay}
          beltColor="#f0dcbf"
        />
        <DressForm
          position={[3.36, 0, 2.42]}
          rotation={-0.58}
          dressColor={COLORS.cream}
          beltColor={COLORS.forest}
          scale={0.94}
        />
        <DressForm
          position={[-4.32, 0, 2.28]}
          rotation={0.52}
          dressColor={COLORS.forest}
          beltColor={COLORS.clay}
          scale={0.92}
        />
        <StringLights />
      </Turntable>
    </Canvas>
  );
}
