import { useEffect, useRef, useState } from "react";
import {
  SKY_COMPOSITE_SHADER,
  SKY_VERTEX_SHADER,
  type SkyVariant,
} from "./skyShaders";

type Props = {
  variant?: SkyVariant;
  grid?: number;
  radius?: number;
  strength?: number;
  relaxation?: number;
  idle?: number;
  className?: string;
};

// Reads the active theme from either the html .dark class or data-theme attribute.
function isDarkTheme(): boolean {
  const html = document.documentElement;
  return html.classList.contains("dark") || html.dataset.theme === "dark";
}

// Compiles and links a WebGL2 shader program from vertex and fragment sources.
function buildProgram(
  gl: WebGL2RenderingContext,
  fragmentSource: string
): WebGLProgram | null {
  const program = gl.createProgram();
  if (!program) return null;
  const shaders: WebGLShader[] = [];

  for (const [type, source] of [
    [gl.VERTEX_SHADER, SKY_VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, fragmentSource],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      shaders.forEach((s) => gl.deleteShader(s));
      gl.deleteProgram(program);
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    shaders.push(shader);
    gl.attachShader(program, shader);
  }

  gl.bindAttribLocation(program, 0, "aPosition");
  gl.linkProgram(program);
  shaders.forEach((s) => gl.deleteShader(s));

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

// Renders the WebGL2 sky background using /blue.webp and /dark.webp with interactive distortion and theme dissolve.
export default function SkyGridDistortion({
  variant = "drift",
  grid = 15,
  radius = 0.18,
  strength = 0.15,
  relaxation = 0.96,
  idle = 0.3,
  className = "",
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallbackActive, setFallbackActive] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    let cleanupGl: (() => void) | null = null;
    let alive = true;

    // Initializes WebGL2 shaders, .webp sky textures, observers, and pointer/animation loops.
    const initWebGl = () => {
      cleanupGl?.();
      cleanupGl = null;

      const gl = canvas.getContext("webgl2", { antialias: false });
      if (!gl) {
        setFallbackActive(true);
        return;
      }

      const program = buildProgram(gl, SKY_COMPOSITE_SHADER);
      if (!program) {
        setFallbackActive(true);
        return;
      }
      setFallbackActive(false);
      gl.useProgram(program);

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      const u = (name: string) => gl.getUniformLocation(program, name);
      const createTex = (
        unit: number,
        filter: number,
        wrapS: number,
        seedRgba: [number, number, number, number]
      ) => {
        const tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          1,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array(seedRgba)
        );
        return tex;
      };

      const lightTex = createTex(0, gl.LINEAR, gl.MIRRORED_REPEAT, [51, 87, 230, 255]);
      const darkTex = createTex(1, gl.LINEAR, gl.MIRRORED_REPEAT, [5, 9, 28, 255]);
      const fieldTex = createTex(2, gl.NEAREST, gl.CLAMP_TO_EDGE, [0, 0, 0, 255]);
      const textures = [lightTex, darkTex, fieldTex];

      gl.uniform1i(u("uLightSky"), 0);
      gl.uniform1i(u("uDarkSky"), 1);
      gl.uniform1i(u("uField"), 2);

      let lightAspect = 16 / 9;
      let darkAspect = 16 / 9;
      let lightReady = false;
      let darkReady = false;

      const style = ["ascii", "drift", "halftone"].indexOf(variant) + 1;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let reveal = 0;
      let running = true;
      let visible = true;
      let tabActive = document.visibilityState !== "hidden";
      let raf = 0;
      let last = 0;
      let time = 0;
      let lastMove = -10;
      let target = isDarkTheme() ? 1 : 0;
      let progress = target;
      let width = 1;
      let height = 1;
      let cols = 0;
      let rows = 0;
      let field = new Float32Array(0);
      const pointer = { x: 0, y: 0, inside: false };

      const liquid = variant === "ripple" || variant === "fluid";
      let wave = new Float32Array(0);
      let before = new Float32Array(0);
      let lastDrop = 0;

      let wakeRef = () => { };
      const wake = () => wakeRef();

      // Loads /blue.webp or /dark.webp into its WebGL2 texture unit and triggers a redraw.
      const loadSkyImage = (
        src: string,
        unit: number,
        tex: WebGLTexture | null,
        onLoaded: (aspect: number) => void
      ) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          if (!alive || !running || !tex) return;
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          onLoaded(img.naturalWidth / Math.max(1, img.naturalHeight));
          wake();
        };
        img.onerror = () => {
          if (!alive || !running) return;
          setFallbackActive(true);
        };
        img.src = src;
        return img;
      };

      const lightImg = loadSkyImage("/blue2.webp", 0, lightTex, (aspect) => {
        lightAspect = aspect;
        lightReady = true;
      });
      const darkImg = loadSkyImage("/dark.webp", 1, darkTex, (aspect) => {
        darkAspect = aspect;
        darkReady = true;
      });

      // Disturbs the water height map for ripple mode.
      const drop = (x: number, y: number, power: number) => {
        const cx = Math.floor((x / width) * cols);
        const cy = Math.floor((y / height) * rows);
        for (let j = -2; j <= 2; j++) {
          for (let i = -2; i <= 2; i++) {
            const c = cx + i;
            const r = cy + j;
            if (c > 0 && r > 0 && c < cols - 1 && r < rows - 1) {
              wave[r * cols + c] += power * Math.max(0, 1 - Math.hypot(i, j) / 3);
            }
          }
        }
      };

      // Propagates the 2D ripple height map and writes its slope into the distortion field.
      const flow = () => {
        let energy = 0;
        for (let r = 1; r < rows - 1; r++) {
          for (let c = 1; c < cols - 1; c++) {
            const i = r * cols + c;
            before[i] =
              ((wave[i - 1] + wave[i + 1] + wave[i - cols] + wave[i + cols]) / 2 -
                before[i]) *
              0.97;
            energy = Math.max(energy, Math.abs(before[i]));
          }
        }
        [wave, before] = [before, wave];
        for (let r = 1; r < rows - 1; r++) {
          for (let c = 1; c < cols - 1; c++) {
            const i = r * cols + c;
            field[i * 2] = (wave[i + 1] - wave[i - 1]) * 0.022;
            field[i * 2 + 1] = (wave[i + cols] - wave[i - cols]) * 0.022;
          }
        }
        return energy > 0.002;
      };

      // Applies pointer velocity impulses to nearby grid cells for blocks, push, swirl, and fluid.
      const brush = (x: number, y: number, dx: number, dy: number, weight: number) => {
        const reach = radius * width;
        const limit = (0.25 + strength) * 0.4 * width;
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const d = Math.hypot(
              ((col + 0.5) * width) / cols - x,
              ((row + 0.5) * height) / rows - y
            );
            if (d >= reach) continue;
            const k = strength * 18 * weight * (1 - (d / reach) ** 2) ** 2;
            const i = (row * cols + col) * 2;
            let vx = dx;
            let vy = dy;
            if (variant !== "blocks") {
              const nx = ((col + 0.5) * width) / cols - x;
              const ny = ((row + 0.5) * height) / rows - y;
              const invD = 1 / (d || 1);
              const speed = Math.hypot(dx, dy);
              if (variant === "push") {
                vx = nx * invD * speed;
                vy = ny * invD * speed;
              } else if (variant === "swirl") {
                vx = -ny * invD * speed;
                vy = nx * invD * speed;
              } else if (variant === "fluid") {
                vx = dx - ny * invD * speed * 0.6;
                vy = dy + nx * invD * speed * 0.6;
              }
            }
            const px = field[i] * width + vx * k;
            const py = field[i + 1] * height + vy * k;
            const len = Math.hypot(px, py);
            const scale = len ? (limit * Math.tanh(len / limit)) / len : 0;
            field[i] = (px * scale) / width;
            field[i + 1] = (py * scale) / height;
          }
        }
      };

      const wander = (t: number) => [
        width * (0.5 + 0.34 * Math.sin(t * 0.43)),
        height * (0.5 + 0.3 * Math.sin(t * 0.61 + 0.9)),
      ];

      // Advances distortion, theme dissolve, and draws a single WebGL2 frame.
      const frame = (now: number) => {
        raf = 0;
        if (!alive || !running || !visible || !tabActive || !cols) return;
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
        last = now;
        time += dt;
        const texturesReady = lightReady && darkReady;
        reveal = reduce
          ? 1
          : texturesReady
            ? Math.min(1, reveal + dt / 0.55)
            : 0;
        const step = dt / (reduce ? 0.2 : 0.9);
        progress += Math.max(-step, Math.min(step, target - progress));

        const decay =
          variant === "ripple"
            ? 1
            : Math.pow(variant === "fluid" ? 0.978 : relaxation, dt * 60);
        let peak = 0;
        for (let i = 0; i < field.length; i++) {
          field[i] *= decay;
          if (Math.abs(field[i]) < 1e-5) field[i] = 0;
          else peak = 1;
        }
        if (variant === "fluid") {
          for (let i = 2; i < field.length - 2; i++) {
            const w = cols * 2;
            if (i >= w && i < field.length - w) {
              field[i] =
                field[i] * 0.6 +
                (field[i - 2] + field[i + 2] + field[i - w] + field[i + w]) * 0.1;
            }
          }
        }

        const drift = reduce || style ? 0 : idle;
        if (variant === "ripple") {
          if (drift && time - lastMove > 2.5 && time - lastDrop > 1.6) {
            lastDrop = time;
            drop(width * Math.random(), height * Math.random() * 0.7, 0.8);
          }
          peak = flow() ? 1 : 0;
        } else if (drift && time - lastMove > 2.5) {
          const [x, y] = wander(time);
          const [px, py] = wander(time - dt);
          brush(x, y, x - px, y - py, drift * 0.6);
        }

        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.activeTexture(gl.TEXTURE2);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RG, gl.FLOAT, field);
        gl.uniform2f(u("uGrid"), cols, rows);
        gl.uniform2f(u("uSize"), width, height);
        gl.uniform1f(u("uLightAspect"), lightAspect);
        gl.uniform1f(u("uDarkAspect"), darkAspect);
        gl.uniform1f(u("uStyle"), style);
        gl.uniform1f(u("uTime"), reduce ? 0 : time);
        gl.uniform1f(u("uMix"), progress);
        gl.uniform1f(u("uSoft"), liquid ? 1 : variant === "swirl" ? 0.6 : 0);
        gl.uniform1f(u("uReveal"), reveal);
        gl.uniform1f(u("uCalm"), reduce ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        if (
          peak ||
          drift ||
          (style && !reduce) ||
          reveal < 1 ||
          progress !== target ||
          !texturesReady
        ) {
          raf = requestAnimationFrame(frame);
        } else {
          last = 0;
        }
      };

      wakeRef = () => {
        if (!raf && running && visible && tabActive) {
          raf = requestAnimationFrame(frame);
        }
      };

      // Rebuilds the distortion grid on container resize.
      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = Math.max(1, root.clientWidth);
        height = Math.max(1, root.clientHeight);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        cols = liquid ? 140 : grid;
        rows = Math.max(1, Math.round((grid * height) / width));
        field = new Float32Array(cols * rows * 2);
        wave = new Float32Array(cols * rows);
        before = new Float32Array(cols * rows);

        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE2);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RG32F,
          cols,
          rows,
          0,
          gl.RG,
          gl.FLOAT,
          field
        );
        wake();
      };

      const locate = (e: PointerEvent) => {
        const r = root.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        return { x, y, inside: x >= 0 && y >= 0 && x <= r.width && y <= r.height };
      };

      const onMove = (e: PointerEvent) => {
        const next = locate(e);
        if (next.inside && pointer.inside) {
          const dx = next.x - pointer.x;
          const dy = next.y - pointer.y;
          if (variant === "ripple") {
            drop(next.x, next.y, Math.min(0.6, Math.hypot(dx, dy) / 40));
          } else {
            brush(next.x, next.y, dx, dy, 1);
          }
          lastMove = time;
          wake();
        }
        Object.assign(pointer, next);
      };

      const onDown = (e: PointerEvent) => {
        const { x, y, inside } = locate(e);
        if (!inside || reduce) return;
        if (variant === "ripple") {
          drop(x, y, 3);
          wake();
          return;
        }
        for (let a = 0; a < 8; a++) {
          const dx = Math.cos((a * Math.PI) / 4);
          const dy = Math.sin((a * Math.PI) / 4);
          brush(x + dx * 40, y + dy * 40, dx * 8, dy * 8, 1);
        }
        wake();
      };

      const onVisibility = () => {
        tabActive = document.visibilityState !== "hidden";
        last = 0;
        if (tabActive) wake();
      };

      const themeObserver = new MutationObserver(() => {
        target = isDarkTheme() ? 1 : 0;
        wake();
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-theme"],
      });

      const sizeObserver = new ResizeObserver(resize);
      sizeObserver.observe(root);

      const viewObserver = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        last = 0;
        if (visible) wake();
      });
      viewObserver.observe(root);

      document.addEventListener("visibilitychange", onVisibility);
      if (!style) window.addEventListener("pointermove", onMove, { passive: true });
      if (!style) window.addEventListener("pointerdown", onDown, { passive: true });

      cleanupGl = () => {
        running = false;
        lightImg.onload = null;
        lightImg.onerror = null;
        darkImg.onload = null;
        darkImg.onerror = null;
        cancelAnimationFrame(raf);
        themeObserver.disconnect();
        sizeObserver.disconnect();
        viewObserver.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerdown", onDown);
        textures.forEach((t) => gl.deleteTexture(t));
        if (buffer) gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
      };
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cleanupGl?.();
      cleanupGl = null;
      setFallbackActive(true);
    };

    const onContextRestored = () => {
      if (alive) initWebGl();
    };

    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);
    initWebGl();

    return () => {
      alive = false;
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      cleanupGl?.();
    };
  }, [variant, grid, radius, strength, relaxation, idle]);

  return (
    <div
      ref={rootRef}
      className={`relative h-full w-full overflow-hidden bg-[#3357E6] dark:bg-[#05091C] ${className}`}
    >
      {fallbackActive ? (
        <img
          src="/blue.webp"
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover dark:hidden"
        />
      ) : (
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          aria-hidden="true"
        />
      )}
      {fallbackActive && (
        <img
          src="/dark.webp"
          alt=""
          aria-hidden="true"
          className="hidden h-full w-full object-cover dark:block"
        />
      )}
    </div>
  );
}
