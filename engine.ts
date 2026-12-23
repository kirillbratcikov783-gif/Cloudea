import { mix, skyColors, type SceneSpec, type SkyColors } from "./palette";

type Level = 1 | 2 | 3;
type Falling = "rain" | "sleet" | "snow" | "hail";

interface Particle {
  kind: "rain" | "snow" | "hail";
  x: number;
  y: number;
  /** Глубина 0..1: ближние частицы крупнее, ярче и быстрее */
  z: number;
  speed: number;
  size: number;
  phase: number;
  spin: number;
}

interface PrecipLayer {
  kind: Falling;
  level: Level;
  particles: Particle[];
  alpha: number;
  leaving: boolean;
}

interface CloudLayer {
  image: HTMLCanvasElement;
  cover: number;
  night: boolean;
  alpha: number;
  leaving: boolean;
}

/** Прямоугольник с мелким текстом: рядом с ним осадки бледнеют. */
export interface CalmZone {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Splash {
  x: number;
  y: number;
  age: number;
  size: number;
  hail: boolean;
  dir: number;
}

/** Частиц на 100 000 px². Сильные осадки заметно гуще слабых. */
const DENSITY: Record<Falling, Record<Level, number>> = {
  rain: { 1: 9, 2: 26, 3: 70 },
  sleet: { 1: 14, 2: 26, 3: 50 },
  snow: { 1: 9, 2: 28, 3: 110 },
  hail: { 1: 6, 2: 12, 3: 22 },
};
/** Скорость падения, px/с: обычный дождь капает, ливень летит вдвое быстрее. */
const RAIN_SPEED: Record<Level, number> = { 1: 560, 2: 820, 3: 1750 };
const SNOW_SPEED: Record<Level, number> = { 1: 42, 2: 84, 3: 210 };
/** Высота сугроба на краю «земли», px */
const DRIFT_HEIGHT: Record<Level, number> = { 1: 7, 2: 14, 3: 26 };
const MAX_PARTICLES = 1100;
const DRIFT_STEP = 6;
const SPLASH_LIFE = 0.32;
const CALM_ALPHA = 0.22;
const CALM_EDGE = 26;
const CALM_REFRESH = 0.4;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function sprite(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  return canvas;
}

/** Капля: острый прозрачный хвост и круглая светлая головка внизу. */
const makeDrop = () =>
  sprite(16, 72, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 72);
    gradient.addColorStop(0, "rgba(214,232,250,0)");
    gradient.addColorStop(0.6, "rgba(214,232,250,.5)");
    gradient.addColorStop(1, "rgba(240,248,255,.95)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.bezierCurveTo(9, 34, 15, 50, 15, 63);
    ctx.arc(8, 64, 7, 0, Math.PI);
    ctx.bezierCurveTo(1, 50, 7, 34, 8, 0);
    ctx.fill();
  });

/** Струя ливня: тонкий длинный след. */
const makeStreak = () =>
  sprite(6, 96, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 96);
    gradient.addColorStop(0, "rgba(210,228,246,0)");
    gradient.addColorStop(0.75, "rgba(218,234,250,.6)");
    gradient.addColorStop(1, "rgba(240,248,255,.9)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(3, 0);
    ctx.lineTo(5.5, 92);
    ctx.arc(3, 92.5, 2.5, 0, Math.PI);
    ctx.lineTo(3, 0);
    ctx.fill();
  });

const makeSoftFlake = () =>
  sprite(32, 32, (ctx) => {
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.45, "rgba(255,255,255,.85)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
  });

const makeCrystal = () =>
  sprite(32, 32, (ctx) => {
    ctx.translate(16, 16);
    ctx.scale(0.5, 0.5);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 4.6;
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i += 1) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -28);
      ctx.moveTo(0, -17);
      ctx.lineTo(-7, -24);
      ctx.moveTo(0, -17);
      ctx.lineTo(7, -24);
      ctx.stroke();
    }
  });

