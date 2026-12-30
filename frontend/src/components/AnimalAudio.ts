import { useEffect, useState } from "react";

const files = ["step1", "step2", "step3", "growl", "attack", "kill", "hurt", "death", "bodyfall"] as const;
type Sound = typeof files[number];
export type Animal = "wolf" | "elephant" | "camel" | "tiger" | "lion" | "horse";
type Cue = { animal?: Animal; sound: Sound; at: number; gain: number; rate: number };

function preference(key: string, fallback: number) {
  try {
    const stored = localStorage.getItem(key);
    if (stored !== null && Number.isFinite(Number(stored))) {
      return Math.max(0, Math.min(1, Number(stored)));
    }
  } catch { /* Private browser mode can disable storage. */ }
  return fallback;
}

class AnimalPlayer {
  private context?: AudioContext;
  private output?: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private sources = new Set<AudioBufferSourceNode>();
  private pending?: Promise<void>;
  private generation = 0;
  private gain = 0;
  private capturesOnly = false;
  private previous: object | null = null;

  changeMove(move: object | null) {
    if (this.previous === move) return false;
    this.previous = move;
    this.cancel();
    return true;
  }

  // Called directly from an input gesture, including a tap on the board.
  unlock() {
    if (!this.gain || !window.AudioContext) return;
    if (!this.context) {
      const ctx = new AudioContext();
      this.context = ctx;
      this.output = ctx.createGain();
      this.output.gain.value = this.gain;
      this.output.connect(ctx.destination);
      this.pending = Promise.all((["wolf", "elephant", "camel", "tiger", "lion", "horse"] as const).flatMap(animal => files.map(async sound => {
        try {
          const response = await fetch(import.meta.env.BASE_URL + "sounds/" + animal + "/" + sound + ".wav");
          if (!response.ok) throw new Error(String(response.status));
          const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
          if (this.context === ctx) this.buffers.set(animal + "/" + sound, buffer);
        } catch (error) {
          if (["step1", "step2", "step3", "growl"].includes(sound)) console.warn("Could not load animal sound", animal, sound, error);
        }
      }))).then(() => undefined);
    }
    if (this.context.state === "suspended") void this.context.resume().catch(() => {});
  }

  setGain(value: number, capturesOnly: boolean) {
    this.capturesOnly = capturesOnly;
    this.gain = value;
    if (!value) this.cancel();
    if (this.output && this.context) {
      this.output.gain.setTargetAtTime(value, this.context.currentTime, .012);
    }
  }

  cancel() {
    this.generation++;
    this.sources.forEach(source => source.stop());
    this.sources.clear();
  }

  async play(duration: number, capture: boolean, run: boolean, animal: Animal = "wolf", distance = 1, victim?: Animal) {
    const generation = this.generation;
    const ctx = this.context;
    const out = this.output;
    if (!ctx || !out || !this.gain || document.hidden || (this.capturesOnly && !capture)) return;
    const start = performance.now();
    // Contact times sampled from the four foot bones in the wolf GLBs.
    const contacts = capture ? [.24, .35, .83, .89]
      : run ? [0, .22, .51, .64] : [0, .32, .54, .84];
    const steps: Sound[] = ["step1", "step3", "step2", "step1"];
    const cues: Cue[] = contacts.map((at, i) => ({
      sound: steps[i], at, gain: [1,.65,.88,.6][i] * (capture ? .52 : .8),
      rate: (run ? 1.08 : .97) + (Math.random() - .5) * .1,
    }));
    if (capture) cues.push({sound:"growl", at:.035, gain:.92, rate:1});
    if (animal !== "wolf") {
      cues.length = 0;
      const cycles = capture || animal === "horse" || animal === "lion" ? 1 : animal === "tiger" ? Math.ceil(distance / 3) : Math.ceil(distance / 2);
      const contacts = animal === "horse" ? [.04, .12, .79, .88]
        : animal === "tiger" ? (capture ? [.08, .23, .58, .78] : [.04, .24, .49, .71])
        : animal === "lion" ? (capture ? [.12, .38, .76] : [.06, .29, .55, .81])
        : capture ? [.12, .38, .76] : animal === "elephant"
        ? [.04, .28, .53, .78] : [.08, .22, .58, .72];
      for (let cycle = 0; cycle < cycles; cycle++) {
        contacts.forEach((at, i) => cues.push({
          sound: steps[i], at: (cycle + at) / cycles,
          gain: (capture ? .55 : .85) * [1, .75, .92, .7][i],
          rate: .95 + Math.random() * .1,
        }));
      }
      if (capture) cues.push({sound: "growl", at: animal === "horse" ? .08 : .035, gain: .9, rate: 1});
    }
    await this.pending;
    if (generation !== this.generation || ctx.state !== "running" || document.hidden) return;
    if (capture) {
      const has = (a: Animal, sound: Sound) => this.buffers.has(a + "/" + sound);
      if (has(animal, "attack")) {
        for (const cue of cues) if (cue.sound === "growl") cue.sound = "attack";
      }
      if (has(animal, "kill")) cues.push({sound:"kill", at:.52, gain:.85, rate:1});
      if (victim) {
        if (has(victim, "hurt")) cues.push({animal:victim, sound:"hurt", at:.49, gain:.85, rate:1});
        if (has(victim, "death")) cues.push({animal:victim, sound:"death", at:.58, gain:.8, rate:1});
        if (has(victim, "bodyfall")) cues.push({animal:victim, sound:"bodyfall", at:.74, gain:.9, rate:1});
      }
    }
    const elapsed = performance.now() - start;
    for (const cue of cues) {
      const buffer = this.buffers.get((cue.animal ?? animal) + "/" + cue.sound);
      const delay = cue.at * duration - elapsed;
      if (!buffer || delay < -90) continue; // Do not replay stale steps after loading.
      const source = ctx.createBufferSource();
      const level = ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = cue.rate;
      level.gain.value = cue.gain;
      source.connect(level).connect(out);
      this.sources.add(source);
      source.onended = () => {
        this.sources.delete(source);
        source.disconnect();
        level.disconnect();
      };
      source.start(ctx.currentTime + Math.max(0, delay) / 1000);
    }
  }

  dispose() {
    this.cancel();
    void this.context?.close();
    this.context = undefined;
    this.output = undefined;
    this.buffers.clear();
  }
}

export function useAnimalAudio() {
  const [player] = useState(() => new AnimalPlayer());
  const [capturesOnly, setCapturesOnly] = useState(() => Boolean(preference("chess.capturesOnly", 0)));
  const [volume, setVolume] = useState(() => preference("chess.wolf.volume", .65));
  const [muted, setMuted] = useState(() => Boolean(preference("chess.wolf.muted", 0)));

  useEffect(() => {
    player.setGain(muted ? 0 : volume, capturesOnly);
    try {
      localStorage.setItem("chess.capturesOnly", capturesOnly ? "1" : "0");
      localStorage.setItem("chess.wolf.volume", String(volume));
      localStorage.setItem("chess.wolf.muted", muted ? "1" : "0");
    } catch { /* Keep settings in memory. */ }
  }, [player, volume, muted, capturesOnly]);

  useEffect(() => {
    const unlock = () => player.unlock();
    const hide = () => { if (document.hidden) player.cancel(); };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      document.removeEventListener("visibilitychange", hide);
      player.dispose();
    };
  }, [player]);

  return { player, volume, setVolume, muted, setMuted, capturesOnly, setCapturesOnly };
}
