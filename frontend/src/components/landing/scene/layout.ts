import { ARC_NARROW, ARC_WIDE, type Arc } from "./sky";

// Matches Tailwind's `md` breakpoint so the scene and the page switch layout together.
export const NARROW_PX = 768;

export interface SceneLayout {
  narrow: boolean;
  /** Camera distance from the island. */
  distance: number;
  /**
   * Shift of the rendered view, in pixels, for camera.setViewOffset. Moving
   * the view (not the orbit target) keeps the island from swinging as it turns.
   */
  offsetX: number;
  offsetY: number;
  pixelRatioCap: number;
  shadowMapSize: number;
  arc: Arc;
}

export function sceneLayout(width: number, height: number): SceneLayout {
  const narrow = width < NARROW_PX;
  return narrow
    ? { narrow, distance: 44, offsetX: 0, offsetY: -height * 0.17, pixelRatioCap: 1.5, shadowMapSize: 1024, arc: ARC_NARROW }
    : { narrow, distance: 31, offsetX: -width * 0.19, offsetY: 0, pixelRatioCap: 2, shadowMapSize: 2048, arc: ARC_WIDE };
}
