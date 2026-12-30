import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { AnimationMixer, LoopOnce, LoopRepeat, SkinnedMesh } from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { PieceColor } from "../features/chess/chessTypes";
import type { Motion } from "./AnimatedPiece";

// Quaternius, Ultimate Animated Animal Pack (CC0).
// https://quaternius.com/packs/ultimateanimatedanimals.html
const horses = {
  white: "Horse_White.glb",
  black: "Horse.glb",
};

// WhiteWolf retains the original Wolf skeleton and clips with a light coat.
const wolves = { white: "WhiteWolf.glb", black: "Wolf.glb" };

const elephants = { white: "WhiteElephant.glb", black: "Elephant.glb" };
const camels = { white: "WhiteCamel.glb", black: "Camel.glb" };
const models = {
  pawn: wolves, knight: horses, rook: elephants, bishop: camels,
  queen: {white: "WhiteTiger.glb", black: "Tiger.glb"},
  king: {white: "WhiteLion.glb", black: "Lion.glb"},
};

const library = new Map<string, Promise<GLTF>>();
function loadModel(file: string) {
  let request = library.get(file);
  if (!request) {
    request = import("three/addons/loaders/GLTFLoader.js").then(({ GLTFLoader }) =>
      new GLTFLoader().loadAsync(import.meta.env.BASE_URL + "models/" + file)
    );
    library.set(file, request);
    request.catch(() => library.delete(file));
  }
  return request;
}

interface Props {
  kind: keyof typeof models;
  attacking?: boolean;
  identity: string;
  color: PieceColor;
  motion?: Motion;
  fallback: ReactNode;
}

// Keep the board available even if a model is missing or still loading.
export default function AnimalPiece({ fallback, ...props }: Props) {
  const file = models[props.kind][props.color];
  const [loaded, setLoaded] = useState<{file:string; model:GLTF} | null>(null);
  useEffect(() => {
    let active = true;
    loadModel(file).then(model => {
      if (active) setLoaded({file,model});
    }).catch(error => {
      if (active) console.warn("Using the original piece for " + file, error);
    });
    return () => { active = false; };
  }, [file]);
  if (!loaded || loaded.file !== file) return <>{fallback}</>;
  return <AnimalRig {...props} model={loaded.model} />;
}

function AnimalRig({ model, color, motion, kind, identity, attacking }: Omit<Props,"fallback"> & {model:GLTF}) {
  const invalidate = useThree(state => state.invalidate);
  const white = color === "white";
  const royal = kind === "king" || kind === "queen";
  const camel = kind === "bishop";
  const rook = kind === "rook";
  const pawn = kind === "pawn";
  const offset = Array.from(identity).reduce((sum,ch) => (sum * 31 + ch.charCodeAt(0)) % 997, 0);
  const phase = ((offset * 137) % 997) / 997;
  const inward = identity.endsWith("-0") ? 1 : -1;
  const fileIndex = Number(identity.split("-").at(-1));
  const resting = royal ? (kind === "king" ? 1 : -1) * (white ? 1.93 : 1.13)
    : camel ? (fileIndex < 4 ? 1 : -1) * (white ? 2.04 : 1.1)
    : rook ? inward * (white ? 1.91 : 1.16) : pawn ? (white ? 2.04 : -1.1) : (white ? Math.PI - 1.34 : -1.34);
  const yaw = motion && !motion.defeated ? Math.atan2(-motion.dx, -motion.dz) : resting;
  // Each instance needs independent transforms. Geometry and materials are shared.
  const start = useRef(-1);
  const rig = useMemo(() => {
    const root = clone(model.scene);
    root.traverse(node => {
      if (node.type === "SkinnedMesh" || node.type === "Mesh") {
        node.castShadow = true;
        node.frustumCulled = false;
      }
    });
    const mixer = new AnimationMixer(root);
    const name = !motion ? "Idle" : motion.defeated ? "Death"
      : royal ? (attacking ? "Attack" : kind === "queen" && Math.hypot(motion.dx,motion.dz) > 1.5 ? "Run" : "Walk")
      : (rook || camel) ? (attacking ? "Attack" : "Walk")
      : !pawn ? "Gallop_Jump" : motion.dx !== 0 ? "Attack"
      : Math.abs(motion.dz) === 2 ? "Gallop" : "Walk";
    const clip = model.animations.find(item => item.name.split("|").pop() === name);
    if (clip) {
      const action = mixer.clipAction(clip);
      if (motion) {
        const cycles = name === "Run" ? Math.ceil(Math.hypot(motion.dx,motion.dz) / 3)
          : (rook || camel) && name === "Walk"
          ? Math.ceil(Math.hypot(motion.dx,motion.dz) / 2) : 1;
        action.setLoop(cycles === 1 ? LoopOnce : LoopRepeat, cycles);
        action.clampWhenFinished = true;
        action.setDuration(motion.duration / (1000 * cycles));
      }
      action.play();
      mixer.update(0);
    }
    return { root, mixer };
  }, [model,motion,pawn,rook,camel,attacking,royal,kind]);

  useEffect(() => {
    start.current = -1;
    invalidate();
    return () => {
      rig.root.traverse(node => {
        if (node instanceof SkinnedMesh) node.skeleton.dispose();
      });
    };
  }, [rig,invalidate]);

  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);
  const lastIdle = useRef(0);
  useFrame(() => {
    if (!motion && reduced.matches) return;
    const now = performance.now();
    if (!motion && now - lastIdle.current < 48) return;
    lastIdle.current = now;
    if (start.current < 0) start.current = now;
    const elapsed = (now - start.current) / 1000;
    rig.mixer.setTime(motion ? (motion.defeated ? Math.max(0, elapsed - motion.duration * .00044) / .56 : elapsed) : elapsed * (.9 + phase * .2) + phase * 4);
  });

  return (
    <group rotation-y={yaw} scale={pawn ? .89 : 1}>
      <mesh castShadow position-y={.05}>
        <cylinderGeometry args={[.32,.36,.1,36]} />
        <meshStandardMaterial color={white ? "#fff0d1" : "#20334a"} roughness={.38} />
      </mesh>
      <mesh position-y={.087}>
        <cylinderGeometry args={[.332,.34,.018,36]} />
        <meshStandardMaterial color="#e9ae51" metalness={.42} roughness={.29} />
      </mesh>
      <primitive object={rig.root} dispose={null} scale={royal ? 1.02 : camel ? .96 : rook ? .94 : pawn ? .196 : motion ? .167 : .183}
        position={[0,.104,royal ? -.015 : camel ? -.055 : rook ? -.065 : pawn ? .015 : motion ? 0 : -.112]} />
    </group>
  );
}

// One timer for the whole board. The move wrapper drives its own full-rate frames.
export function IdleFrames({ mobile }: { mobile: boolean }) {
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      if (!document.hidden && !reduced.matches) invalidate();
    }, mobile ? 125 : 66);
    return () => window.clearInterval(timer);
  }, [invalidate, mobile]);
  return null;
}
