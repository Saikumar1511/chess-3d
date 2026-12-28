import { useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import AnimatedPiece, { type Motion } from "./AnimatedPiece";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, RoundedBox } from "@react-three/drei";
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

const heights = { pawn: .48, knight: .28, rook: .63, bishop: .69, queen: .79, king: .87 };
const gold = "#e9ae51";
const head = new Shape();
head.moveTo(-.25, 0);
for (const [x, y] of [[-.18,.42],[-.09,.61],[.06,.73],[.06,.57],[.32,.36],
  [.28,.23],[.1,.28],[.21,0],[-.25,0]]) head.lineTo(x,y);

// Temporary silhouettes. Each root sits at the center of its square at floor level.
function Figure({ piece }: { piece: ChessPiece }) {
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
    const duration = castle ? 680 : jump ? 620 : Math.round(355 + 50*Math.hypot(dx,dz));
    const motions: Record<string,Motion> = {
      [to]: { dx, dz, lift: jump ? 1.65 : match.captured ? .35 : .08, duration },
    };
    if (castle) {
      const rookTo = (b>a ? "f":"d") + from[1];
      motions[rookTo] = {dx: b>a ? 2 : -3, dz: 0, lift: 1.65, duration};
    }
    const captured = match.isEnPassant() ? b + (white ? 8 : -8) : b;
    const victim = old[captured] ? {square: squareAt(captured), piece: old[captured]!, motion: {dx:0,dz:0,lift:0,defeated:true,duration}} : undefined;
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

export default function Board3D({board, selected, targets, captures, onSquare, blackSide}: Props) {
  const [reset, setReset] = useState(0);
  const fen = placement(board);
  const check = useMemo(() => checkedKing(fen), [fen]);
  const [scene, setScene] = useState<{
    fen: string; board: ChessBoardState; previous: string | null;
    move: Transition | null; playing: boolean;
  }>({fen,board,previous:null,move:null,playing:false});

  // Reconcile before painting, so a piece never flashes at its destination.
  if (scene.fen !== fen) {
    const move = scene.previous === fen ? null : detectMove(scene.board, board);
    setScene({fen,board,previous:move ? scene.fen : null,move,
      playing: Boolean(move) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches});
  }
  const {move, playing} = scene;
  const finish = () => setScene(current => current === scene ? {...current,playing:false} : current);
  return (
    <>
      <div style={{width:"min(92vw, 640px)",aspectRatio:"1",touchAction:"none"}}>
        <Canvas key={reset} shadows="percentage" frameloop="demand" dpr={[1,1.6]}
          camera={{position:[0,13.8,blackSide ? -9 : 9],fov:36,near:.1,far:60}}
          gl={{antialias:true,alpha:true}}>
          <hemisphereLight args={["#fff8ed","#b2adbd",1.5]} />
          <directionalLight position={[-4,10,4]} intensity={2.1} castShadow
            shadow-mapSize={[1024,1024]} shadow-bias={-.0004}
            shadow-camera-left={-6} shadow-camera-right={6}
            shadow-camera-bottom={-6} shadow-camera-top={6} />
          <directionalLight position={[3,4,-6]} intensity={1.3} color="#ffe5be" />
          <RoundedBox args={[8.58,.38,8.58]} position-y={-.23} radius={.09} smoothness={3} receiveShadow>
            <meshStandardMaterial color="#613729" />
          </RoundedBox>
          <mesh position-y={-.26}>
            <boxGeometry args={[8.6,.038,8.6]} />
            <meshStandardMaterial color={gold} />
          </mesh>
          {board.map((rank,r) => rank.map((piece,c) => {
            const square = "abcdefgh"[c]+(8-r);
            const capture = captures.includes(square);
            const active = selected === square;
            const motion = playing ? move?.motions[square] : undefined;
            const victim = playing && move?.victim?.square === square ? move.victim : null;
            const recent = square === move?.from || square === move?.to;
            const danger = !playing && square === check;
            return (
              <group key={square} position={[c-3.5,0,r-3.5]}
                onClick={event => {
                  event.stopPropagation();
                  if (!playing && event.delta < 5) onSquare(r,c);
                }}>
                <mesh receiveShadow position-y={-.04}>
                  <boxGeometry args={[.997,.08,.997]} />
                  <meshStandardMaterial color={danger ? "#e14435" : active ? "#f7bd51" : capture ? "#ce6950"
                    : recent ? ((r+c)%2 ? "#889748" : "#e8db75")
                    : (r+c)%2 ? "#517269" : "#ebd6ae"} roughness={.58} />
                </mesh>
                {targets.includes(square) && (
                  <mesh rotation-x={-Math.PI/2} position-y={.009}>
                    <ringGeometry args={capture ? [.39,.46,40] : [0,.135,32]} />
                    <meshBasicMaterial color={capture ? "#ffebba" : "#143b37"} />
                  </mesh>
                )}
                {victim && move && (
                  <AnimatedPiece motion={victim.motion}>
                    <Figure piece={victim.piece} />
                  </AnimatedPiece>
                )}
                {piece && motion && move ? (
                  <AnimatedPiece motion={motion} onFinish={square === move.to ? finish : undefined}>
                    <Figure piece={square === move.to ? move.moving : piece} />
                  </AnimatedPiece>
                ) : piece && <Figure piece={piece} />}
              </group>
            );
          }))}
          <OrbitControls makeDefault enablePan={false} enableDamping={false}
            minDistance={9} maxDistance={22} minPolarAngle={.08} maxPolarAngle={1.22} />
        </Canvas>
      </div>
      <div className="board-controls" style={{alignItems:"center",justifyContent:"center"}}>
        <button type="button" disabled={playing} onClick={() => setReset(n => n+1)}>Reset view</button>
        <small>Drag to rotate · Scroll or pinch to zoom</small>
      </div>
    </>
  );
}
