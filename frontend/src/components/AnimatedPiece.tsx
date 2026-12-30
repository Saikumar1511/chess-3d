import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Group } from "three";

export interface Motion {
  // Offsets are relative to the destination square in board units.
  dx: number;
  dz: number;
  lift: number;
  duration: number;
  defeated?: boolean;
  attack?: boolean;
  pushX?: number;
  pushZ?: number;
}

interface Props {
  motion: Motion;
  children: ReactNode;
  onFinish?: () => void;
}

function smooth(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

// Keep model-specific geometry, rigging and materials outside this wrapper.
export default function AnimatedPiece({ motion, children, onFinish }: Props) {
  const group = useRef<Group>(null);
  const start = useRef<number | null>(null);
  const invalidate = useThree(state => state.invalidate);

  useLayoutEffect(() => {
    start.current = null;
    const node = group.current!;
    node.position.set(motion.dx, 0, motion.dz);
    node.rotation.set(0, 0, 0);
    node.scale.setScalar(1);
    invalidate();
  }, [motion, invalidate]);

  useFrame(() => {
    const node = group.current;
    if (!node || start.current === Infinity) return;
    const now = performance.now();
    start.current ??= now;
    const t = Math.min(1, (now - start.current) / motion.duration);
    if (motion.defeated) {
      const fall = smooth((t - .49) / .48);
      const recoil = Math.sin(fall * Math.PI * .8);
      const x = motion.pushX ?? 0, z = motion.pushZ ?? 0;
      node.position.set(.32 * recoil * x, .18 * recoil, .32 * recoil * z);
      node.rotation.set(z * fall * .95, 0, -x * fall * .95);
      node.scale.setScalar(1 - smooth((t - .68) / .29));
    } else {
      const distance = Math.hypot(motion.dx, motion.dz);
      const stop = Math.min(.52 / distance, .48);
      const remaining = motion.attack
        ? (t < .54 ? 1 - (1 - stop) * smooth(t / .54) : stop * (1 - smooth((t - .54) / .4)))
        : 1 - smooth(t / .93);
      const flight = Math.min(1, Math.max(0, (t - .07) / .79));
      const lift = motion.lift * 4 * flight * (1 - flight);
      const lean = .09 * Math.sin(2 * Math.PI * t) + (motion.attack ? .12 * Math.exp(-((t - .54) ** 2) * 110) : 0);
      node.rotation.set(-motion.dz / distance * lean, 0, motion.dx / distance * lean);
      node.position.set(motion.dx * remaining, lift, motion.dz * remaining);
    }
    if (t < 1) invalidate();
    else {
      start.current = Infinity;
      onFinish?.();
    }
  });

  return <group ref={group}>{children}</group>;
}
