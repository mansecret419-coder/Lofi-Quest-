export type LofiPoseKey =
  | 'hero'
  | 'pointing'
  | 'armsFolded'
  | 'avatar'
  | 'avatarHappy'
  | 'avatarHurt'
  | 'front'
  | 'side'
  | 'back'
  | 'celebrate'
  | 'hurt';

export const LOFI_UI_ASSET_URLS: Record<LofiPoseKey, string> = {
  hero: '/assets/lofi/front.png',
  pointing: '/assets/lofi/front.png',
  armsFolded: '/assets/lofi/side.png',
  front: '/assets/lofi/front.png',
  side: '/assets/lofi/side.png',
  back: '/assets/lofi/back.png',
  celebrate: '/assets/lofi/celebrate.png',
  hurt: '/assets/lofi/hurt.png',
  avatar: '/assets/lofi/avatar.png',
  avatarHappy: '/assets/lofi/avatar-happy.png',
  avatarHurt: '/assets/lofi/avatar-hurt.png',
};

export interface LofiFrameSpec {
  frameIndex: number;
  rawKey: string;
  textureKey: string;
  url: string;
}

export const LOFI_GAMEPLAY_FRAMES: LofiFrameSpec[] = [
  { frameIndex: 0, rawKey: 'lofi-raw-idle-0', textureKey: 'lofi-idle-0', url: '/assets/lofi/idle-0.png' },
  { frameIndex: 1, rawKey: 'lofi-raw-idle-1', textureKey: 'lofi-idle-1', url: '/assets/lofi/idle-1.png' },
  { frameIndex: 2, rawKey: 'lofi-raw-idle-2', textureKey: 'lofi-idle-2', url: '/assets/lofi/idle-2.png' },
  { frameIndex: 3, rawKey: 'lofi-raw-idle-3', textureKey: 'lofi-idle-3', url: '/assets/lofi/idle-3.png' },
  { frameIndex: 4, rawKey: 'lofi-raw-run-0', textureKey: 'lofi-run-0', url: '/assets/lofi/run-0.png' },
  { frameIndex: 5, rawKey: 'lofi-raw-run-1', textureKey: 'lofi-run-1', url: '/assets/lofi/run-1.png' },
  { frameIndex: 6, rawKey: 'lofi-raw-run-2', textureKey: 'lofi-run-2', url: '/assets/lofi/run-2.png' },
  { frameIndex: 7, rawKey: 'lofi-raw-run-3', textureKey: 'lofi-run-3', url: '/assets/lofi/run-3.png' },
  { frameIndex: 8, rawKey: 'lofi-raw-jump-0', textureKey: 'lofi-jump-0', url: '/assets/lofi/jump-0.png' },
  { frameIndex: 9, rawKey: 'lofi-raw-jump-1', textureKey: 'lofi-jump-1', url: '/assets/lofi/jump-1.png' },
  { frameIndex: 10, rawKey: 'lofi-raw-jump-2', textureKey: 'lofi-jump-2', url: '/assets/lofi/jump-2.png' },
  { frameIndex: 11, rawKey: 'lofi-raw-fall-0', textureKey: 'lofi-fall-0', url: '/assets/lofi/fall-0.png' },
  { frameIndex: 12, rawKey: 'lofi-raw-fall-1', textureKey: 'lofi-fall-1', url: '/assets/lofi/fall-1.png' },
  { frameIndex: 13, rawKey: 'lofi-raw-land', textureKey: 'lofi-land', url: '/assets/lofi/land.png' },
  { frameIndex: 14, rawKey: 'lofi-raw-hurt', textureKey: 'lofi-hurt', url: '/assets/lofi/hurt.png' },
  { frameIndex: 15, rawKey: 'lofi-raw-celebrate', textureKey: 'lofi-celebrate', url: '/assets/lofi/celebrate.png' },
];

export type LofiAnimationKey =
  | 'lofi-idle'
  | 'lofi-run'
  | 'lofi-jump'
  | 'lofi-fall'
  | 'lofi-land'
  | 'lofi-hurt'
  | 'lofi-celebrate';

