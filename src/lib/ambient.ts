// Ritmo das animações que se repetem sem parar (brilhos do fundo e do menu lateral, o brilho que "respira", o giro lento).
// Essas animações se mexem devagar (cada volta leva de 2 a 21 segundos), mas o navegador desenha cada uma em todo quadro
// do monitor: 165 ou 240 vezes por segundo num monitor rápido. Como os brilhos ficam atrás dos cards com efeito de vidro
// (backdrop-filter), a placa de vídeo refazia o vidro em todo quadro também. Medido num monitor de 165 Hz, só os brilhos
// usavam cerca de 25% da placa de vídeo. No widget, que é uma janela transparente, o brilho e o giro do topo usavam 40% de
// um núcleo no processo da placa de vídeo e 27% no da janela, num monitor de 240 Hz.
// Por isso, este código pausa essas animações e avança cada uma à mão: os brilhos do fundo 20 vezes por segundo e as
// outras 30 vezes por segundo. Como o movimento é lento e suave, o olho não nota a diferença. Quando a janela perde o foco
// (você está usando outro programa), as animações param onde estão e voltam a andar quando você volta para o CleanCode.
// Animações curtas, como o ícone de carregando (1 segundo por volta), continuam com o navegador.
import React from 'react';
import { paused, IN_PANEL, onPanelFrame } from './pause';

const GLOWS = /^(glow-[a-d]|lobo-\d|side-(pulso|cor|borda)|nav-alert-glow)$/;
const MIN_LOOP_MS = 2000;

const isCss = (a: Animation): a is CSSAnimation => typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation;
const glow = (a: Animation) => isCss(a) && GLOWS.test(a.animationName);
const loop = (a: Animation) => {
  if (!isCss(a) || GLOWS.test(a.animationName)) return false;
  const t = a.effect?.getTiming();
  if (t?.iterations !== Infinity) return false;
  // voltas curtas (como o ícone de carregando) ficam com o navegador, a não ser que o elemento peça o ritmo (paced-anim)
  // ou seja o brilho dos blocos de carregando (shimmer), que pode ficar na tela enquanto um dado não chega
  const el = (a.effect as KeyframeEffect | null)?.target as Element | null;
  return Number(t.duration) >= MIN_LOOP_MS || a.animationName === 'shimmer' || !!el?.classList?.contains('paced-anim');
};

/** Pausa as animações escolhidas e avança cada uma à mão a cada `ms` milissegundos, só com a janela em foco. */
function pace(ours: (a: Animation) => boolean, ms: number) {
  let last = performance.now(), scanned = 0;
  const tick = () => {
    const now = performance.now(), dt = Math.min(1000, now - last); last = now;
    const run = !paused() && document.hasFocus();
    // parado (janela fora de foco ou escondida), só confere 4 vezes por segundo se apareceu uma animação nova para pausar
    if (!run && now - scanned < 250) return;
    scanned = now;
    for (const a of document.getAnimations()) {
      if (!ours(a)) continue;
      if (a.playState === 'running') a.pause();
      if (run) a.currentTime = (Number(a.currentTime) || 0) + dt;
    }
  };
  // no widget, o passo acontece na mesma rodada dos desenhos das ventoinhas e da placa (ver onPanelFrame em lib/pause.ts):
  // assim, a tela é montada uma vez por rodada, e não uma vez para os desenhos e outra para as animações
  const off = IN_PANEL ? onPanelFrame(tick) : (() => { const iv = setInterval(tick, ms); return () => clearInterval(iv); })();
  tick();
  return () => { off(); for (const a of document.getAnimations()) if (ours(a)) a.play(); };
}

export function useAmbientPace() {
  React.useEffect(() => {
    // no widget, um passo só, em toda rodada de desenho; na janela principal, os brilhos a 20 e o resto a 30 por segundo
    if (IN_PANEL) return pace((x) => glow(x) || loop(x), 33);
    const a = pace(glow, 50), b = pace(loop, 33);
    return () => { a(); b(); };
  }, []);
}
