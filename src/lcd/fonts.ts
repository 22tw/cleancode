// Fontes da tela da bomba.
// - Fontes do Windows: a lista vem do Chromium (queryLocalFonts). Se ela não estiver disponível, vem do registro do
//   Windows, pelo processo principal. O canvas desenha qualquer fonte instalada só pelo nome da família.
// - Fontes importadas (.ttf, .otf, .woff, .woff2): o arquivo fica nas mídias do projeto, e a fonte é registrada com
//   FontFace no editor e na janela que envia os quadros. O nome da família começa com "ccf-" e vem do id do arquivo.
import { cc } from '../lib/api';
import type { Project } from './model';

export interface ProjectFont { id: string; family: string; name: string }

let systemList: Promise<string[]> | null = null;
/** Famílias das fontes instaladas, em ordem alfabética e sem repetir. */
export function systemFonts(): Promise<string[]> {
  if (!systemList) {
    systemList = (async () => {
      // as duas listas juntas: a do Chromium só responde com a janela visível, e a do registro não traz as fontes
      // instaladas por programas que registram a fonte de outro jeito
      const fams = new Set<string>(await cc.lcdFonts().catch(() => [] as string[]));
      const q = (window as any).queryLocalFonts;
      if (q) {
        try {
          const list: { family: string }[] = await q.call(window);
          for (const f of list) if (f.family && !f.family.startsWith('@')) fams.add(f.family);
        } catch { /* sem a lista do Chromium: fica a do registro */ }
      }
      return [...fams].sort((a, b) => a.localeCompare(b));
    })();
  }
  return systemList;
}

export const familyFor = (mediaId: string) => 'ccf-' + mediaId.replace(/\.[^.]+$/, '');
const loaded = new Map<string, Promise<boolean>>();
/** Registra uma fonte importada (uma vez por arquivo). */
export function loadFont(mediaId: string): Promise<boolean> {
  let p = loaded.get(mediaId);
  if (!p) {
    p = cc.lcdMedia(mediaId).then(async (data) => {
      if (!data) return false;
      const face = new FontFace(familyFor(mediaId), data);
      await face.load();
      document.fonts.add(face);
      return true;
    }).catch(() => false);
    loaded.set(mediaId, p);
  }
  return p;
}
/** Registra todas as fontes importadas do projeto. */
export function loadProjectFonts(p: Project) {
  return Promise.all((p.fonts || []).map((f) => loadFont(f.id)));
}
/** Nome que aparece para a pessoa: o nome da fonte importada ou a própria família. */
export function fontLabel(p: Project, family: string) {
  return p.fonts?.find((f) => f.family === family)?.name || family.replace(/ Variable$/, '');
}
