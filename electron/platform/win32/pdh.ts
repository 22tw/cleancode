// Contadores de desempenho do Windows (PDH) lidos direto, sem abrir o PowerShell.
//
// Por quê: a leitura ao vivo do Monitor de hardware abria um PowerShell a cada 2,5 segundos para rodar o Get-Counter.
// Cada abertura custava cerca de 1,7 segundo de processador e até 120 MB de memória, ou seja, uns 70% de um núcleo
// ocupado o tempo todo enquanto a tela ficava aberta.
//
// Como funciona: a consulta (PdhOpenQuery) abre uma vez e fica aberta. A cada leitura, o PdhCollectQueryData pega os
// valores novos, e o Windows calcula a porcentagem de uso desde a leitura anterior. Cada leitura leva uns 3 milissegundos.
// É a mesma fonte do Gerenciador de Tarefas.
import koffi from 'koffi';
import path from 'path';

const pdh = koffi.load('pdh.dll');
const k32 = koffi.load('kernel32.dll');
const ITEM = koffi.struct('CC_PDH_FMT_ITEM', { name: 'const char16_t *', status: 'uint32', value: 'double' });
const OpenQuery = pdh.func('uint32 __stdcall PdhOpenQueryW(const char16_t *src, uintptr_t user, _Out_ void **q)');
const AddCounter = pdh.func('uint32 __stdcall PdhAddEnglishCounterW(void *q, const char16_t *path, uintptr_t user, _Out_ void **c)');
const Collect = pdh.func('uint32 __stdcall PdhCollectQueryData(void *q)');
const GetArray = pdh.func('uint32 __stdcall PdhGetFormattedCounterArrayW(void *c, uint32 fmt, _Inout_ uint32 *size, _Out_ uint32 *count, void *items)');
const OpenProcess = k32.func('void * __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)');
const CloseHandle = k32.func('bool __stdcall CloseHandle(void *h)');
const QueryImageName = k32.func('bool __stdcall QueryFullProcessImageNameW(void *h, uint32_t flags, _Out_ void *buf, _Inout_ uint32_t *size)');

const PDH_MORE_DATA = 0x800007d2;
const FMT = 0x200 | 0x8000; // PDH_FMT_DOUBLE e PDH_FMT_NOCAP100 (a soma de vários motores pode passar de 100)

let query: unknown = null;
let counters: { gpu: unknown; mem: unknown; perf: unknown; zones: unknown } | null = null;

function open() {
  const q = [null];
  if (OpenQuery(null, 0, q) !== 0) throw new Error('PdhOpenQuery');
  const add = (p: string) => { const c = [null]; return AddCounter(q[0], p, 0, c) === 0 ? c[0] : null; };
  counters = {
    gpu: add('\\GPU Engine(*)\\Utilization Percentage'),
    mem: add('\\GPU Adapter Memory(*)\\Dedicated Usage'),
    perf: add('\\Processor Information(_Total)\\% Processor Performance'),
    zones: add('\\Thermal Zone Information(*)\\Temperature'),
  };
  query = q[0];
  Collect(query); // a primeira coleta só serve de base para as porcentagens
}

function read(c: unknown): { name: string; value: number }[] {
  if (!c) return [];
  const size = [0], count = [0];
  if (GetArray(c, FMT, size, count, null) !== PDH_MORE_DATA || !size[0]) return [];
  const buf = koffi.alloc('uint8', size[0]);
  try {
    if (GetArray(c, FMT, size, count, buf) !== 0) return [];
    return (koffi.decode(buf, ITEM, count[0]) as { name: string; status: number; value: number }[]).filter((x) => x.status === 0);
  } finally { koffi.free(buf); }
}

const names = new Map<number, string>();
function procName(pid: number) {
  let n = names.get(pid);
  if (n !== undefined) return n;
  n = '';
  const h = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
  if (h) {
    try { const buf = Buffer.alloc(1040), size = [520]; if (QueryImageName(h, 0, buf, size)) n = path.basename(buf.toString('utf16le', 0, size[0] * 2)).replace(/\.exe$/i, ''); } finally { CloseHandle(h); }
  }
  names.set(pid, n);
  return n;
}

/** Os mesmos campos que o script do PowerShell devolvia: uso da placa de vídeo, memória de vídeo, desempenho do
 *  processador, os programas que mais usam a placa de vídeo e as zonas térmicas. */
export function pdhLive() {
  if (!query) open();
  Collect(query);
  const by = new Map<number, number>();
  for (const x of read(counters!.gpu)) {
    if (!/engtype_3D/i.test(x.name)) continue;
    const m = /pid_(\d+)/.exec(x.name); if (!m) continue;
    by.set(+m[1], (by.get(+m[1]) || 0) + x.value);
  }
  const alive = new Set(by.keys()); for (const pid of names.keys()) if (!alive.has(pid)) names.delete(pid);
  const procs = [...by].filter(([, v]) => v > 0.5).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([pid, v]) => ({ pid, util: Math.round(v * 10) / 10, name: procName(pid) }));
  const util = Math.min(100, [...by.values()].reduce((a, b) => a + b, 0));
  const mem = read(counters!.mem).reduce((a, b) => a + b.value, 0);
  const perf = read(counters!.perf)[0]?.value ?? null;
  const zones = read(counters!.zones).filter((z) => z.value > 250 && z.value < 400).map((z) => ({ name: z.name, c: Math.round((z.value - 273.15) * 10) / 10 }));
  return { util, mem, perf, procs, zones };
}
