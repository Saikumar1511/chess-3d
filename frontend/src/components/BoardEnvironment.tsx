import { themes, type Theme } from "./boardThemes";
import { RoundedBox } from "@react-three/drei";
import { SRGBColorSpace } from "three";

type Brush = CanvasRenderingContext2D;

// Fixed seeds keep the grain unchanged across rerenders and camera resets.
function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function surface(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", {willReadFrequently:true});
  if (!ctx) throw new Error("Cannot create chessboard surface");
  return ctx;
}

function grain(ctx: Brush, width: number, height: number, base: string, random: () => number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  const phase = random() * 9;
  const pitch = 38 + random() * 58;
  const slope = (random() - .5) * .15;
  for (let y = -80; y < height + 80; y += .85) {
    const shade = Math.sin(y / 15 + phase) + Math.sin(y / 4.4) * .45 + random() * 2 - 1;
    ctx.strokeStyle = shade > 0 ? "#fff2c6" : "#160902";
    ctx.globalAlpha = .017 + Math.abs(shade) * .043;
    ctx.lineWidth = .45 + random() * 2;
    ctx.beginPath();
    for (let x = 0; x <= width + 8; x += 8) {
      const bend = Math.sin(x / pitch + phase + y * .012) * 6
        + Math.sin(x / 24 + phase + y * .018) * 1.5;
      ctx.lineTo(x, y + bend + slope * (x - width / 2) + random() * .65);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function makeBoard(theme: Theme, black: boolean) {
  // 160 pixels per square, with half a square of walnut on each edge.
  const ctx = surface(1440);
  const random = randomSource(734);
  grain(ctx, 1440, 1440, "#60351f", random);
  for (let side = 0; side < 2; side++) {
    ctx.save();
    ctx.translate(720,720);
    ctx.rotate(side ? -Math.PI/2 : Math.PI/2);
    ctx.translate(-720,-720);
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(1440,0);
    ctx.lineTo(1360,80);
    ctx.lineTo(80,80);
    ctx.closePath();
    ctx.clip();
    grain(ctx,1440,80,"#57301e",random);
    ctx.restore();
  }
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const dark = (row + col) % 2;
      ctx.save();
      ctx.translate(160 + 160*col, 160 + 160*row);
      if (dark) ctx.rotate(Math.PI/2);
      ctx.translate(-80,-80);
      grain(ctx,160,160,dark ? themes[theme].dark : themes[theme].light,random);
      ctx.strokeStyle = "rgba(36,18,7,.32)";
      ctx.lineWidth = 2;
      ctx.strokeRect(0,0,160,160);
      ctx.restore();
    }
  }
  // Brass stringing and recessed coordinates share the surface texture.
  for (const inset of [13, 66, 74]) {
    ctx.lineWidth = inset === 74 ? 5 : 2;
    ctx.strokeStyle = "#dfb46e";
    ctx.strokeRect(inset,inset,1440-inset*2,1440-inset*2);
  }
  ctx.font = "bold 39px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "#190f08";
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = "#ffe1a1";
  for (let i=0; i<8; i++) {
    const center = 160+i*160;
    for (const edge of [40,1400]) {
      for (const [label, x, y] of [["abcdefgh"[i], center, edge], [String(8-i), edge, center]] as const) {
        ctx.save();
        ctx.translate(x, y);
        if (black) ctx.rotate(Math.PI);
        ctx.fillText(label, 0, -1);
        ctx.restore();
      }
    }
  }
  for (const x of [40,1400]) for (const y of [40,1400]) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.PI/4);
    ctx.fillRect(-10,-10,20,20);
    ctx.restore();
  }
  return ctx.canvas;
}

function makeFelt() {
  const ctx = surface(1024);
  const random = randomSource(512);
  const light = ctx.createRadialGradient(438,436,170,512,512,490);
  light.addColorStop(0,"#42534c");
  light.addColorStop(.64,"#24332f");
  light.addColorStop(1,"#101513");
  ctx.fillStyle = light;
  ctx.fillRect(0,0,1024,1024);
  const pixels = ctx.getImageData(0,0,1024,1024);
  for (let i=0; i<pixels.data.length; i+=4) {
    const fiber = (random() - .5) * 19;
    for (let c=0; c<3; c++) pixels.data[i+c] += fiber;
  }
  ctx.putImageData(pixels,0,0);
  ctx.shadowColor = "rgba(0,0,0,.92)";
  ctx.shadowBlur = 36;
  ctx.fillStyle = "#0b0a08";
  ctx.fillRect(224,224,576,576);
  // Blend the tabletop into the scene when the camera sees beyond its edges.
  ctx.shadowBlur = 0;
  ctx.globalCompositeOperation = "destination-in";
  for (const [x,y] of [[1024,0],[0,1024]]) {
    const fade = ctx.createLinearGradient(0,0,x,y);
    fade.addColorStop(0,"transparent");
    fade.addColorStop(.16,"black");
    fade.addColorStop(.84,"black");
    fade.addColorStop(1,"transparent");
    ctx.fillStyle = fade;
    ctx.fillRect(0,0,1024,1024);
  }
  return ctx.canvas;
}

// Share CPU canvases. React Three Fiber owns and disposes the GPU textures.
let felt: HTMLCanvasElement | undefined;
let cached: { theme: Theme; black: boolean; board: HTMLCanvasElement } | undefined;

function surfaces(theme: Theme, black: boolean) {
  felt ??= makeFelt();
  if (!cached || cached.theme !== theme || cached.black !== black) {
    cached = { theme, black, board: makeBoard(theme, black) };
  }
  return { board: cached.board, felt };
}

export default function BoardEnvironment({ theme, black, mobile }: { theme: Theme; black: boolean; mobile: boolean }) {
  const { board, felt } = surfaces(theme, black);
  return (
    <>
      <color attach="background" args={["#101513"]} />
      <hemisphereLight args={["#fffbef","#a5abbc",1.24]} />
      <directionalLight position={[-5,10,3]} intensity={2.05} color="#fff1dc"
        castShadow shadow-mapSize={mobile ? [512,512] : [1024,1024]} shadow-bias={-.00025}
        shadow-normalBias={.012} shadow-radius={3}
        shadow-camera-left={-7} shadow-camera-right={7}
        shadow-camera-top={7} shadow-camera-bottom={-7} />
      <directionalLight position={[4,4,-6]} intensity={1.55} color="#daeaff" />
      <mesh rotation-x={-Math.PI/2} position-y={-.49} receiveShadow>
        <planeGeometry args={[16,16]} />
        <meshStandardMaterial transparent depthWrite={false} roughness={1}>
          <canvasTexture attach="map" image={felt} colorSpace={SRGBColorSpace} />
        </meshStandardMaterial>
      </mesh>
      <RoundedBox args={[9.05,.44,9.05]} radius={.065} smoothness={3}
        position-y={-.229} castShadow receiveShadow>
        <meshStandardMaterial color="#542b1b" roughness={.42} />
      </RoundedBox>
      <RoundedBox args={[9.065,.045,9.065]} radius={.016} smoothness={2} position-y={-.29}>
        <meshStandardMaterial color="#dfa953" roughness={.29} metalness={.35} />
      </RoundedBox>
      <mesh rotation-x={-Math.PI/2} position-y={-.003} receiveShadow>
        <planeGeometry args={[9,9]} />
        <meshStandardMaterial roughness={.5}>
          <canvasTexture key={theme + black} attach="map" image={board} colorSpace={SRGBColorSpace} anisotropy={4} />
        </meshStandardMaterial>
      </mesh>
    </>
  );
}
