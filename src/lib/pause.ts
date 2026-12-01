// Animações pausadas: a janela está escondida ou o widget da bandeja está aberto por cima dela. Com o widget aberto, a
// janela principal fica atrás dele; desenhar as placas 3D e as ventoinhas nas duas janelas ao mesmo tempo deixava a
// abertura do widget travada. O processo principal marca data-paused="1" na janela enquanto o widget fica aberto.
export const paused = () => document.hidden || document.documentElement.dataset.paused === '1';
/**
 * Limita um desenho animado, para ele não rodar em todos os quadros de um monitor rápido. Em monitores de 144 Hz ou mais,
 * cada quadro tem só 4 a 7 milissegundos; desenhar as placas e as ventoinhas em todos eles deixava a rolagem travada.
 * O intervalo mínimo é de 11,5 ms. Assim, o desenho fica sempre em 60 quadros por segundo ou mais: 60 num monitor de
 * 60 Hz ou de 120 Hz, 72 num de 144 Hz, 82 num de 165 Hz e 80 num de 240 Hz. Antes, o mínimo era 15,5 ms, e um monitor
 * de 144 Hz desenhava a cada três quadros, só 48 vezes por segundo.
 * Quando a janela não está em foco (você está usando outro programa), o intervalo mínimo sobe para 33 ms, ou seja, 30
 * quadros por segundo. A tela continua se mexendo, mas a placa de vídeo trabalha bem menos.
 * Quem passa `min` usa um intervalo mínimo maior com a janela em foco (o 3D usa 16 ms, cerca de 60 quadros por segundo).
 * Devolve o tempo desde o último desenho, em segundos, ou 0 quando ainda não é hora de desenhar. Quem gira alguma coisa
 * deve usar esse tempo (e não o de cada quadro do monitor) para calcular o giro; senão, entre dois desenhos, as pás andam
 * demais e o olho vê o efeito da roda de carroça (as pás paradas ou andando para trás).
 */
export function due(gate: { t: number }, now: number, min = 11.5): number {
  const d = now - gate.t;
  if (d < (document.hasFocus() ? min : Math.max(min, 33))) return 0;
  gate.t = now;
  return Math.min(0.1, d / 1000);
}

/** true no widget da bandeja (janela #panel). */
export const IN_PANEL = typeof location !== 'undefined' && location.hash === '#panel';
// fila dos desenhos do widget: todos desenham no mesmo quadro, e a tela é montada uma vez por rodada
const panelQueue = new Set<FrameRequestCallback>();
// quem roda em toda rodada enquanto estiver inscrito (o ritmo das animações de CSS, em lib/ambient.ts)
const panelEvery = new Set<(now: number) => void>();
let panelTimer = 0;
function panelKick() { if (!panelTimer) panelTimer = window.setTimeout(() => requestAnimationFrame(panelFlush), 26); }
function panelFlush(now: number) {
  panelTimer = 0;
  const q = [...panelQueue]; panelQueue.clear();
  for (const f of panelEvery) f(now);
  for (const cb of q) cb(now);
  if (panelEvery.size) panelKick();
}
/** No widget: chama `fn` em toda rodada de desenho, junto com as ventoinhas e a placa. Devolve a função que cancela. */
export function onPanelFrame(fn: (now: number) => void) { panelEvery.add(fn); panelKick(); return () => { panelEvery.delete(fn); }; }
/**
 * Pede o próximo quadro de um desenho animado. No widget, os desenhos rodam a cerca de 30 quadros por segundo e todos
 * no mesmo quadro: a rodada espera 26 ms, pede um quadro ao navegador e chama todos os desenhos juntos. Assim, o
 * navegador não acorda o widget em todo quadro do monitor (240 vezes por segundo num monitor de 240 Hz), e a tela é
 * montada uma vez por rodada, e não uma vez para cada ventoinha. As ventoinhas e a bomba do widget são pequenas, e 30
 * quadros bastam; com elas a 80 quadros por segundo, o widget ocupava mais da metade da placa de vídeo. Fora do widget,
 * o pedido é o normal. Use junto com `due(gate, now, frameMin())`.
 */
export function nextFrame(h: { raf: number; wait: number; cb?: FrameRequestCallback }, cb: FrameRequestCallback) {
  if (!IN_PANEL) { h.raf = requestAnimationFrame(cb); return; }
  h.cb = cb; panelQueue.add(cb);
  panelKick();
}
/** Cancela o quadro pedido por `nextFrame`. */
export function cancelFrame(h: { raf: number; wait: number; cb?: FrameRequestCallback }) { cancelAnimationFrame(h.raf); clearTimeout(h.wait); if (h.cb) panelQueue.delete(h.cb); }
/** Intervalo mínimo entre dois desenhos: no widget, 24 ms (com o `nextFrame`, dá cerca de 30 quadros por segundo). */
export const frameMin = (min = 11.5) => (IN_PANEL ? 24 : min);
/**
 * Pede um quadro daqui a `ms` milissegundos. Os desenhos de 30 quadros por segundo da janela principal (o 3D do hardware,
 * os discos) usam isso para não acordar em todo quadro do monitor: num monitor de 240 Hz, o laço acordava 240 vezes
 * por segundo só para descobrir que ainda não era hora de desenhar.
 */
export function frameAfter(h: { raf: number; wait: number }, cb: FrameRequestCallback, ms: number) {
  clearTimeout(h.wait);
  if (ms <= 4) { h.raf = requestAnimationFrame(cb); return; }
  h.wait = window.setTimeout(() => { h.raf = requestAnimationFrame(cb); }, ms);
}
