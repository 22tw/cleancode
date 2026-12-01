// Ritmo dos brilhos do fundo e do menu lateral.
// Essas animações se mexem devagar (cada volta leva de 6 a 21 segundos), mas o navegador desenha cada uma em todo quadro
// do monitor: 165 ou 240 vezes por segundo num monitor rápido. Como os brilhos ficam atrás dos cards com efeito de vidro
// (backdrop-filter), a placa de vídeo refazia o vidro em todo quadro também. Medido num monitor de 165 Hz, só os brilhos
// usavam cerca de 25% da placa de vídeo.
// Por isso, este código pausa essas animações e avança cada uma à mão, 20 vezes por segundo. Como o movimento é lento e
// suave, o olho não nota a diferença. Quando a janela perde o foco (você está usando outro programa), os brilhos param
// onde estão e voltam a andar quando você volta para o CleanCode.
import React from 'react';
import { paused } from './pause';

const NAMES = /^(glow-[a-d]|lobo-\d|side-(pulso|cor|borda)|nav-alert-glow)$/;
const STEP_MS = 50;

const ours = (a: Animation): a is CSSAnimation => typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation && NAMES.test(a.animationName);

export function useAmbientPace() {
  React.useEffect(() => {
    let last = performance.now();
    const tick = () => {
      const now = performance.now(), dt = Math.min(1000, now - last); last = now;
      const run = !paused() && document.hasFocus();
      for (const a of document.getAnimations()) {
        if (!ours(a)) continue;
        if (a.playState === 'running') a.pause();
        if (run) a.currentTime = (Number(a.currentTime) || 0) + dt;
      }
    };
    const iv = setInterval(tick, STEP_MS);
    tick();
    return () => { clearInterval(iv); for (const a of document.getAnimations()) if (ours(a)) a.play(); };
  }, []);
}