const CLOUD_W = 512;
const CLOUD_H = 256;

/** Облака из фрактального шума; по горизонтали бесшовные, чтобы плыть бесконечно. */
function makeClouds(cover: number, night: boolean, tint: [number, number, number]) {
  const octaves = 5;
  const lattices = Array.from({ length: octaves }, (_, o) => {
    const cols = 5 << o;
    const rows = (4 << o) + 1;
    return { cols, rows, values: Float32Array.from({ length: cols * rows }, Math.random) };
  });
  const noise = new Float32Array(CLOUD_W * CLOUD_H);
  for (let y = 0; y < CLOUD_H; y += 1) {
    for (let x = 0; x < CLOUD_W; x += 1) {
      let sum = 0;
      let amplitude = 0.5;
      for (const { cols, rows, values } of lattices) {
        const u = (x / CLOUD_W) * cols;
        const v = (y / CLOUD_H) * (rows - 1);
        const x0 = Math.floor(u);
        const y0 = Math.floor(v);
        const fx = u - x0;
        const fy = v - y0;
        const sx = fx * fx * (3 - 2 * fx);
        const sy = fy * fy * (3 - 2 * fy);
        const x1 = (x0 + 1) % cols;
        const a = values[y0 * cols + x0];
        const b = values[y0 * cols + x1];
        const c = values[(y0 + 1) * cols + x0];
        const d = values[(y0 + 1) * cols + x1];
        sum += amplitude * (a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy);
        amplitude /= 2;
      }
      noise[y * CLOUD_W + x] = sum;
    }
  }

  const threshold = 0.62 - cover * 0.34;
  // Чем плотнее облачность, тем ближе её цвет к небу: иначе светлые пятна съедают белый текст.
  const light = night
    ? [tint[0] + 34, tint[1] + 38, tint[2] + 46]
    : [232, 239, 246].map((value, i) => value + (tint[i] + 40 - value) * cover);
  const shadow = night
    ? tint
    : tint.map((value) => value + 28 - 50 * cover);
  const strength = night ? 0.6 : 0.5 - cover * 0.12;

  return sprite(CLOUD_W, CLOUD_H, (ctx) => {
    const image = ctx.createImageData(CLOUD_W, CLOUD_H);
    for (let y = 0; y < CLOUD_H; y += 1) {
      const edge = smoothstep(0, 0.12, y / CLOUD_H) * (1 - smoothstep(0.5, 1, y / CLOUD_H));
      for (let x = 0; x < CLOUD_W; x += 1) {
        const i = y * CLOUD_W + x;
        const n = noise[i];
        const density = smoothstep(threshold, threshold + 0.2, n);
        if (density === 0) continue;
        const below = noise[Math.min(CLOUD_H - 1, y + 7) * CLOUD_W + x];
        const lit = clamp(0.5 + (below - n) * 5, 0, 1);
        const p = i * 4;
        for (let c = 0; c < 3; c += 1) image.data[p + c] = shadow[c] + (light[c] - shadow[c]) * lit;
        image.data[p + 3] = 255 * density * edge * strength;
      }
    }
    ctx.putImageData(image, 0, 0);
  });
}

export class SkyEngine {
  private readonly ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;

  private scene: SceneSpec | null = null;
  private colors: SkyColors | null = null;
  private target: SkyColors | null = null;
  private clouds: CloudLayer[] = [];
  private cloudShift = 0;
  private layers: PrecipLayer[] = [];
  private splashes: Splash[] = [];
  private drift = new Float32Array(0);
  private driftBuffer = new Float32Array(0);
  private stars: { x: number; y: number; r: number; p: number }[] = [];
  private tilt = 0;
  private flash = 0;
  private nextFlash = 3;
  private bolt: [number, number][] = [];
  private time = 0;
  private calm: CalmZone[] = [];
  private calmAge = Infinity;

