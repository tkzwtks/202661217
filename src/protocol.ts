export interface Dimensions {
  width: number;
  height: number;
  ratio: number;
  full: boolean;
}

type Discovery =
  | { type: 'find' }
  | { type: 'attach'; to: string; token: string }
  | { type: 'busy'; token: string }
  | ({ type: 'output'; id: string; busy: boolean } & Dimensions)
  | { type: 'gone'; id: string };

export type ToOutput =
  | { type: 'frame'; image: ImageBitmap; serial: number }
  | { type: 'clock'; hidden: boolean }
  | { type: 'ping' }
  | { type: 'bye' };

export type FromOutput =
  | ({ type: 'ready' | 'size' | 'pong' } & Dimensions)
  | { type: 'ack'; serial: number }
  | { type: 'tick' }
  | { type: 'fullscreenError' }
  | { type: 'bye' };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function hasDimensions(data: Record<string, unknown>) {
  return (
    Number.isFinite(data.width) &&
    Number.isFinite(data.height) &&
    Number.isFinite(data.ratio) &&
    typeof data.full === 'boolean'
  );
}

function discovery(data: unknown): data is Discovery {
  if (!isObject(data)) return false;
  switch (data.type) {
    case 'find':
      return true;
    case 'attach':
      return typeof data.to === 'string' && typeof data.token === 'string';
    case 'busy':
      return typeof data.token === 'string';
    case 'output':
      return typeof data.id === 'string' && typeof data.busy === 'boolean' && hasDimensions(data);
    case 'gone':
      return typeof data.id === 'string';
    default:
      return false;
  }
}

function toOutput(data: unknown): data is ToOutput {
  if (!isObject(data)) return false;
  switch (data.type) {
    case 'frame':
      return data.image instanceof ImageBitmap && Number.isInteger(data.serial);
    case 'clock':
      return typeof data.hidden === 'boolean';
    case 'ping':
    case 'bye':
      return true;
    default:
      return false;
  }
}

function fromOutput(data: unknown): data is FromOutput {
  if (!isObject(data)) return false;
  switch (data.type) {
    case 'ready':
    case 'size':
    case 'pong':
      return hasDimensions(data);
    case 'ack':
      return Number.isInteger(data.serial);
    case 'tick':
    case 'fullscreenError':
    case 'bye':
      return true;
    default:
      return false;
  }
}

// Validate structured clones at the boundary, before updating mixer or output state.
class Channel<Send, Receive> {
  private readonly channel: BroadcastChannel;
  onmessage?: (message: Receive) => void;
  onerror?: () => void;
  constructor(name: string, accept: (data: unknown) => data is Receive) {
    this.channel = new BroadcastChannel(name);
    this.channel.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (accept(data)) this.onmessage?.(data);
    };
    this.channel.onmessageerror = () => this.onerror?.();
  }
  postMessage(message: Send) {
    this.channel.postMessage(message);
  }
  close() {
    this.channel.close();
    this.onmessage = undefined;
  }
}
export function openLobby() {
  return new Channel<Discovery, Discovery>(
    'flux-v1:' + new URL('.', location.href).href,
    discovery,
  );
}
export function controllerFeed(token: string) {
  return new Channel<ToOutput, FromOutput>('flux-feed:' + token, fromOutput);
}
export function outputFeed(token: string) {
  return new Channel<FromOutput, ToOutput>('flux-feed:' + token, toOutput);
}
