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
  if (d < (document.hasFocus() ? min : 33)) return 0;
  gate.t = now;
  return Math.min(0.1, d / 1000);
}