  private frame = 0;
  private last = 0;
  private readonly drop = makeDrop();
  private readonly streak = makeStreak();
  private readonly soft = makeSoftFlake();
  private readonly crystal = makeCrystal();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    /** Неподвижный кадр для тех, кто отключил анимацию в системе */
    private readonly still: boolean,
    private readonly measureCalm: () => CalmZone[],
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    this.ctx = ctx;
    this.stars = Array.from({ length: 150 }, () => ({
      x: Math.random(),
      y: Math.random() ** 1.3 * 0.8,
      r: 0.5 + Math.random() ** 3 * 1.3,
      p: Math.random() * Math.PI * 2,
    }));
  }

  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    const scaleX = this.width ? width / this.width : 1;
    const scaleY = this.height ? height / this.height : 1;
    this.width = width;
    this.height = height;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);

    const old = this.drift;
    this.drift = new Float32Array(Math.ceil(width / DRIFT_STEP) + 2);
    this.driftBuffer = new Float32Array(this.drift.length);
    if (old.length) {
      this.drift.forEach((_, i) => {
        this.drift[i] = old[Math.floor((i / this.drift.length) * old.length)];
      });
    }
    for (const layer of this.layers) {
      for (const p of layer.particles) {
        p.x *= scaleX;
        p.y *= scaleY;
      }
    }
    if (!this.frame) this.renderStill();
  }

  setScene(scene: SceneSpec) {
    const previous = this.scene;
    this.scene = scene;
    this.target = skyColors(scene);
    this.colors ??= this.target;
    this.tilt = clamp(scene.wind * 0.028, -0.38, 0.38);

    const night = scene.phase === "night";
    const current = this.clouds.find((layer) => !layer.leaving);
    if (!current || current.cover !== scene.cover || current.night !== night) {
      for (const layer of this.clouds) layer.leaving = true;
      if (scene.cover > 0) {
        this.clouds.push({
          image: makeClouds(scene.cover, night, this.target[1]),
          cover: scene.cover,
          night,
          alpha: previous ? 0 : 1,
          leaving: false,
        });
      }
    }

    const { kind, level } = scene.precip;
    const falling = this.layers.find((layer) => !layer.leaving);
    if (kind === "none" || level === 0) {
      for (const layer of this.layers) layer.leaving = true;
    } else if (!falling || falling.kind !== kind || falling.level !== level) {
      for (const layer of this.layers) layer.leaving = true;
      this.layers.push(this.createLayer(kind, level, previous ? 0 : 1));
      if (kind === "snow") this.seedDrift(DRIFT_HEIGHT[level] * 0.4);
    }
    if (scene.precip.thunder) this.nextFlash = Math.min(this.nextFlash, 1.5);
    if (!this.frame) this.renderStill();
  }

  start() {
    if (this.still || this.frame) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.render();
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private renderStill() {
    if (!this.still || !this.scene || !this.width) return;
    for (let i = 0; i < 60; i += 1) this.update(0.05);
    this.flash = 0;
    this.render();
  }

  private createLayer(kind: Falling, level: Level, alpha: number): PrecipLayer {
    const area = Math.max(this.width * this.height, 380_000);
    const count = Math.min(MAX_PARTICLES, Math.round((area / 100_000) * DENSITY[kind][level]));
    const particles = Array.from({ length: count }, (): Particle => {
      const type = kind === "sleet" ? (Math.random() < 0.5 ? "rain" : "snow") : kind;
      const z = Math.random();
      const speed =
        type === "rain"
          ? RAIN_SPEED[level] * (0.7 + z * 0.5)
          : type === "hail"
            ? 900 + z * 500
            : SNOW_SPEED[level] * (0.55 + z * 0.75);
      const size =
        type === "rain" ? 0.55 + z * 0.65 : type === "hail" ? 1.6 + z * 2.4 : 1.3 + z ** 2 * 6.4;
      return {
        kind: type,
        x: Math.random() * (this.width || 1200),
        y: Math.random() * (this.height || 600),
        z,
        speed,
        size,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.6,
      };
    }).sort((a, b) => a.z - b.z);
    return { kind, level, particles, alpha, leaving: false };
  }

  private seedDrift(height: number) {
    const waves = [0, 1, 2].map(() => Math.random() * Math.PI * 2);
    this.drift.forEach((value, i) => {
      const x = i * DRIFT_STEP;
      const wave =
        Math.sin(x / 170 + waves[0]) * 0.35 +
        Math.sin(x / 67 + waves[1]) * 0.2 +
        Math.sin(x / 29 + waves[2]) * 0.08;
      this.drift[i] = Math.max(value, height * (1 + wave));
    });
  }

  private update(dt: number) {
    const { width, height, scene } = this;
    if (!scene || !this.target || !this.colors) return;
    this.time += dt;
    this.calmAge += dt;
    if (this.calmAge > CALM_REFRESH) {
      this.calm = this.measureCalm();
      this.calmAge = 0;
    }

    const blend = 1 - Math.exp(-dt * 2.2);
    this.colors = this.colors.map((color, i) =>
      mix(color, this.target![i], blend),
    ) as SkyColors;

    this.cloudShift += dt * (4 + Math.abs(scene.wind) * 1.6) * (scene.wind < 0 ? -1 : 1);
    for (const layer of this.clouds) {
      layer.alpha = clamp(layer.alpha + (layer.leaving ? -dt : dt) * 0.7, 0, 1);
    }
    this.clouds = this.clouds.filter((layer) => !layer.leaving || layer.alpha > 0);

    for (const layer of this.layers) {
      layer.alpha = clamp(layer.alpha + (layer.leaving ? -dt : dt) * 1.4, 0, 1);
      for (const p of layer.particles) this.fall(p, layer, dt);
    }
    this.layers = this.layers.filter((layer) => !layer.leaving || layer.alpha > 0);

    for (const splash of this.splashes) splash.age += dt;
    this.splashes = this.splashes.filter((s) => s.age < SPLASH_LIFE);

    this.settleDrift(dt);

    if (scene.precip.thunder && !this.still) {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) {
        // Одна мягкая вспышка раз в 7–15 секунд, без стробоскопа.
        this.flash = 1;
        this.nextFlash = 7 + Math.random() * 8;
        let x = width * (0.45 + Math.random() * 0.45);
        let y = 0;
        this.bolt = [[x, y]];
        while (y < height * 0.62) {
          y += height * (0.05 + Math.random() * 0.05);
          x += (Math.random() - 0.5) * 70;
          this.bolt.push([x, y]);
        }
      }
    }
    this.flash = Math.max(0, this.flash - dt * 1.8);
  }

  private fall(p: Particle, layer: PrecipLayer, dt: number) {
    const { width, height } = this;
    const gust = this.tilt;
    p.y += p.speed * dt;
    if (p.kind === "snow") {
      const sway = Math.sin(this.time * (0.7 + p.z) + p.phase) * (8 + p.z * 14);
      p.x += (gust * (90 + p.speed * 0.9) * (0.5 + p.z * 0.5) + sway) * dt;
    } else {
      p.x += p.speed * gust * dt;
    }

    const column = clamp(Math.round(p.x / DRIFT_STEP), 0, this.drift.length - 1);
    const ground = height - (this.drift[column] ?? 0);
    if (p.y >= ground) {
      const visible = p.x > 0 && p.x < width && !layer.leaving;
      if (visible && p.kind === "snow") {
        if (layer.kind === "snow") this.addSnow(column, p.size, layer.level);
      } else if (visible && p.z > 0.25 && this.splashes.length < 140) {
        this.splashes.push({
          x: p.x,
          y: ground,
          age: 0,
          size: p.kind === "hail" ? p.size : p.size * (layer.level === 3 ? 1.25 : 1),
          hail: p.kind === "hail",
          dir: Math.random() < 0.5 ? -1 : 1,
        });
      }
      p.y = -20 - Math.random() * (p.kind === "snow" ? 30 : height * 0.35);
      p.x = Math.random() * width - (p.kind === "snow" ? 0 : height * gust * Math.random());
      return;
    }
    if (p.kind === "snow") {
      if (p.x < -12) p.x = width + 10;
      else if (p.x > width + 12) p.x = -10;
    }
  }

  private addSnow(column: number, size: number, level: Level) {
    const limit = DRIFT_HEIGHT[level];
    for (let i = -3; i <= 3; i += 1) {
      const k = column + i;
      if (k < 0 || k >= this.drift.length) continue;
      const room = Math.max(0, 1 - this.drift[k] / (limit * 1.5));
      this.drift[k] += size * 0.07 * (1 - Math.abs(i) / 4) * room;
    }
  }

  private settleDrift(dt: number) {
    const snowing = this.scene?.precip.kind === "snow" && this.scene.precip.level > 0;
    const limit = snowing ? DRIFT_HEIGHT[this.scene!.precip.level as Level] : 0;
    const melt = Math.exp(-dt * (this.scene?.precip.kind === "rain" ? 1.6 : 0.8));
    const { drift, driftBuffer } = this;
    for (let i = 0; i < drift.length; i += 1) {
      const left = drift[Math.max(0, i - 1)];
      const right = drift[Math.min(drift.length - 1, i + 1)];
      let value = drift[i] + (left + right - 2 * drift[i]) * Math.min(0.25, dt * 0.9);
      if (value > limit * 1.35) value *= melt;
      driftBuffer[i] = value < 0.05 ? 0 : value;
    }
    this.drift = driftBuffer;
    this.driftBuffer = drift;
  }

  private render() {
    const { ctx, width, height, dpr, colors, scene } = this;
    if (!colors || !scene || !width) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingQuality = "high";
    ctx.globalAlpha = 1;

    const css = (c: number[], a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, css(colors[0]));
    gradient.addColorStop(0.86, css(colors[1]));
    gradient.addColorStop(1, css(colors[2]));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const clearness = 1 - scene.cover;
    if (scene.phase === "night" && clearness > 0.2) {
      this.renderStars(clearness);
      this.renderMoon(clearness);
    } else if (scene.phase !== "night" && clearness > 0.2) {
      this.renderSun(clearness);
    }
    this.renderClouds();
    if (scene.fog) this.renderFog(css, colors);

    for (const layer of this.layers) this.renderPrecip(layer);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.renderSplashes();
    this.renderDrift();
    if (this.flash > 0) this.renderFlash();
    ctx.globalAlpha = 1;
  }

  private renderStars(clearness: number) {
    const { ctx, width, height, time } = this;
    ctx.fillStyle = "#e6eeff";
    for (const star of this.stars) {
      ctx.globalAlpha = clearness * (0.45 + 0.35 * Math.sin(time * 0.9 + star.p));
      ctx.beginPath();
      ctx.arc(star.x * width, star.y * height, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private celestial(progress: number): [number, number, number] {
    const compact = this.width < 700;
    const from = compact ? 0.74 : 0.46;
    const to = compact ? 0.9 : 0.92;
    const x = this.width * (from + (to - from) * progress);
    // Дуга проходит выше показателей, чтобы солнце не оказалось под текстом.
    const y = this.height * ((compact ? 0.32 : 0.48) - Math.sin(Math.PI * progress) * (compact ? 0.14 : 0.24));
    return [x, y, compact ? 24 : 34];
  }

  private renderSun(clearness: number) {
    const { ctx, scene, width, height } = this;
    const [x, y, r] = this.celestial(clamp(scene!.sun, 0, 1));
    const low = scene!.phase !== "day";
    const tone = low ? "255,196,140" : "255,238,196";
    const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, Math.max(width, height) * 0.4);
    // Плавное затухание без видимого кольца; screen не даёт жёлтому загрязнить синеву.
    const power = 0.4 + 0.4 * clearness;
    for (const [stop, k] of [[0, 1], [0.06, 0.62], [0.14, 0.34], [0.28, 0.14], [0.5, 0.045], [1, 0]]) {
      glow.addColorStop(stop, `rgba(${tone},${k * power})`);
    }
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = low ? "#ffd3a3" : "#fff6dd";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private renderMoon(clearness: number) {
    const { ctx } = this;
    const [x, y, r] = this.celestial(0.62);
    const waning = this.scene!.moon > 0.5;
    const phase = waning ? 1 - this.scene!.moon : this.scene!.moon;
    const bulge = Math.cos(phase * Math.PI * 2);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = clamp(clearness * 1.2, 0, 1);
    ctx.fillStyle = "rgba(170,190,225,.1)";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    if (waning) ctx.scale(-1, 1);
    ctx.fillStyle = "#eef2fb";
    ctx.shadowColor = "rgba(200,216,250,.55)";
    ctx.shadowBlur = 30 * this.dpr;
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    ctx.ellipse(0, 0, Math.abs(bulge) * r, r, 0, Math.PI / 2, -Math.PI / 2, bulge > 0);
    ctx.fill();
    ctx.restore();
  }

  private renderClouds() {
    const { ctx, width, height } = this;
    const w = Math.max(width * 1.25, 900);
    const h = height * 0.92;
    // Облака и так мягкие: дорогое сглаживание при увеличении им не нужно.
    ctx.imageSmoothingQuality = "low";
    for (const layer of this.clouds) {
      ctx.globalAlpha = layer.alpha;
      const shift = ((this.cloudShift % w) + w) % w;
      ctx.drawImage(layer.image, shift, 0, w, h);
      ctx.drawImage(layer.image, shift - w, 0, w, h);
      // Второй план: те же облака крупнее и медленнее дают глубину.
      ctx.globalAlpha = layer.alpha * 0.55;
      const far = (((this.cloudShift * 0.45 + w * 0.37) % w) + w) % w;
      ctx.drawImage(layer.image, far, -h * 0.18, w, h * 1.1);
      ctx.drawImage(layer.image, far - w, -h * 0.18, w, h * 1.1);
    }
    ctx.imageSmoothingQuality = "high";
    ctx.globalAlpha = 1;
  }

  private renderFog(css: (c: number[], a?: number) => string, colors: SkyColors) {
    const { ctx, width, height, time } = this;
    const veil = ctx.createLinearGradient(0, height * 0.45, 0, height);
    veil.addColorStop(0, css(colors[2], 0));
    veil.addColorStop(1, css(colors[2], 0.2));
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 4; i += 1) {
      const y = height * (0.55 + i * 0.13);
      const x = width * (0.5 + Math.sin(time * 0.05 + i * 1.9) * 0.35);
      const band = ctx.createRadialGradient(0, 0, 0, 0, 0, width * 0.55);
      band.addColorStop(0, css(colors[2], 0.09));
      band.addColorStop(1, css(colors[2], 0));
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.09);
      ctx.fillStyle = band;
      ctx.beginPath();
      ctx.arc(0, 0, width * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private calmness(x: number, y: number): number {
    let result = 1;
    for (const zone of this.calm) {
      const dx = Math.max(zone.left - x, 0, x - zone.right);
      const dy = Math.max(zone.top - y, 0, y - zone.bottom);
      if (dx > CALM_EDGE || dy > CALM_EDGE) continue;
      const k = Math.min(1, Math.hypot(dx, dy) / CALM_EDGE);
      result = Math.min(result, CALM_ALPHA + (1 - CALM_ALPHA) * k);
    }
    return result;
  }

  private renderPrecip(layer: PrecipLayer) {
    const { ctx, dpr } = this;
    const angle = -Math.atan(this.tilt);
    const cos = Math.cos(angle) * dpr;
    const sin = Math.sin(angle) * dpr;
    const downpour = layer.level === 3;
    for (const p of layer.particles) {
      const alpha = layer.alpha * this.calmness(p.x, p.y);
      if (p.kind === "rain") {
        ctx.globalAlpha = alpha * (0.35 + p.z * 0.6) * (layer.level === 1 ? 0.8 : 1);
        ctx.setTransform(cos, sin, -sin, cos, p.x * dpr, p.y * dpr);
        if (downpour) {
          const length = 74 * p.size;
          ctx.drawImage(this.streak, -1.3 * p.size, -length, 2.6 * p.size, length);
        } else {
          const length = (layer.level === 1 ? 17 : 26) * p.size;
          const w = (layer.level === 1 ? 3.6 : 5) * p.size;
          ctx.drawImage(this.drop, -w / 2, -length, w, length);
        }
      } else if (p.kind === "snow") {
        ctx.globalAlpha = alpha * (0.5 + p.z * 0.5);
        if (p.size > 4.4) {
          const turn = this.time * p.spin + p.phase;
          const c = Math.cos(turn) * dpr;
          const s = Math.sin(turn) * dpr;
          ctx.setTransform(c, s, -s, c, p.x * dpr, p.y * dpr);
          ctx.drawImage(this.crystal, -p.size, -p.size, p.size * 2, p.size * 2);
        } else {
          ctx.setTransform(dpr, 0, 0, dpr, p.x * dpr, p.y * dpr);
          const r = p.size * 1.35;
          ctx.drawImage(this.soft, -r, -r, r * 2, r * 2);
        }
      } else {
        ctx.globalAlpha = alpha * (0.6 + p.z * 0.4);
        ctx.setTransform(dpr, 0, 0, dpr, p.x * dpr, p.y * dpr);
        ctx.fillStyle = "#f2f8ff";
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private renderSplashes() {
    const { ctx } = this;
    ctx.strokeStyle = "#e4f0fc";
    ctx.fillStyle = "#eef6ff";
    ctx.lineWidth = 1.1;
    for (const s of this.splashes) {
      const t = s.age / SPLASH_LIFE;
      const hop = Math.sin(Math.PI * t);
      ctx.globalAlpha = (1 - t) * 0.85;
      if (s.hail) {
        ctx.beginPath();
        ctx.arc(s.x + s.dir * t * 16, s.y - hop * 15, s.size * 0.8, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.ellipse(s.x, s.y - 2, 2 + t * 10 * s.size, 0.8 + t * 2.4 * s.size, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(
          s.x + side * t * 9 * s.size,
          s.y - 2 - hop * 9 * s.size,
          1.2 * s.size * (1 - t * 0.5),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private renderDrift() {
    const { ctx, drift, width, height } = this;
    if (!drift.some((value) => value > 0.3)) return;
    ctx.fillStyle = this.scene!.phase === "night" ? "#d3deea" : "#f8fbfe";
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, height - drift[0]);
    for (let i = 0; i < drift.length - 1; i += 1) {
      const x = i * DRIFT_STEP;
      const middle = (drift[i] + drift[i + 1]) / 2;
      ctx.quadraticCurveTo(x, height - drift[i], x + DRIFT_STEP / 2, height - middle);
    }
    ctx.lineTo(width, height);
    ctx.fill();
  }

  private renderFlash() {
    const { ctx, width, height, flash } = this;
    ctx.fillStyle = `rgba(214,224,255,${flash ** 2 * 0.3})`;
    ctx.fillRect(0, 0, width, height);
    if (flash < 0.7) return;
    ctx.strokeStyle = `rgba(244,247,255,${(flash - 0.7) / 0.3})`;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    this.bolt.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
}
