export type Context = CanvasRenderingContext2D;

export function $(selector: string): HTMLElement;
export function $<T extends Element>(selector: string, type: new () => T): T;
export function $(selector: string, type: new () => Element = HTMLElement): Element {
  const node = document.querySelector(selector);
  if (!(node instanceof type)) throw new Error('Missing or unexpected element: ' + selector);
  return node;
}

export function child<K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K) {
  const element = parent.querySelector(tag);
  if (!element) throw new Error('Missing child: ' + tag);
  return element;
}

export function canvas() {
  return document.createElement('canvas');
}

export function context2d(surface: HTMLCanvasElement, alpha = true): Context {
  const ctx = surface.getContext('2d', { alpha });
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  return ctx;
}
