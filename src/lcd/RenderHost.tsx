// Janela escondida (#lcd-render) que toca o projeto salvo (as telas em rotação, com as transições e as animações)
// e manda cada quadro para a tela da bomba. Ela desenha cerca de 30 vezes por segundo. O processo principal guarda só o
// quadro mais recente e envia quando a bomba confirma o anterior (a Ryujin III recebe uns 5 ou 6 quadros por segundo).
import React, { useEffect, useRef } from 'react';
import { cc } from '../lib/api';
import { Project, normalize, templates, fitProject } from './model';
import { drawProject, drawScene, blitRotated, deviceSize } from './render';
import { sceneDuration } from './model';
import { sensors } from './sensors';
import { loadProjectFonts } from './fonts';

export default function RenderHost() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let project: Project = templates()[0].make();
    let alive = true;
    let t0 = performance.now();
    const off = document.createElement('canvas');
    const release = sensors.use();
    const load = (raw: unknown) => { const p = normalize(raw); if (p) { project = p; loadProjectFonts(p); sensors.setRate(p.sensorRate || 1000); } };
    cc.lcdGetLayout().then(load);
    const unsub = cc.onLcdLayout(load);
    // tela em edição: a bomba mostra só essa tela, com as animações dela repetindo
    let focus: string | null = null;
    cc.lcdGetFocus().then((f) => { focus = f; });
    const unsubFocus = cc.onLcdFocus((f) => { if (f === focus) return; focus = f; t0 = performance.now(); });
    let dev = { w: 320, h: 240 };
    const refreshDevice = () => cc.lcdStatus().then((s) => { if (s.device?.width) dev = { w: s.device.width, h: s.device.height }; }).catch(() => {});
    refreshDevice();
    const devTimer = setInterval(refreshDevice, 15000);
    const loop = () => {
      if (!alive) return;
      const started = performance.now();
      const target = project.rotate % 180 ? { w: dev.h, h: dev.w } : dev;
      const p = fitProject(project, target.w, target.h);
      if (off.width !== p.width || off.height !== p.height) { off.width = p.width; off.height = p.height; }
      const octx = off.getContext('2d')!;
      const ms = performance.now() - t0;
      const sc = focus ? p.scenes.find((x) => x.id === focus) : undefined;
      if (sc) drawScene(octx, p, sc, (ms / 1000) % sceneDuration(p, sc), ms);
      else drawProject(octx, p, ms);
      const out = ref.current!;
      const size = deviceSize(p);
      if (out.width !== size.w || out.height !== size.h) { out.width = size.w; out.height = size.h; }
      const ctx = out.getContext('2d', { willReadFrequently: true })!;
      blitRotated(ctx, off, p);
      const img = ctx.getImageData(0, 0, size.w, size.h);
      cc.lcdFrame(size.w, size.h, new Uint8Array(img.data.buffer));
      // uns 30 quadros por segundo: a Ryujin III recebe isso pelo envio direto (ver Fast no cc-lcd); com a biblioteca da
      // ASUS, que aceita uns 6, o processo principal descarta os quadros que sobram e manda sempre o mais recente
      setTimeout(loop, Math.max(5, 33 - (performance.now() - started)));
    };
    // espera as fontes carregarem, para o primeiro quadro não sair com a fonte padrão
    document.fonts.ready.then(loop);
    return () => { alive = false; release(); unsub(); unsubFocus(); clearInterval(devTimer); };
  }, []);
  return <canvas ref={ref} width={320} height={240} />;
}