export interface LofiAnimationSpec {
  key: LofiAnimationKey;
  frames: number[];
  frameRate: number;
  repeat: number;
}

export const LOFI_SPRITESHEET_KEY = 'lofi-sheet';
export const LOFI_FRAME_SIZE = 200;
export const LOFI_SHEET_COLS = 4;
export const LOFI_SHEET_ROWS = 4;

export const LOFI_ANIMATIONS: LofiAnimationSpec[] = [
  { key: 'lofi-idle', frames: [0, 1, 2, 3], frameRate: 6, repeat: -1 },
  { key: 'lofi-run', frames: [4, 5, 6, 7], frameRate: 11, repeat: -1 },
  { key: 'lofi-jump', frames: [8, 9, 10], frameRate: 12, repeat: 0 },
  { key: 'lofi-fall', frames: [11, 12], frameRate: 8, repeat: -1 },
  { key: 'lofi-land', frames: [13], frameRate: 10, repeat: 0 },
  { key: 'lofi-hurt', frames: [14], frameRate: 10, repeat: 0 },
  { key: 'lofi-celebrate', frames: [15], frameRate: 10, repeat: 0 },
];

export const CLASSIC_SCARF_COLOR = '#1b64b8';

const MAX_RECOLOR_CACHE_ENTRIES = 64;
const imageLoadCache = new Map<string, Promise<HTMLImageElement>>();
const recoloredDataUrlCache = new Map<string, string>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean,
    16
  );
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function loadLofiImage(url: string): Promise<HTMLImageElement> {
  const existing = imageLoadCache.get(url);
  if (existing) return existing;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      imageLoadCache.delete(url);
      reject(err);
    };
    img.src = url;
  });
  imageLoadCache.set(url, promise);
  return promise;
}

/**
 * Draws a Lofi sprite onto the target 2D context, optionally recoloring ONLY the scarf/cape
 * while leaving face, ears, white fur, hands, and feet completely untouched.
 */
