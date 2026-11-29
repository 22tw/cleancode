// Alertas do menu: cada tela que tem uma ação para você fazer marca o alerta aqui, e o menu mostra um triângulo vermelho
// com uma exclamação ao lado dela. Ao passar o mouse no item, um popup mostra o que precisa ser resolvido.
// - As telas de análise (Registro, Acúmulos, Limpeza e Cuidados Inteligentes) marcam depois de uma análise com algo a
//   resolver, e limpam quando você resolve.
// - As ventoinhas e a varredura do hardware são conferidas em segundo plano (useBackgroundAlerts). Com a tela Ventoinhas
//   aberta, o alerta dela segue a mesma leitura da tela (fanAlert), para o menu e a tela nunca discordarem.
import { useEffect, useSyncExternalStore } from 'react';
import type { Page } from './store';
import { cc, isMac, type FanConfig, type FanState } from './api';
import { t as tr } from './i18n';

/** Cada alerta é uma lista de linhas: o que precisa ser resolvido. */
const alerts = new Map<Page, string[]>();
const listeners = new Set<() => void>();
let version = 0;

/** Marca (linhas) ou limpa (null ou lista vazia) o alerta de uma tela. */
export function setAlert(page: Page, reason: string | string[] | null) {
  const lines = reason == null ? [] : Array.isArray(reason) ? reason.filter(Boolean) : [reason];
  const before = alerts.get(page);
  if ((before?.join('\n') ?? '') === lines.join('\n')) return;
  if (lines.length) alerts.set(page, lines); else alerts.delete(page);
  version++;
  listeners.forEach((l) => l());
}

/** Os alertas de agora (a tela e o que precisa ser resolvido). */
export function useAlerts(): Map<Page, string[]> {
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => version);
  return alerts;
}

/** O que está errado nas ventoinhas, uma linha por problema, com o nome de cada ventoinha. */
export function fanAlert(s: FanState | null, cfg?: Record<string, FanConfig>): string[] {
  if (!s || !s.active) return [];
  const out: string[] = [];
  for (const r of s.rivals || []) if (!r.takenOver) out.push(r.kind === 'usb' ? tr("Uma ventoinha não seguiu o pedido. Se ela estiver num hub do {0}, ligue nele a sincronização com a placa-mãe.", r.name) : tr("O {0} está mudando as ventoinhas ao mesmo tempo que o CleanCode. Na tela Ventoinhas, use Assumir o controle.", r.name));
  for (const c of s.controls) {
    const name = cfg?.[c.id]?.label || c.name;
    const e = c.status?.error;
    if (e === 'refused') out.push(tr("{0}: outro programa ou a BIOS também está mudando esta ventoinha.", name));
    else if (e === 'norpm') out.push(tr("{0}: o RPM não acompanhou o pedido. Se ela estiver num hub, ligue nele a sincronização com a placa-mãe.", name));
    else if (e === 'notfound') out.push(tr("{0}: a tarefa de administrador não encontrou esta ventoinha.", name));
  }
  if (!s.helperReady) out.push(tr("A tarefa de administrador das ventoinhas não está respondendo."));
  return out;
}

/** Confere, a cada 30 segundos, as ventoinhas e a varredura do hardware (no Windows). */
export function useBackgroundAlerts() {
  useEffect(() => {
    if (isMac) return;
    let alive = true;
    const check = async () => {
      try {
        const [s, st] = await Promise.all([cc.fanState(), cc.settingsGet()]);
        if (alive) setAlert('fans', fanAlert(s, st?.fans));
      } catch { /* confere de novo depois */ }
      try {
        const live: any = await cc.hardwareLive();
        if (!alive) return;
        const adv = live?.live?.advanced;
        const scan = adv?.available ? adv.scan || (adv.active ? 'ok' : 'none') : 'ok';
        setAlert('hardware', scan === 'partial' ? tr("A varredura do hardware terminou com erros. Faça a varredura de novo.")
          : scan === 'none' ? tr("Faça a varredura do hardware para ver todos os sensores.") : null);
      } catch { /* confere de novo depois */ }
    };
    const first = setTimeout(check, 8000);
    const every = setInterval(() => { if (!document.hidden) check(); }, 30000);
    return () => { alive = false; clearTimeout(first); clearInterval(every); };
  }, []);
}
