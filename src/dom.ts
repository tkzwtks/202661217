export type Context = CanvasRenderingContext2D;

export function canvas() {
  return document.createElement('canvas');
}

export function context2d(surface: HTMLCanvasElement, alpha = true): Context {
  const ctx = surface.getContext('2d', { alpha });
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  return ctx;
}