export function drawRecoloredLofiToCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  targetCtx: CanvasRenderingContext2D,
  targetHex: string,
  options?: { isAvatar?: boolean }
): void {
  const w = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const h = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
  if (!w || !h) return;

  targetCtx.clearRect(0, 0, w, h);
  targetCtx.drawImage(source, 0, 0, w, h);

  if (targetHex.toLowerCase() === CLASSIC_SCARF_COLOR) {
    return;
  }

  const imgData = targetCtx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const total = w * h;
  const visited = new Uint8Array(total);
  const mask = new Uint8Array(total);

  const isSeed = (p: number): boolean => {
    const i = p * 4;
    if (d[i + 3] < 40) return false;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    return b >= 122 && r <= 48 && g <= 116 && b - r >= 78 && g / b <= 0.6;
  };

  const isScarfBody = (p: number): boolean => {
    const i = p * 4;
    if (d[i + 3] < 35) return false;
    const py = Math.floor(p / w);
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const minB = py >= h * 0.5 ? 72 : 95;
    return b >= minB && r <= 54 && g <= 124 && b - r >= 54 && g / b <= 0.62;
  };

  const isScarfShadowEdge = (p: number): boolean => {
    const i = p * 4;
    if (d[i + 3] < 35) return false;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    return b >= 66 && r <= 48 && g <= 116 && b - r >= 38 && g / b <= 0.61;
  };

  const isAvatar = Boolean(options?.isAvatar);

  // Connected seed components restricted to the scarf/cape collar region so hands/feet shadows never seed
  for (let p = 0; p < total; p++) {
    if (visited[p] || !isSeed(p)) continue;
    const comp: number[] = [];
    const q: number[] = [p];
    visited[p] = 1;
    let head = 0;
    let minPy = h;
    while (head < q.length) {
      const cur = q[head++];
      comp.push(cur);
      const cx = cur % w;
      const cy = Math.floor(cur / w);
      if (cy < minPy) minPy = cy;

      if (cx > 0 && !visited[cur - 1] && isSeed(cur - 1)) {
        visited[cur - 1] = 1;
        q.push(cur - 1);
      }
      if (cx < w - 1 && !visited[cur + 1] && isSeed(cur + 1)) {
        visited[cur + 1] = 1;
        q.push(cur + 1);
      }
      if (cy > 0 && !visited[cur - w] && isSeed(cur - w)) {
        visited[cur - w] = 1;
        q.push(cur - w);
      }
      if (cy < h - 1 && !visited[cur + w] && isSeed(cur + w)) {
        visited[cur + w] = 1;
        q.push(cur + w);
      }
    }

    const validComponent = isAvatar
      ? comp.length >= 10 && minPy >= h * 0.84
      : comp.length >= 140 && minPy <= h * 0.6;

    if (validComponent) {
      for (const k of comp) mask[k] = 1;
    }
  }

  // BFS-expand through bright royal-blue scarf body without crossing dark navy outline walls
  const queue: number[] = [];
  for (let p = 0; p < total; p++) {
    if (mask[p]) queue.push(p);
  }
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = Math.floor(cur / w);
    const tryAdd = (np: number) => {
      if (!mask[np] && isScarfBody(np)) {
        mask[np] = 1;
        queue.push(np);
      }
    };
    if (cx > 0) tryAdd(cur - 1);
    if (cx < w - 1) tryAdd(cur + 1);
    if (cy > 0) tryAdd(cur - w);
    if (cy < h - 1) tryAdd(cur + w);
  }

  // 2px local edge polish for dark folds directly bordering the verified scarf interior
  for (let pass = 0; pass < 2; pass++) {
    const edgeAdd: number[] = [];
    for (let p = 0; p < total; p++) {
      if (mask[p] || !isScarfShadowEdge(p)) continue;
      const py = Math.floor(p / w);
      if (isAvatar && py < h * 0.84) continue;
      const cx = p % w;
      if (
        (cx > 0 && mask[p - 1]) ||
        (cx < w - 1 && mask[p + 1]) ||
        (py > 0 && mask[p - w]) ||
        (py < h - 1 && mask[p + w])
      ) {
        edgeAdd.push(p);
      }
    }
    for (const p of edgeAdd) mask[p] = 1;
  }

  const [tr, tg, tb] = hexToRgb(targetHex);
  for (let p = 0; p < total; p++) {
    if (!mask[p]) continue;
    const i = p * 4;
    const lum = (0.2 * d[i] + 0.5 * d[i + 1] + 0.85 * d[i + 2]) / 195;
    const shade = Math.max(0.28, Math.min(1.32, lum));
    d[i] = Math.min(255, Math.round(tr * shade));
    d[i + 1] = Math.min(255, Math.round(tg * shade));
    d[i + 2] = Math.min(255, Math.round(tb * shade));
  }

  targetCtx.putImageData(imgData, 0, 0);
}

export async function getRecoloredLofiDataUrl(
  pose: LofiPoseKey,
  targetHex: string
): Promise<string> {
  const url = LOFI_UI_ASSET_URLS[pose];
  if (targetHex.toLowerCase() === CLASSIC_SCARF_COLOR) {
    return url;
  }
  const cacheKey = `${pose}:${targetHex.toLowerCase()}`;
  const cached = recoloredDataUrlCache.get(cacheKey);
  if (cached) return cached;

  const img = await loadLofiImage(url);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return url;

  const isAvatar = pose === 'avatar' || pose === 'avatarHappy' || pose === 'avatarHurt';
  drawRecoloredLofiToCanvas(img, ctx, targetHex, { isAvatar });
  const dataUrl = canvas.toDataURL('image/png');
  if (recoloredDataUrlCache.size >= MAX_RECOLOR_CACHE_ENTRIES) {
    const oldestKey = recoloredDataUrlCache.keys().next().value;
    if (oldestKey !== undefined) {
      recoloredDataUrlCache.delete(oldestKey);
    }
  }
  recoloredDataUrlCache.set(cacheKey, dataUrl);
  return dataUrl;
}
