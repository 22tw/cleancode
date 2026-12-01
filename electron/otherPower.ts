// Estimativa do consumo das peças sem sensor (placa-mãe, memórias, discos, fans e bomba) e da perda da fonte, no processo
// principal. A conta fica em src/lib/otherPower.ts, a mesma que a tela usa.
//
// Por que fica aqui: o consumo total aparece no widget, no Monitor de hardware e no gasto de cada dia (energy.ts), que é
// contado mesmo com o app só na bandeja. Assim, todos usam o mesmo total.
//
// Custo: a quantidade de pentes de memória e de discos é lida a cada 10 minutos, e o estado das fans do Airflow Control a
// cada 10 segundos, só quando alguém pede o total. Entre uma leitura e outra, a conta usa os valores guardados.
import type { FanConfig, FanControlInfo } from '../src/lib/api';
import { otherRows, fanOuts, countFans, wallEstimate, type OtherRow } from '../src/lib/otherPower';

interface Sources {
  info: () => Promise<{ memory?: { modules?: { formFactor?: string }[] }; board?: { chassis?: string } } | null>;
  disks: () => Promise<{ bus?: string; media?: string }[]>;
  fanState?: () => Promise<{ controls?: FanControlInfo[] } | null>;
  fanCfg: () => Record<string, FanConfig> | undefined;
}
let src: Sources | null = null;
let parts: { dimms: number; nvme: number; ssd: number; hdd: number; laptop: boolean } | null = null, partsAt = 0, partsBusy = false;
let outs: ReturnType<typeof fanOuts> = [], outsAt = 0, outsBusy = false;

/** Liga a estimativa às fontes de dados (chamado uma vez pelo main.ts). */
export function configureOtherPower(s: Sources) { src = s; }

function refresh() {
  if (!src) return;
  const now = Date.now();
  if (!partsBusy && now - partsAt > 10 * 60000) {
    partsBusy = true;
    Promise.all([src.info().catch(() => null), src.disks().catch(() => [])]).then(([info, disks]) => {
      const ds = (disks || []).filter((d) => d.bus !== 'USB');
      const nvme = ds.filter((d) => d.bus === 'NVMe').length, hdd = ds.filter((d) => /^(HD|HDD)$/i.test(d.media || '')).length;
      parts = { dimms: (info?.memory?.modules || []).filter((m) => m.formFactor !== 'onboard').length, nvme, ssd: ds.length - nvme - hdd, hdd, laptop: info?.board?.chassis === 'laptop' };
      partsAt = Date.now();
    }).finally(() => { partsBusy = false; });
  }
  if (src.fanState && !outsBusy && now - outsAt > 10000) {
    outsBusy = true;
    src.fanState().then((f) => { outs = fanOuts(f?.controls, src!.fanCfg()); outsAt = Date.now(); }).catch(() => {}).finally(() => { outsBusy = false; });
  }
}

/** As linhas da estimativa agora. `fans`: as fans lidas pelos sensores, sem as da placa de vídeo (o consumo dela já
 *  inclui as fans dela). Devolve null enquanto a quantidade de peças ainda não foi lida. */
export function otherNow(fans: { name: string; rpm: number }[] | undefined): OtherRow[] | null {
  refresh();
  // no notebook, a estimativa não entra: as faixas são de desktop, e a bateria já mostra o total real
  if (!parts || parts.laptop) return null;
  const { laptop: _l, ...p } = parts;
  return otherRows({ ...p, ...countFans(fans), outs });
}

/** Total na tomada (estimativa) a partir do consumo medido pelos sensores. Sem a quantidade de peças, devolve o medido. */
export function withOthers(measured: number, fans: { name: string; rpm: number }[] | undefined) {
  const rows = otherNow(fans);
  return rows ? { ...wallEstimate(measured, rows), rows } : { total: measured, others: 0, loss: 0, rows: [] as OtherRow[] };
}
