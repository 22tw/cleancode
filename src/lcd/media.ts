// Imagens e GIFs da tela da bomba. Os arquivos ficam na pasta de dados do app (lcd/media) e são lidos pelo id.
// GIF, WEBP e APNG animados são decodificados quadro a quadro com o ImageDecoder do Chromium, que informa a duração de cada quadro.
import { cc } from '../lib/api';

export interface Media { frames: ImageBitmap[]; delays: number[]; total: number; width: number; height: number }

const MAX_SIDE = 640;     // a tela tem 320 x 240: quadros maiores só gastam memória
const MAX_FRAMES = 900;
const cache = new Map<string, Promise<Media | null>>();
const ready = new Map<string, Media>();

const mime = (id: string) => {
  const ext = id.split('.').pop()!.toLowerCase();
  return ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'apng' ? 'image/apng' : `image/${ext}`;
};
function fitSize(w: number, h: number) {
  const s = Math.min(1, MAX_SIDE / Math.max(w, h));
  return { resizeWidth: Math.max(1, Math.round(w * s)), resizeHeight: Math.max(1, Math.round(h * s)), resizeQuality: 'high' as const };
}

async function decode(id: string, data: ArrayBuffer): Promise<Media | null> {
  const type = mime(id);
  const Decoder = (window as any).ImageDecoder;
  if (Decoder && /gif|webp|apng|png/.test(type)) {
    try {
      const dec = new Decoder({ data, type });
      await dec.tracks.ready;
      const count = Math.min(dec.tracks.selectedTrack?.frameCount || 1, MAX_FRAMES);
      const frames: ImageBitmap[] = [], delays: number[] = [];
      let width = 0, height = 0;
      for (let i = 0; i < count; i++) {
        const { image } = await dec.decode({ frameIndex: i });
        width = image.displayWidth; height = image.displayHeight;
        frames.push(await createImageBitmap(image, fitSize(width, height)));
        // duração em microssegundos; GIFs com 0 ou 10 ms tocam a 100 ms nos navegadores, então seguimos a mesma regra
        const d = (image.duration || 0) / 1000;
        delays.push(d <= 10 ? 100 : d);
        image.close();
      }
      dec.close();
      return { frames, delays, total: delays.reduce((a, b) => a + b, 0), width, height };
    } catch { /* cai para a leitura de imagem parada */ }
  }
  try {
    const bmp = await createImageBitmap(new Blob([data], { type }));
    const small = await createImageBitmap(bmp, fitSize(bmp.width, bmp.height));
    const m = { frames: [small], delays: [0], total: 0, width: bmp.width, height: bmp.height };
    bmp.close();
    return m;
  } catch { return null; }
}

export function loadMedia(id: string): Promise<Media | null> {
  if (!id) return Promise.resolve(null);
  let p = cache.get(id);
  if (!p) {
    p = cc.lcdMedia(id).then((data) => (data ? decode(id, data) : null)).then((m) => { if (m) ready.set(id, m); return m; });
    cache.set(id, p);
  }
  return p;
}
/** A mídia já carregada (ou undefined enquanto carrega; o carregamento começa na primeira chamada). */
export function mediaNow(id: string): Media | undefined {
  if (!id) return undefined;
  if (!cache.has(id)) loadMedia(id);
  return ready.get(id);
}
/** Quadro da animação no instante t (em milissegundos), com a velocidade escolhida. */
export function frameAt(m: Media, t: number, speed = 1): ImageBitmap {
  if (m.frames.length === 1 || !m.total) return m.frames[0];
  let x = (t * speed) % m.total;
  for (let i = 0; i < m.frames.length; i++) { x -= m.delays[i]; if (x < 0) return m.frames[i]; }
  return m.frames[m.frames.length - 1];
}
