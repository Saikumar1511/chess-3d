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
      const fall = smooth((t - .36) / .38);
      node.rotation.z = -fall * 1.15;
      node.scale.setScalar(1 - fall);
      node.position.y = .1 * Math.sin(Math.PI * fall);
    } else {
      const remaining = 1 - smooth(t);
      node.position.set(motion.dx * remaining, motion.lift * 4 * t * (1 - t), motion.dz * remaining);
    }
    if (t < 1) invalidate();
    else {
      start.current = Infinity;
      onFinish?.();
    }
  });

  return <group ref={group}>{children}</group>;
}
