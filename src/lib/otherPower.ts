// Estimativa do consumo das peças que não têm sensor de consumo: a placa-mãe, os pentes de memória, os discos, as fans e
// a bomba do water cooler. Também estima a perda da fonte, que tira da tomada um pouco mais do que entrega às peças.
//
// Como funciona:
// - Cada tipo de peça tem uma faixa típica de consumo (em watts), multiplicada pela quantidade encontrada no computador.
// - As fans do Airflow Control usam a conta de lib/fanPower.ts (giro de agora, quantidade e etiqueta de cada saída).
// - Uma fonte boa entrega de 87% a 92% do que tira da tomada; o resto vira calor dentro da fonte.
// - Os totais do app (o consumo de agora, o gráfico, o widget e o gasto de cada dia) usam o meio de cada faixa. O card
//   "Outras peças" do Monitor de hardware mostra as faixas inteiras.
// Este arquivo é usado pela tela e pelo processo principal (electron/otherPower.ts), para os dois lados darem o mesmo número.
import type { FanConfig, FanControlInfo } from './api';
import { fanPower } from './fanPower';

/** Faixas de consumo típicas de cada tipo de peça, em watts. */
export const TYPICAL = { board: [15, 35], dimm: [2, 5], nvme: [2, 8], ssd: [1, 4], hdd: [4, 9], fan: [0.5, 3], pump: [4, 12] } as const;
/** Quanto da energia da tomada a fonte entrega às peças (de 87% a 92%). */
export const PSU_EFF = [0.87, 0.92] as const;

export interface OtherInput {
  dimms: number; nvme: number; ssd: number; hdd: number;
  /** fans e bombas lidas pelos sensores (usadas quando o Airflow Control não informa as saídas) */
  fans: number; pumps: number;
  /** saídas do Airflow Control com a estimativa de cada uma */
  outs?: { name: string; pump?: boolean; count: number; lo: number; hi: number }[];
}
/** Uma linha da estimativa: `lo` e `hi` já são o total da linha (a quantidade vezes a faixa). */
export interface OtherRow { kind: 'board' | 'dimm' | 'nvme' | 'ssd' | 'hdd' | 'fan' | 'pump' | 'out'; name?: string; pump?: boolean; n: number; lo: number; hi: number }

export function otherRows(i: OtherInput): OtherRow[] {
  const row = (kind: OtherRow['kind'], n: number, r: readonly [number, number]): OtherRow => ({ kind, n, lo: n * r[0], hi: n * r[1] });
  const rows: OtherRow[] = [row('board', 1, TYPICAL.board), row('dimm', i.dimms, TYPICAL.dimm), row('nvme', i.nvme, TYPICAL.nvme), row('ssd', i.ssd, TYPICAL.ssd), row('hdd', i.hdd, TYPICAL.hdd)];
  if (i.outs?.length) rows.push(...i.outs.map((o) => ({ kind: 'out' as const, name: o.name, pump: o.pump, n: o.count, lo: o.lo, hi: o.hi })));
  else rows.push(row('fan', i.fans - i.pumps, TYPICAL.fan), row('pump', i.pumps, TYPICAL.pump));
  return rows.filter((r) => r.n > 0);
}

/** Soma das linhas: a faixa inteira (lo e hi) e o meio dela. */
export function otherRange(rows: OtherRow[]) {
  const lo = rows.reduce((a, r) => a + r.lo, 0), hi = rows.reduce((a, r) => a + r.hi, 0);
  return { lo, hi, mid: (lo + hi) / 2 };
}

/** Perda da fonte, em faixa, para o consumo das peças (medido mais estimado). */
export const lossRange = (measured: number, lo: number, hi: number) => ({ lo: (measured + lo) * (1 / PSU_EFF[1] - 1), hi: (measured + hi) * (1 / PSU_EFF[0] - 1) });

/** Total na tomada com o meio de cada faixa: o medido pelos sensores, as outras peças e a perda da fonte. */
export function wallEstimate(measured: number, rows: OtherRow[]) {
  const others = otherRange(rows).mid;
  const eff = (PSU_EFF[0] + PSU_EFF[1]) / 2;
  const loss = (measured + others) * (1 / eff - 1);
  return { total: measured + others + loss, others, loss };
}

/** As saídas do Airflow Control que estão girando, com a estimativa de cada uma (as da placa de vídeo ficam de fora). */
export function fanOuts(controls: FanControlInfo[] | undefined, cfg: Record<string, FanConfig> | undefined) {
  return (controls || []).flatMap((f) => {
    const c = cfg?.[f.id], p = fanPower(f, c);
    return p && f.rpm ? [{ name: c?.label || f.name, pump: !!c?.pump, count: p.count, lo: p.lo, hi: p.hi }] : [];
  });
}

/** Quantas fans e bombas os sensores mostram girando (o nome da bomba tem "pump", "bomba" ou "AIO"). */
export function countFans(fans: { name: string; rpm: number }[] | undefined) {
  const on = (fans || []).filter((f) => f.rpm > 0);
  return { fans: on.length, pumps: on.filter((f) => /pump|bomba|aio/i.test(f.name)).length };
}
