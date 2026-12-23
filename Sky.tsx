import { useEffect, useRef } from "react";
import { SkyEngine, type CalmZone } from "../scene/engine";
import type { SceneSpec } from "../scene/palette";

/** Небо с осадками. Рисует, только пока видно на экране и вкладка активна. */
export function Sky({ scene }: { scene: SceneSpec | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SkyEngine | null>(null);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    let engine: SkyEngine;

    const measureCalm = (): CalmZone[] => {
      const origin = canvas.getBoundingClientRect();
      const items = canvas.parentElement?.querySelectorAll("[data-calm]") ?? [];
      return Array.from(items, (item) => {
        const box = item.getBoundingClientRect();
        return {
          left: box.left - origin.left,
          top: box.top - origin.top,
          right: box.right - origin.left,
          bottom: box.bottom - origin.top,
        };
      });
    };

    const sync = () => {
      if (visible && !document.hidden) engine.start();
      else engine.stop();
    };
    const create = () => {
      engineRef.current?.stop();
      engine = new SkyEngine(canvas, motion.matches, measureCalm);
      engineRef.current = engine;
      engine.resize(canvas.clientWidth, canvas.clientHeight);
      if (sceneRef.current) engine.setScene(sceneRef.current);
      sync();
    };
    create();

    const size = new ResizeObserver(() => engine.resize(canvas.clientWidth, canvas.clientHeight));
    size.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    visibility.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", create);

    return () => {
      engine.stop();
      engineRef.current = null;
      size.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", create);
    };
  }, []);

  useEffect(() => {
    if (scene) engineRef.current?.setScene(scene);
  }, [scene]);

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 -z-10 size-full" />;
}
