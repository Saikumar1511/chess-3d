import type { useAnimalAudio, Animal } from "./AnimalAudio";
import type { Theme } from "./boardThemes";
import { useLayoutEffect, useRef, useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import AnimalPiece, { IdleFrames } from "./AnimalPiece";
import AnimatedPiece, { type Motion } from "./AnimatedPiece";
import type { OrbitControls as Orbit } from "three-stdlib";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import BoardEnvironment from "./BoardEnvironment";
import { OrbitControls } from "@react-three/drei";
import { type Mesh, type MeshBasicMaterial, Shape, Vector2, Vector3 } from "three";
import type { ChessBoardState, ChessPiece } from "../features/chess/chessTypes";

interface Props {
  board: ChessBoardState;
  recentSquares: string[];
  selected: string | null;
  targets: string[];
  captures: string[];
  onSquare: (row: number, col: number) => void;
  blackSide: boolean;
  theme: Theme;
  mate: boolean;
  reviewing: boolean;
  player: ReturnType<typeof useAnimalAudio>["player"];
}

const heights = { pawn: .48, knight: .28, rook: .63, bishop: .69, queen: .79, king: .87 };
const gold = "#e9ae51";
const head = new Shape();
head.moveTo(-.25, 0);
for (const [x, y] of [[-.18,.42],[-.09,.61],[.06,.73],[.06,.57],[.32,.36],
  [.28,.23],[.1,.28],[.21,0],[-.25,0]]) head.lineTo(x,y);

// Temporary silhouettes. Each root sits at the center of its square at floor level.
function Figure({ piece, motion, attacking }: { piece: ChessPiece; motion?: Motion; attacking?: boolean }) {
  const original = <ClassicFigure piece={piece} />;
  return <AnimalPiece attacking={attacking} kind={piece.type} identity={piece.id} color={piece.color} motion={motion} fallback={original} />;
}

function ClassicFigure({ piece }: { piece: ChessPiece }) {
  const { type, color } = piece;
  const h = heights[type];
  const finish = color === "white" ? "#fff0d1" : "#26374d";
  const profile = useMemo(() => [
    [0,0],[.32,0],[.35,.04],[.35,.1],[.29,.14],[.29,.18],
    [.23,.2],[.16,h*.7+.08],[.14,h-.04],[.23,h],[.23,h+.05],[0,h+.05],
  ].map(([r,y]) => new Vector2(r,y)), [h]);
  return (
    <group rotation-y={type === "knight" ? (color === "white" ? .38 : Math.PI + .38) : 0}>
      <mesh castShadow>
        <latheGeometry args={[profile, 32]} />
        <meshStandardMaterial color={finish} roughness={.34} />
      </mesh>
      <mesh position-y={.15}>
        <cylinderGeometry args={[.297,.297,.032,32]} />
        <meshStandardMaterial color={gold} metalness={.35} />
      </mesh>
      <group position-y={h+.04}>
        {type === "knight" ? (
          <mesh castShadow position={[0,0,-.09]}>
            <extrudeGeometry args={[head,{depth:.18,bevelSize:.022,bevelThickness:.025,bevelSegments:3}]} />
            <meshStandardMaterial color={finish} />
          </mesh>
        ) : type === "rook" || type === "queen" ? (
          <>
            <mesh castShadow position-y={.08}>
              <cylinderGeometry args={[.28,.21,.18,32]} />
              <meshStandardMaterial color={finish} />
            </mesh>
            {Array.from({length:6},(_,i) => (
              <group key={i} rotation-y={i*Math.PI/3}>
                <mesh castShadow position={[0,.21,.21]}>
                  {type === "rook" ? <boxGeometry args={[.15,.12,.12]} /> : <sphereGeometry args={[.069,12,10]} />}
                  <meshStandardMaterial color={type === "rook" ? finish : gold} />
                </mesh>
              </group>
            ))}
          </>
        ) : (
          <mesh castShadow position-y={.16} scale-y={type === "bishop" ? 1.45 : 1}>
            <sphereGeometry args={[.205,24,18]} />
            <meshStandardMaterial color={finish} />
          </mesh>
        )}
        {type === "bishop" && <mesh position-y={.46}>
          <sphereGeometry args={[.055,12,10]} /><meshStandardMaterial color={gold} />
        </mesh>}
        {type === "king" && [0,1].map(i => (
          <mesh key={i} position-y={.45} rotation-z={i*Math.PI/2}>
            <boxGeometry args={[.085,i ? .29 : .36,.085]} />
            <meshStandardMaterial color={gold} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

const symbols = { king: "k", queen: "q", rook: "r", bishop: "b", knight: "n", pawn: "p" };

function placement(board: ChessBoardState) {
  return board.map(rank => rank.map(piece => {
    if (!piece) return ".";
    const symbol = symbols[piece.type];
    return piece.color === "white" ? symbol.toUpperCase() : symbol;
  }).join("").replace(/\.+/g, run => String(run.length))).join("/");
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
function detectMove(before: ChessBoardState, after: ChessBoardState): Transition | null {
  const old = before.flat();
  const next = after.flat();
  const removed = old.flatMap((p,i) => p && !next[i] ? [i] : []);
  const added = next.flatMap((p,i) => p && old[i]?.color !== p.color ? [i] : []);
  if (!removed.length || removed.length > 2 || !added.length || added.length > 2) return null;
  for (const a of removed) {
    const moving = old[a]!;
    if (added.length === 2 && moving.type !== "king") continue;
    const b = added.find(i => next[i]?.color === moving.color &&
      (moving.type === "pawn" || next[i]?.type === moving.type));
    if (b === undefined) continue;
    const from = squareAt(a), to = squareAt(b);
    const white = moving.color === "white";
    const castle = moving.type === "king" && Math.abs(a-b) === 2;
    const ep = moving.type === "pawn" && !old[b] && removed.length === 2;
    const rights = castle ? (white ? (b>a ? "K":"Q") : (b>a ? "k":"q")) : "-";
    if (ep && to[1] !== (white ? "6" : "3")) continue;
    const chess = new Chess(`${placement(before)} ${white ? "w":"b"} ${rights} ${ep ? to : "-"} 0 1`);
    const match = chess.moves({square: from, verbose: true}).find(move =>
      move.to === to && move.after.split(" ")[0] === placement(after));
    if (!match) continue;
    const dx = a%8 - b%8, dz = Math.floor(a/8) - Math.floor(b/8);
    const jump = moving.type === "knight";
    const camel = moving.type === "bishop";
    const tiger = moving.type === "queen";
    const lion = moving.type === "king";
    const elephant = moving.type === "rook";
    const distance = Math.hypot(dx,dz);
    const duration = castle ? 900 : jump ? 850
      : tiger ? 450 + 64 * distance + (match.captured ? 225 : 0)
      : lion ? (match.captured ? 930 : 740)
      : camel ? 475 + Math.abs(dx) * 120 + (match.captured ? 210 : 0)
      : elephant ? 615 + distance * 105 + (match.captured ? 120 : 0)
      : moving.type === "pawn" ? (dx ? 780 : Math.abs(dz) === 2 ? 630 : 565)
      : Math.round(355 + 50*distance);
    const lift = castle ? 1.22 : jump ? 1.31
      : tiger && match.captured ? .48 : lion && match.captured ? .16
      : moving.type === "pawn" && dx ? .18 : .01;
    const motions: Record<string,Motion> = {
      [to]: { dx, dz, lift, duration, attack: !!match.captured },
    };
    if (castle) {
      const rookTo = (b>a ? "f":"d") + from[1];
      motions[rookTo] = {dx: b>a ? 2 : -3, dz: 0, lift: .01, duration};
    }
    const captured = match.isEnPassant() ? b + (white ? 8 : -8) : b;
    const victim = old[captured] ? {square: squareAt(captured), piece: old[captured]!, motion: {dx:0,dz:0,lift:0,defeated:true,pushX:-dx/distance,pushZ:-dz/distance,duration}} : undefined;
    return { from, to, moving, motions, victim };
  }
  return null;
}

function checkedKing(fen: string) {
  const chess = new Chess(fen + " w - - 0 1");
  for (const color of ["w","b"] as const) {
    const king = chess.findPiece({type:"k",color})[0];
    if (king && chess.isAttacked(king, color === "w" ? "b" : "w")) return king;
  }
  return null;
}

// AnimatedPiece supplies frames until the move finishes. Sync the pulse
// to the attack pose, then unmount it with the defeated piece.
function CaptureImpact({ duration }: { duration: number }) {
  const ring = useRef<Mesh>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const start = useRef<number | null>(null);
  useFrame(() => {
    const now = performance.now();
    start.current ??= now;
    if (!ring.current || !material.current) return;
    const t = Math.min(1, Math.max(0, ((now - start.current) / duration - .52) / .44));
    ring.current.scale.setScalar(.16 + .33 * (1 - (1-t)**2));
    material.current.opacity = Math.sin(Math.PI * t);
  });
  return (
    <mesh ref={ring} rotation-x={-Math.PI/2} position-y={.025}>
      <ringGeometry args={[.89,1,48]} />
      <meshBasicMaterial ref={material} color="#ffcf63" transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

// Start audio on the same render frame as AnimatedPiece. The move object
// remains stable across selection changes, camera resets and server polls.
function MoveSound({ move, player }: {
  move: Transition | null;
  player: ReturnType<typeof useAnimalAudio>["player"];
}) {

  useFrame(() => {
    if (!player.changeMove(move)) return;
    if (!move) return;
    const animals: Record<ChessPiece["type"], Animal> = {
      pawn: "wolf", rook: "elephant", bishop: "camel", queen: "tiger", king: "lion", knight: "horse",
    };
    const animal = animals[move.moving.type];
    const victim = move.victim ? animals[move.victim.piece.type] : undefined;
    const motion = move.motions[move.to];
    void player.play(motion.duration, Boolean(move.victim), Math.abs(motion.dz) === 2, animal, Math.hypot(motion.dx, motion.dz), victim);
  });
  return null;
}

// Frame the checked king, then return to the player's exact orbit and zoom.
function enableOrbit(orbit: Orbit, enabled: boolean) {
  orbit.enabled = enabled;
}

function MateFocus({ square }: { square: Square }) {
  const camera = useThree(state => state.camera);
  const controls = useThree(state => state.controls) as Orbit | null;
  const invalidate = useThree(state => state.invalidate);
  const shot = useRef<{ position: Vector3; target: Vector3; started: number; enabled: boolean } | null>(null);
  const focus = useMemo(() => new Vector3("abcdefgh".indexOf(square[0]) - 3.5, .35, 4.5 - Number(square[1])), [square]);
  const halo = useRef<Mesh>(null);
  useLayoutEffect(() => {
    if (!controls) return;
    const saved = { position: camera.position.clone(), target: controls.target.clone(),
      started: performance.now(), enabled: controls.enabled };
    shot.current = saved;
    enableOrbit(controls, false);
    invalidate();
    return () => {
      if (shot.current) {
        camera.position.copy(saved.position);
        controls.target.copy(saved.target);
        enableOrbit(controls, saved.enabled);
        controls.update();
        shot.current = null;
      }
    };
  }, [camera, controls, invalidate]);
  useFrame(() => {
    const saved = shot.current;
    if (!saved || !controls) return;
    const t = Math.min(1, (performance.now() - saved.started) / 2600);
    const blend = Math.sin(Math.PI * t) ** 2;
    controls.target.lerpVectors(saved.target, focus, .94 * blend);
    camera.position.copy(saved.position).sub(saved.target)
      .applyAxisAngle(camera.up, .24 * blend)
      .multiplyScalar(1 - .43 * blend).add(controls.target);
    controls.update();
    if (halo.current) halo.current.scale.setScalar(blend * (.64 + .08 * Math.sin(16 * t)));
    if (t < 1) invalidate();
    else {
      enableOrbit(controls, saved.enabled);
      shot.current = null;
    }
  });
  return <mesh ref={halo} scale={0} rotation-x={-Math.PI / 2} position={[focus.x, .035, focus.z]}>
    <ringGeometry args={[.9, 1, 64]} />
    <meshBasicMaterial color="#ffdc87" transparent opacity={.9} depthWrite={false} />
  </mesh>;
}

export default function Board3D({board, recentSquares, selected, targets, captures, onSquare, blackSide, theme, mate, reviewing, player}: Props) {
  const [reset, setReset] = useState(0);
  const [mobile] = useState(() => matchMedia("(pointer: coarse), (max-width: 700px)").matches);
  const [rotate, setRotate] = useState(!mobile);

  const fen = placement(board);
  const check = useMemo(() => checkedKing(fen), [fen]);
  const [scene, setScene] = useState<{
    fen: string; board: ChessBoardState; previous: string | null;
    move: Transition | null; playing: boolean; reviewing: boolean;
  }>({fen,board,previous:null,move:null,playing:false,reviewing});

  // Reconcile before painting, so a piece never flashes at its destination.
  if (scene.fen !== fen) {
    const move = reviewing || scene.reviewing || scene.previous === fen ? null : detectMove(scene.board, board);
    setScene({fen,board,reviewing,previous:move ? scene.fen : null,move,
      playing: Boolean(move) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches});
  }
  const {move, playing} = scene;
  const finish = () => setScene(current => current === scene ? {...current,playing:false} : current);
  return (
    <>
      <div className={rotate ? "board-3d" : "board-3d touch-locked"} style={{width:"min(92vw, 640px)",aspectRatio:"1",touchAction:rotate ? "none" : "pan-y", borderRadius:16, overflow:"hidden", background:"#101513"}}>
        <Canvas key={reset} shadows="percentage" frameloop="demand" dpr={mobile ? [1,1.2] : [1,1.6]}
          camera={{position:[0,13.8,blackSide ? -9 : 9],fov:38,near:.1,far:60}}
          gl={{antialias:!mobile,alpha:false}}>
          <BoardEnvironment theme={theme} black={blackSide} mobile={mobile} />
          <IdleFrames mobile={mobile} />
          {mate && check && move && !playing && !reviewing && !matchMedia("(prefers-reduced-motion: reduce)").matches &&
            <MateFocus square={check} />}
          <MoveSound move={move} player={player} />
          {board.map((rank,r) => rank.map((piece,c) => {
            const square = "abcdefgh"[c]+(8-r);
            const capture = captures.includes(square);
            const active = selected === square;
            const motion = playing ? move?.motions[square] : undefined;
            const victim = playing && move?.victim?.square === square ? move.victim : null;
            const recent = recentSquares.includes(square);
            const danger = !playing && square === check;
            return (
              <group key={square} position={[c-3.5,0,r-3.5]}
                onClick={event => {
                  event.stopPropagation();
                  if (!playing && event.delta < 5) onSquare(r,c);
                }}>
                {/* The wood remains visible through a thin clickable highlight layer. */}
                <mesh rotation-x={-Math.PI/2}>
                  <planeGeometry args={[1,1]} />
                  <meshBasicMaterial transparent depthWrite={false}
                    opacity={danger || active || capture ? .83 : recent ? .47 : 0}
                    color={danger ? "#e13728" : active ? "#ffad23" : capture ? "#db5844" : "#e3e349"} />
                </mesh>
                {targets.includes(square) && (
                  <mesh rotation-x={-Math.PI/2} position-y={.009}>
                    <ringGeometry args={capture ? [.39,.46,40] : [0,.135,32]} />
                    <meshBasicMaterial color={capture ? "#ffebba" : (r+c)%2 ? "#fff5ce" : "#143b37"} />
                  </mesh>
                )}
                {victim && move && (
                  <CaptureImpact duration={victim.motion.duration} />
                )}
                {victim && move && (
                  <AnimatedPiece motion={victim.motion}>
                    <Figure piece={victim.piece} motion={victim.motion} />
                  </AnimatedPiece>
                )}
                {piece && motion && move ? (
                  <AnimatedPiece motion={motion} onFinish={square === move.to ? finish : undefined}>
                    <Figure attacking={Boolean(move.victim)} motion={motion} piece={square === move.to ? move.moving : piece} />
                  </AnimatedPiece>
                ) : piece && <Figure piece={piece} />}
              </group>
            );
          }))}
          <OrbitControls enabled={rotate} makeDefault enablePan={false} enableDamping={false}
            minDistance={9} maxDistance={22} minPolarAngle={.08} maxPolarAngle={1.22} />
        </Canvas>
      </div>
      <div className="board-controls" style={{alignItems:"center",justifyContent:"center"}}>
        <button type="button" disabled={playing} onClick={() => setReset(n => n+1)}>Reset view</button>
        {mobile && <button aria-pressed={rotate} onClick={() => setRotate(!rotate)}>{rotate ? "Lock view" : "Adjust view"}</button>}
        {rotate && <small>Drag to rotate · Scroll or pinch to zoom</small>}
      </div>
    </>
  );
}
