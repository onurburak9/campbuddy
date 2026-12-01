import { useEffect, useRef, useState } from "react";
import { createCampsiteScene, type CampsiteSceneController } from "./createScene";

const matches = (query: string) => typeof window !== "undefined" && !!window.matchMedia?.(query).matches;

/**
 * The floating campsite behind the hero. Loaded lazily so three.js lands in
 * its own chunk and the text paints first. If WebGL isn't available the
 * component renders nothing and the hero keeps its plain sky.
 */
export default function CampsiteScene({ night }: { night: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<CampsiteSceneController | null>(null);
  const nightRef = useRef(night);
  const [failed, setFailed] = useState(false);
  nightRef.current = night;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let controller: CampsiteSceneController;
    try {
      controller = createCampsiteScene(canvas, {
        night: nightRef.current,
        reduceMotion: matches("(prefers-reduced-motion: reduce)"),
        coarsePointer: matches("(pointer: coarse)"),
      });
    } catch {
      setFailed(true);
      return;
    }
    controllerRef.current = controller;

    const host = canvas.parentElement ?? canvas;
    const size = () => controller.resize(host.clientWidth, host.clientHeight);
    size();

    let onScreen = true;
    const update = () => (onScreen && !document.hidden ? controller.start() : controller.stop());
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(size) : null;
    ro?.observe(host);
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; update(); })
      : null;
    io?.observe(host);
    document.addEventListener("visibilitychange", update);
    update();

    return () => {
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener("visibilitychange", update);
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setNight(night);
  }, [night]);

  if (failed) return null;
  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 block h-full w-full outline-none"
      role="img"
      aria-label="A small floating campsite with a tent, pine trees, a stream and a campfire"
    />
  );
}
