import { useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import AnimatedPiece, { type Motion } from "./AnimatedPiece.tsx";
import { Canvas } from "@react-three/fiber";
import BoardEnvironment from "./BoardEnvironment.tsx";
import { OrbitControls } from "@react-three/drei";
import { Shape, Vector2 } from "three";
import type { ChessBoardState, ChessPiece } from "../features/chess/chessTypes";

interface Props {
  board: ChessBoardState;
  selected: string | null;
  targets: string[];
  captures: string[];
  onSquare: (row: number, col: number) => void;
  blackSide: boolean;
}

const heights = {
  pawn: 0.48,
  knight: 0.28,
  rook: 0.63,
  bishop: 0.69,
  queen: 0.79,
  king: 0.87,
};
const gold = "#e9ae51";
const head = new Shape();
head.moveTo(-0.25, 0);
for (const [x, y] of [
  [-0.18, 0.42],
  [-0.09, 0.61],
  [0.06, 0.73],
  [0.06, 0.57],
  [0.32, 0.36],
  [0.28, 0.23],
  [0.1, 0.28],
  [0.21, 0],
  [-0.25, 0],
])
  head.lineTo(x, y);

// Temporary silhouettes. Each root sits at the center of its square at floor level.
function Figure({ piece }: { piece: ChessPiece }) {
  const { type, color } = piece;
  const h = heights[type];
  const finish = color === "white" ? "#fff0d1" : "#26374d";
  const profile = useMemo(
    () =>
      [
        [0, 0],
        [0.32, 0],
        [0.35, 0.04],
        [0.35, 0.1],
        [0.29, 0.14],
        [0.29, 0.18],
        [0.23, 0.2],
        [0.16, h * 0.7 + 0.08],
        [0.14, h - 0.04],
        [0.23, h],
        [0.23, h + 0.05],
        [0, h + 0.05],
      ].map(([r, y]) => new Vector2(r, y)),
    [h],
  );
  return (
    <group
      rotation-y={
        type === "knight" ? (color === "white" ? 0.38 : Math.PI + 0.38) : 0
      }
    >
      <mesh castShadow>
        <latheGeometry args={[profile, 32]} />
        <meshStandardMaterial color={finish} roughness={0.34} />
      </mesh>
      <mesh position-y={0.15}>
        <cylinderGeometry args={[0.297, 0.297, 0.032, 32]} />
        <meshStandardMaterial color={gold} metalness={0.35} />
      </mesh>
      <group position-y={h + 0.04}>
        {type === "knight" ? (
          <mesh castShadow position={[0, 0, -0.09]}>
            <extrudeGeometry
              args={[
                head,
                {
                  depth: 0.18,
                  bevelSize: 0.022,
                  bevelThickness: 0.025,
                  bevelSegments: 3,
                },
              ]}
            />
            <meshStandardMaterial color={finish} />
          </mesh>
        ) : type === "rook" || type === "queen" ? (
          <>
            <mesh castShadow position-y={0.08}>
              <cylinderGeometry args={[0.28, 0.21, 0.18, 32]} />
              <meshStandardMaterial color={finish} />
            </mesh>
            {Array.from({ length: 6 }, (_, i) => (
              <group key={i} rotation-y={(i * Math.PI) / 3}>
                <mesh castShadow position={[0, 0.21, 0.21]}>
                  {type === "rook" ? (
                    <boxGeometry args={[0.15, 0.12, 0.12]} />
                  ) : (
                    <sphereGeometry args={[0.069, 12, 10]} />
                  )}
                  <meshStandardMaterial
                    color={type === "rook" ? finish : gold}
                  />
                </mesh>
              </group>
            ))}
          </>
        ) : (
          <mesh
            castShadow
            position-y={0.16}
            scale-y={type === "bishop" ? 1.45 : 1}
          >
            <sphereGeometry args={[0.205, 24, 18]} />
            <meshStandardMaterial color={finish} />
          </mesh>
        )}
        {type === "bishop" && (
          <mesh position-y={0.46}>
            <sphereGeometry args={[0.055, 12, 10]} />
            <meshStandardMaterial color={gold} />
          </mesh>
        )}
        {type === "king" &&
          [0, 1].map((i) => (
            <mesh key={i} position-y={0.45} rotation-z={(i * Math.PI) / 2}>
              <boxGeometry args={[0.085, i ? 0.29 : 0.36, 0.085]} />
              <meshStandardMaterial color={gold} />
            </mesh>
          ))}
      </group>
    </group>
  );
}

const symbols = {
  king: "k",
  queen: "q",
  rook: "r",
  bishop: "b",
  knight: "n",
  pawn: "p",
};

function placement(board: ChessBoardState) {
  return board
    .map((rank) =>
      rank
        .map((piece) => {
          if (!piece) return ".";
          const symbol = symbols[piece.type];
          return piece.color === "white" ? symbol.toUpperCase() : symbol;
        })
        .join("")
        .replace(/\.+/g, (run) => String(run.length)),
    )
    .join("/");
}

function squareAt(i: number) {
  return ("abcdefgh"[i % 8] + (8 - Math.floor(i / 8))) as Square;
}

interface Transition {
  from: string;
  to: string;
  motions: Record<string, Motion>;
  victim?: { square: string; piece: ChessPiece; motion: Motion };
  moving: ChessPiece;
}

// ChessBoard supplies only piece placement. Infer candidate special moves
// solely for visuals, never to authorize a move or update game state.
function detectMove(
  before: ChessBoardState,
  after: ChessBoardState,
): Transition | null {
  const old = before.flat();
  const next = after.flat();
  const removed = old.flatMap((p, i) => (p && !next[i] ? [i] : []));
  const added = next.flatMap((p, i) =>
    p && old[i]?.color !== p.color ? [i] : [],
  );
  if (
    !removed.length ||
    removed.length > 2 ||
    !added.length ||
    added.length > 2
  )
    return null;
  for (const a of removed) {
    const moving = old[a]!;
    if (added.length === 2 && moving.type !== "king") continue;
    const b = added.find(
      (i) =>
        next[i]?.color === moving.color &&
        (moving.type === "pawn" || next[i]?.type === moving.type),
    );
    if (b === undefined) continue;
    const from = squareAt(a),
      to = squareAt(b);
    const white = moving.color === "white";
    const castle = moving.type === "king" && Math.abs(a - b) === 2;
    const ep = moving.type === "pawn" && !old[b] && removed.length === 2;
    const rights = castle
      ? white
        ? b > a
          ? "K"
          : "Q"
        : b > a
          ? "k"
          : "q"
      : "-";
    if (ep && to[1] !== (white ? "6" : "3")) continue;
    const chess = new Chess(
      `${placement(before)} ${white ? "w" : "b"} ${rights} ${ep ? to : "-"} 0 1`,
    );
    const match = chess
      .moves({ square: from, verbose: true })
      .find(
        (move) =>
          move.to === to && move.after.split(" ")[0] === placement(after),
      );
    if (!match) continue;
    const dx = (a % 8) - (b % 8),
      dz = Math.floor(a / 8) - Math.floor(b / 8);
    const jump = moving.type === "knight";
    const duration = castle
      ? 680
      : jump
        ? 620
        : Math.round(355 + 50 * Math.hypot(dx, dz));
    const motions: Record<string, Motion> = {
      [to]: {
        dx,
        dz,
        lift: jump ? 1.65 : match.captured ? 0.35 : 0.08,
        duration,
      },
    };
    if (castle) {
      const rookTo = (b > a ? "f" : "d") + from[1];
      motions[rookTo] = { dx: b > a ? 2 : -3, dz: 0, lift: 1.65, duration };
    }
    const captured = match.isEnPassant() ? b + (white ? 8 : -8) : b;
    const victim = old[captured]
      ? {
          square: squareAt(captured),
          piece: old[captured]!,
          motion: { dx: 0, dz: 0, lift: 0, defeated: true, duration },
        }
      : undefined;
    return { from, to, moving, motions, victim };
  }
  return null;
}

function checkedKing(fen: string) {
  const chess = new Chess(fen + " w - - 0 1");
  for (const color of ["w", "b"] as const) {
    const king = chess.findPiece({ type: "k", color })[0];
    if (king && chess.isAttacked(king, color === "w" ? "b" : "w")) return king;
  }
  return null;
}

export default function Board3D({
  board,
  selected,
  targets,
  captures,
  onSquare,
  blackSide,
}: Props) {
  const [reset, setReset] = useState(0);
  const fen = placement(board);
  const check = useMemo(() => checkedKing(fen), [fen]);
  const [scene, setScene] = useState<{
    fen: string;
    board: ChessBoardState;
    previous: string | null;
    move: Transition | null;
    playing: boolean;
  }>({ fen, board, previous: null, move: null, playing: false });

  // Reconcile before painting, so a piece never flashes at its destination.
  if (scene.fen !== fen) {
    const move = scene.previous === fen ? null : detectMove(scene.board, board);
    setScene({
      fen,
      board,
      previous: move ? scene.fen : null,
      move,
      playing:
        Boolean(move) &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
  }
  const { move, playing } = scene;
  const finish = () =>
    setScene((current) =>
      current === scene ? { ...current, playing: false } : current,
    );
  return (
    <>
      <div
        style={{
          width: "min(92vw, 640px)",
          aspectRatio: "1",
          touchAction: "none",
          borderRadius: 16,
          overflow: "hidden",
          background: "#101513",
        }}
      >
        <Canvas
          key={reset}
          shadows="percentage"
          frameloop="demand"
          dpr={[1, 1.6]}
          camera={{
            position: [0, 13.8, blackSide ? -9 : 9],
            fov: 38,
            near: 0.1,
            far: 60,
          }}
          gl={{ antialias: true, alpha: true }}
        >
          <BoardEnvironment />
          {board.map((rank, r) =>
            rank.map((piece, c) => {
              const square = "abcdefgh"[c] + (8 - r);
              const capture = captures.includes(square);
              const active = selected === square;
              const motion = playing ? move?.motions[square] : undefined;
              const victim =
                playing && move?.victim?.square === square ? move.victim : null;
              const recent = square === move?.from || square === move?.to;
              const danger = !playing && square === check;
              return (
                <group
                  key={square}
                  position={[c - 3.5, 0, r - 3.5]}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (!playing && event.delta < 5) onSquare(r, c);
                  }}
                >
                  {/* The wood remains visible through a thin clickable highlight layer. */}
                  <mesh rotation-x={-Math.PI / 2}>
                    <planeGeometry args={[1, 1]} />
                    <meshBasicMaterial
                      transparent
                      depthWrite={false}
                      opacity={
                        danger || active || capture ? 0.83 : recent ? 0.47 : 0
                      }
                      color={
                        danger
                          ? "#e13728"
                          : active
                            ? "#ffad23"
                            : capture
                              ? "#db5844"
                              : "#e3e349"
                      }
                    />
                  </mesh>
                  {targets.includes(square) && (
                    <mesh rotation-x={-Math.PI / 2} position-y={0.009}>
                      <ringGeometry
                        args={capture ? [0.39, 0.46, 40] : [0, 0.135, 32]}
                      />
                      <meshBasicMaterial
                        color={
                          capture
                            ? "#ffebba"
                            : (r + c) % 2
                              ? "#fff5ce"
                              : "#143b37"
                        }
                      />
                    </mesh>
                  )}
                  {victim && move && (
                    <AnimatedPiece motion={victim.motion}>
                      <Figure piece={victim.piece} />
                    </AnimatedPiece>
                  )}
                  {piece && motion && move ? (
                    <AnimatedPiece
                      motion={motion}
                      onFinish={square === move.to ? finish : undefined}
                    >
                      <Figure
                        piece={square === move.to ? move.moving : piece}
                      />
                    </AnimatedPiece>
                  ) : (
                    piece && <Figure piece={piece} />
                  )}
                </group>
              );
            }),
          )}
          <OrbitControls
            makeDefault
            enablePan={false}
            enableDamping={false}
            minDistance={9}
            maxDistance={22}
            minPolarAngle={0.08}
            maxPolarAngle={1.22}
          />
        </Canvas>
      </div>
      <div
        className="board-controls"
        style={{ alignItems: "center", justifyContent: "center" }}
      >
        <button
          type="button"
          disabled={playing}
          onClick={() => setReset((n) => n + 1)}
        >
          Reset view
        </button>
        <small>Drag to rotate · Scroll or pinch to zoom</small>
      </div>
    </>
  );
}
