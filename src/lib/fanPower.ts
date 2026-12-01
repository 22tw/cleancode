// Estimativa do consumo das fans e da bomba do water cooler (elas não têm sensor de consumo; só informam o giro).
//
// Como funciona:
// - A potência máxima de cada fan vem da etiqueta dela (por exemplo, "12V 0.20A" dá 12 × 0,20 = 2,4 W), quando a pessoa
//   informa a corrente no Airflow Control. Sem a etiqueta, vale uma faixa típica (fan de 1,5 a 3,6 W; bomba de 3 a 6 W).
// - O consumo de uma fan cai com o cubo da velocidade: a 50% do giro máximo, ela gasta perto de 1/8 do máximo. O giro
//   máximo de cada saída vem do teste das fans (calibração). Sem o teste, a conta usa a velocidade pedida, com uma faixa
//   mais larga, porque a fan nem sempre gira exatamente como foi pedido.
// - A quantidade de fans de cada saída (um hub ou um cabo em Y ligam várias numa saída só) vem do Airflow Control.
// - Mesmo com a etiqueta, a regra do cubo é aproximada; por isso, o resultado é sempre uma faixa (mais ou menos 20%).
import type { FanConfig, FanControlInfo } from './api';

export interface FanPower { lo: number; hi: number; count: number; label: boolean; calibrated: boolean }

const TYPICAL = { fan: [1.5, 3.6] as [number, number], pump: [3, 6] as [number, number] };

/** Consumo estimado de uma saída de fan (todas as fans dela), em watts. As fans da placa de vídeo ficam de fora, porque o
 *  consumo da placa de vídeo, medido pelo sensor dela, já inclui as fans dela. */
export function fanPower(fan: FanControlInfo, cfg?: FanConfig): FanPower | null {
  if (fan.kind === 'gpu') return null;
  const count = Math.max(1, Math.min(10, Math.round(cfg?.count || 1)));
  const amps = cfg?.amps && cfg.amps > 0 ? cfg.amps : 0;
  const [minW, maxW] = amps ? [12 * amps, 12 * amps] : cfg?.pump ? TYPICAL.pump : TYPICAL.fan;
  const calibrated = !!(cfg?.calib?.maxRpm && cfg.calib.maxRpm > 0);
  if (!fan.rpm) return { lo: 0, hi: 0, count, label: !!amps, calibrated }; // parada: não gasta
  const cube = (k: number) => Math.max(0.04, Math.min(1, k) ** 3); // a eletrônica da fan gasta um pouco mesmo devagar
  let fLo: number, fHi: number;
  if (calibrated) { const k = fan.rpm / cfg!.calib!.maxRpm!; fLo = fHi = cube(k); }
  else if (fan.pct !== undefined) { const k = fan.pct / 100; fLo = cube(k * 0.8); fHi = cube(k * 1.2); }
  else { fLo = 0.1; fHi = 1; }
  // com a etiqueta, a única incerteza é a regra do cubo (mais ou menos 20%)
  const lo = count * minW * fLo * (amps ? 0.8 : 1), hi = count * maxW * fHi * (amps ? 1.2 : 1);
  return { lo, hi, count, label: !!amps, calibrated };
}
