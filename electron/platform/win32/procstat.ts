// Uso do processador e da memória por programa, lido direto do Windows (sem abrir o PowerShell).
//
// Por quê: a lista antiga (perf.ts) abre o PowerShell e consulta o WMI. Isso leva um a dois segundos e usa bastante o
// processador. No Monitor de hardware, que atualiza a lista a cada poucos segundos, o próprio PowerShell aparecia como o
// programa que mais usava o processador.
//
// Como funciona: o Windows informa quanto tempo de processador cada programa já usou desde que abriu. A cada leitura,
// a diferença em relação à leitura anterior, dividida pelo tempo que passou e pelo número de núcleos, dá a porcentagem
// do processador inteiro. A primeira leitura serve só de base; por isso, ela espera meio segundo e lê de novo.
import koffi from 'koffi';
import os from 'os';
import path from 'path';
import type { ProcInfo } from '../types';

const k32 = koffi.load('kernel32.dll');
const EnumProcesses = k32.func('bool __stdcall K32EnumProcesses(_Out_ void *ids, uint32_t cb, _Out_ uint32_t *needed)');
const OpenProcess = k32.func('void * __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)');
const CloseHandle = k32.func('bool __stdcall CloseHandle(void *h)');
const GetProcessTimes = k32.func('bool __stdcall GetProcessTimes(void *h, _Out_ void *create, _Out_ void *exit, _Out_ void *kernel, _Out_ void *user)');
const GetMemInfo = k32.func('bool __stdcall K32GetProcessMemoryInfo(void *h, _Out_ void *counters, uint32_t cb)');
const QueryImageName = k32.func('bool __stdcall QueryFullProcessImageNameW(void *h, uint32_t flags, _Out_ void *buf, _Inout_ uint32_t *size)');

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const MEM_SIZE = 80; // PROCESS_MEMORY_COUNTERS_EX no Windows de 64 bits; o tamanho da memória em uso fica no byte 16

let prev = new Map<number, { t: number; name: string }>();
let prevAt = 0;
const names = new Map<number, string>();

function sample() {
  const ids = Buffer.alloc(4 * 4096), needed = [0];
  if (!EnumProcesses(ids, ids.length, needed)) return null;
  const count = Math.min(4096, needed[0] / 4);
  const ft = Buffer.alloc(8), ex = Buffer.alloc(8), kt = Buffer.alloc(8), ut = Buffer.alloc(8), mem = Buffer.alloc(MEM_SIZE), nameBuf = Buffer.alloc(2 * 520);
  const out: { pid: number; name: string; t: number; mem: number; path?: string }[] = [];
  for (let i = 0; i < count; i++) {
    const pid = ids.readUInt32LE(i * 4); if (pid <= 4) continue;
    const h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid); if (!h) continue;
    try {
      if (!GetProcessTimes(h, ft, ex, kt, ut)) continue;
      // tempo em unidades de 100 nanossegundos
      const t = Number(kt.readBigUInt64LE(0) + ut.readBigUInt64LE(0)) / 1e7;
      mem.writeUInt32LE(MEM_SIZE, 0);
      const m = GetMemInfo(h, mem, MEM_SIZE) ? Number(mem.readBigUInt64LE(16)) : 0;
      let full = names.get(pid);
      if (full === undefined) { const size = [520]; full = QueryImageName(h, 0, nameBuf, size) ? nameBuf.toString('utf16le', 0, size[0] * 2) : ''; names.set(pid, full); }
      out.push({ pid, name: full ? path.basename(full).replace(/\.exe$/i, '') : '', t, mem: m, path: full || undefined });
    } finally { CloseHandle(h); }
  }
  return out;
}

/** Programas abertos, com a porcentagem do processador inteiro (de 0 a 100) e a memória em uso (em bytes). */
export async function procStats(): Promise<ProcInfo[]> {
  let cur = sample(); if (!cur) return [];
  let now = Date.now();
  if (!prevAt || now - prevAt > 30000) {
    // sem uma leitura recente para comparar: lê de novo daqui a meio segundo
    prev = new Map(cur.map((p) => [p.pid, { t: p.t, name: p.name }])); prevAt = now;
    await new Promise((r) => setTimeout(r, 500));
    cur = sample(); if (!cur) return []; now = Date.now();
  }
  const secs = Math.max(0.1, (now - prevAt) / 1000), cores = os.cpus().length || 1;
  const list: ProcInfo[] = [];
  for (const p of cur) {
    const b = prev.get(p.pid);
    const cpu = b && b.name === p.name ? Math.max(0, ((p.t - b.t) / secs / cores) * 100) : 0;
    if (p.name) list.push({ pid: p.pid, name: p.name, cpu: Math.round(cpu * 10) / 10, mem: p.mem, path: p.path });
  }
  prev = new Map(cur.map((p) => [p.pid, { t: p.t, name: p.name }])); prevAt = now;
  // os nomes guardados de programas que já fecharam saem da memória
  const alive = new Set(cur.map((p) => p.pid)); for (const pid of names.keys()) if (!alive.has(pid)) names.delete(pid);
  return list;
}
