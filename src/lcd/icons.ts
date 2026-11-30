// Ícones animados da tela da bomba, desenhados pelo próprio CleanCode (sem imagens): peças do PC, energia, temperatura,
// rede e periféricos. Cada ícone usa duas cores (c1 é a cor principal e c2 é a cor de destaque) e se mexe sozinho.
// - spin: quanto o ícone já girou, em voltas. Ele avança na velocidade escolhida ou na rotação de um sensor (ver render.ts).
// - v: valor de 0 a 1 para os ícones de nível (termômetro, bateria, medidor). Sem sensor, ele oscila devagar.
// O desenho usa um quadrado de lado S, centrado em (0, 0).
import { t as tr } from '../lib/i18n';

export interface IconOpts { c1: string; c2: string; spin: number; v: number; t: number }
type Draw = (g: CanvasRenderingContext2D, S: number, o: IconOpts) => void;
export interface IconDef { id: string; name: string; kind: 'spin' | 'level' | 'pulse'; draw: Draw }

const TAU = Math.PI * 2;
const a = (c: string, k: number) => `color-mix(in srgb, ${c} ${Math.round(Math.max(0, Math.min(1, k)) * 100)}%, transparent)`;
const mix = (c1: string, c2: string, k: number) => `color-mix(in srgb, ${c2} ${Math.round(Math.max(0, Math.min(1, k)) * 100)}%, ${c1})`;
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function glow(g: CanvasRenderingContext2D, c: string, blur: number) { g.shadowColor = c; g.shadowBlur = blur; }
function noGlow(g: CanvasRenderingContext2D) { g.shadowColor = 'transparent'; g.shadowBlur = 0; }

/** Pás de ventoinha em volta de (cx, cy), com raio r e n pás. */
function blades(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, n: number, ang: number, fill: string, hub: string) {
  g.save(); g.translate(cx, cy); g.rotate(ang);
  g.fillStyle = fill;
  for (let i = 0; i < n; i++) {
    g.rotate(TAU / n);
    g.beginPath(); g.moveTo(r * 0.22, 0);
    g.quadraticCurveTo(r * 0.7, -r * 0.42, r * 0.98, -r * 0.08);
    g.quadraticCurveTo(r * 0.72, r * 0.18, r * 0.22, r * 0.2);
    g.closePath(); g.fill();
  }
  g.fillStyle = hub; g.beginPath(); g.arc(0, 0, r * 0.26, 0, TAU); g.fill();
  g.restore();
}
function ring(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, w: number, c: string) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); }

export const ICONS: IconDef[] = [
  { id: 'fan', name: tr("Ventoinha"), kind: 'spin', draw: (g, S, o) => {
    const r = S * 0.46;
    rr(g, -r, -r, r * 2, r * 2, r * 0.18); g.fillStyle = a(o.c1, 0.16); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.03; g.stroke();
    glow(g, o.c2, S * 0.08); ring(g, 0, 0, r * 0.86, S * 0.035, o.c2); noGlow(g);
    blades(g, 0, 0, r * 0.8, 7, o.spin * TAU, a(o.c1, 0.85), o.c2);
  } },
  { id: 'fan-rgb', name: tr("Ventoinha com anel de LED"), kind: 'spin', draw: (g, S, o) => {
    const r = S * 0.46;
    for (let i = 0; i < 48; i++) { const k = (i / 48 + o.t * 0.25) % 1; g.strokeStyle = mix(o.c1, o.c2, 0.5 + 0.5 * Math.sin(k * TAU)); g.lineWidth = S * 0.06; g.beginPath(); g.arc(0, 0, r * 0.9, (i / 48) * TAU, ((i + 1.2) / 48) * TAU); g.stroke(); }
    blades(g, 0, 0, r * 0.78, 9, o.spin * TAU, a('#ffffff', 0.55), mix(o.c1, o.c2, 0.5));
  } },
  { id: 'cpu', name: tr("Processador"), kind: 'pulse', draw: (g, S, o) => {
    const r = S * 0.3, pin = S * 0.1;
    g.strokeStyle = o.c1; g.lineWidth = S * 0.03;
    for (let i = -2; i <= 2; i++) { const p = i * r * 0.36; for (const [x1, y1, x2, y2] of [[p, -r, p, -r - pin], [p, r, p, r + pin], [-r, p, -r - pin, p], [r, p, r + pin, p]]) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); } }
    rr(g, -r, -r, r * 2, r * 2, S * 0.05); g.fillStyle = a(o.c1, 0.18); g.fill(); g.stroke();
    const p = 0.5 + 0.5 * Math.sin(o.t * 3);
    glow(g, o.c2, S * 0.12 * p); rr(g, -r * 0.55, -r * 0.55, r * 1.1, r * 1.1, S * 0.03); g.fillStyle = a(o.c2, 0.45 + p * 0.5); g.fill(); noGlow(g);
  } },
  { id: 'gpu', name: tr("Placa de vídeo"), kind: 'spin', draw: (g, S, o) => {
    const w = S * 0.94, h = S * 0.46;
    rr(g, -w / 2, -h / 2, w, h, S * 0.05); g.fillStyle = a(o.c1, 0.22); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.025; g.stroke();
    g.fillStyle = o.c1; g.fillRect(-w * 0.4, h / 2, w * 0.55, S * 0.06);
    for (const cx of [-w * 0.24, w * 0.24]) { ring(g, cx, 0, h * 0.4, S * 0.02, o.c2); blades(g, cx, 0, h * 0.36, 7, o.spin * TAU, a(o.c1, 0.8), o.c2); }
    glow(g, o.c2, S * 0.08); g.fillStyle = o.c2; g.fillRect(-w / 2 + S * 0.03, -h / 2 + S * 0.02, w - S * 0.06, S * 0.02); noGlow(g);
  } },
  { id: 'motherboard', name: tr("Placa-mãe"), kind: 'pulse', draw: (g, S, o) => {
    const r = S * 0.44;
    rr(g, -r, -r, r * 2, r * 2, S * 0.04); g.fillStyle = a(o.c1, 0.15); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.025; g.stroke();
    g.strokeStyle = a(o.c1, 0.7); g.lineWidth = S * 0.015;
    const paths = [[[-r * 0.8, -r * 0.5], [-r * 0.2, -r * 0.5], [-r * 0.2, 0], [r * 0.6, 0]], [[-r * 0.8, r * 0.5], [0, r * 0.5], [0, r * 0.8]], [[r * 0.5, -r * 0.8], [r * 0.5, -r * 0.3], [r * 0.8, -r * 0.3]]];
    for (const p of paths) { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
    rr(g, -r * 0.1, -r * 0.35, r * 0.5, r * 0.5, S * 0.02); g.fillStyle = a(o.c1, 0.5); g.fill();
    for (let k = 0; k < 3; k++) { const p = paths[k], f = (o.t * 0.6 + k / 3) % 1, seg = Math.min(p.length - 2, Math.floor(f * (p.length - 1))), u = f * (p.length - 1) - seg; const [x1, y1] = p[seg], [x2, y2] = p[seg + 1]; glow(g, o.c2, S * 0.08); g.fillStyle = o.c2; g.beginPath(); g.arc(x1 + (x2 - x1) * u, y1 + (y2 - y1) * u, S * 0.035, 0, TAU); g.fill(); noGlow(g); }
  } },
  { id: 'ram', name: tr("Memória RAM"), kind: 'pulse', draw: (g, S, o) => {
    const w = S * 0.9, h = S * 0.3, y = -h * 0.2;
    rr(g, -w / 2, y, w, h, S * 0.02); g.fillStyle = a(o.c1, 0.25); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.02; g.stroke();
    for (let i = 0; i < 6; i++) { g.fillStyle = a(o.c1, 0.7); g.fillRect(-w / 2 + S * 0.06 + i * w * 0.155, y + h * 0.25, w * 0.11, h * 0.45); }
    g.fillStyle = o.c1; for (let i = 0; i < 16; i++) g.fillRect(-w / 2 + S * 0.04 + i * w * 0.058, y + h, w * 0.035, S * 0.05);
    for (let i = 0; i < 12; i++) { const k = 0.5 + 0.5 * Math.sin(o.t * 4 - i * 0.6); glow(g, o.c2, S * 0.06 * k); g.fillStyle = mix(o.c1, o.c2, k); g.fillRect(-w / 2 + i * (w / 12), y - S * 0.07, w / 12 - S * 0.008, S * 0.06); }
    noGlow(g);
  } },
  { id: 'ssd', name: tr("SSD NVMe"), kind: 'pulse', draw: (g, S, o) => {
    const w = S * 0.92, h = S * 0.28;
    rr(g, -w / 2, -h / 2, w, h, S * 0.03); g.fillStyle = a(o.c1, 0.22); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.02; g.stroke();
    for (const x of [-w * 0.2, w * 0.1]) { rr(g, x, -h * 0.3, w * 0.22, h * 0.6, S * 0.015); g.fillStyle = a(o.c1, 0.6); g.fill(); }
    g.fillStyle = o.c1; for (let i = 0; i < 8; i++) g.fillRect(w / 2 - S * 0.02, -h * 0.4 + i * h * 0.1, S * 0.04, h * 0.06);
    const on = Math.sin(o.t * 11) > 0.2 || Math.sin(o.t * 2.3) > 0.7; glow(g, o.c2, S * 0.1); g.fillStyle = on ? o.c2 : a(o.c2, 0.25); g.beginPath(); g.arc(-w * 0.38, 0, S * 0.03, 0, TAU); g.fill(); noGlow(g);
  } },
  { id: 'hdd', name: tr("Disco rígido"), kind: 'spin', draw: (g, S, o) => {
    const w = S * 0.72, h = S * 0.9;
    rr(g, -w / 2, -h / 2, w, h, S * 0.06); g.fillStyle = a(o.c1, 0.18); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.025; g.stroke();
    const r = w * 0.38, cy = -h * 0.08;
    const gr = g.createConicGradient(o.spin * TAU, 0, cy); gr.addColorStop(0, a(o.c1, 0.3)); gr.addColorStop(0.5, a(o.c2, 0.6)); gr.addColorStop(1, a(o.c1, 0.3));
    g.fillStyle = gr; g.beginPath(); g.arc(0, cy, r, 0, TAU); g.fill(); g.fillStyle = o.c1; g.beginPath(); g.arc(0, cy, r * 0.15, 0, TAU); g.fill();
    const arm = -0.6 + 0.35 * Math.sin(o.t * 2.2);
    g.save(); g.translate(w * 0.32, h * 0.32); g.rotate(-2.2 + arm); g.strokeStyle = o.c2; g.lineWidth = S * 0.035; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(r * 1.05, 0); g.stroke(); g.restore();
  } },
  { id: 'psu', name: tr("Fonte de alimentação"), kind: 'spin', draw: (g, S, o) => {
    const w = S * 0.9, h = S * 0.7;
    rr(g, -w / 2, -h / 2, w, h, S * 0.05); g.fillStyle = a(o.c1, 0.18); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.025; g.stroke();
    ring(g, -w * 0.12, 0, h * 0.36, S * 0.02, o.c1); blades(g, -w * 0.12, 0, h * 0.32, 7, o.spin * TAU, a(o.c1, 0.75), o.c2);
    rr(g, w * 0.22, -h * 0.2, w * 0.18, h * 0.32, S * 0.02); g.strokeStyle = o.c2; g.stroke();
    const p = 0.5 + 0.5 * Math.sin(o.t * 3); glow(g, o.c2, S * 0.1 * p); g.fillStyle = a(o.c2, 0.4 + p * 0.6); g.beginPath(); g.arc(w * 0.31, h * 0.28, S * 0.03, 0, TAU); g.fill(); noGlow(g);
  } },
  { id: 'bolt', name: tr("Energia"), kind: 'pulse', draw: (g, S, o) => {
    const p = 0.5 + 0.5 * Math.sin(o.t * 4);
    g.beginPath(); g.moveTo(S * 0.08, -S * 0.46); g.lineTo(-S * 0.24, S * 0.06); g.lineTo(-S * 0.01, S * 0.06); g.lineTo(-S * 0.1, S * 0.46); g.lineTo(S * 0.26, -S * 0.08); g.lineTo(S * 0.03, -S * 0.08); g.closePath();
    const gr = g.createLinearGradient(0, -S / 2, 0, S / 2); gr.addColorStop(0, o.c1); gr.addColorStop(1, o.c2);
    glow(g, o.c2, S * (0.1 + 0.2 * p)); g.fillStyle = gr; g.fill(); noGlow(g);
  } },
  { id: 'plug', name: tr("Tomada e cabo"), kind: 'pulse', draw: (g, S, o) => {
    rr(g, -S * 0.2, -S * 0.42, S * 0.4, S * 0.36, S * 0.06); g.fillStyle = a(o.c1, 0.3); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.03; g.stroke();
    g.fillStyle = o.c1; g.fillRect(-S * 0.12, -S * 0.5, S * 0.05, S * 0.1); g.fillRect(S * 0.07, -S * 0.5, S * 0.05, S * 0.1);
    g.strokeStyle = o.c1; g.lineWidth = S * 0.05; g.beginPath(); g.moveTo(0, -S * 0.06); g.bezierCurveTo(0, S * 0.2, -S * 0.3, S * 0.2, -S * 0.3, S * 0.48); g.stroke();
    for (let k = 0; k < 3; k++) { const f = (o.t * 0.9 + k / 3) % 1, x = -S * 0.3 * (1 - (1 - f) ** 3) * 1, y = -S * 0.06 + f * S * 0.54; glow(g, o.c2, S * 0.08); g.fillStyle = o.c2; g.beginPath(); g.arc(x * f, y, S * 0.03, 0, TAU); g.fill(); noGlow(g); }
  } },
  { id: 'thermo', name: tr("Termômetro"), kind: 'level', draw: (g, S, o) => {
    const w = S * 0.18, top = -S * 0.44, bulbY = S * 0.26, br = S * 0.15;
    g.strokeStyle = o.c1; g.lineWidth = S * 0.03; rr(g, -w / 2, top, w, bulbY - top, w / 2); g.stroke(); g.beginPath(); g.arc(0, bulbY, br, 0, TAU); g.stroke();
    const col = mix(o.c1, o.c2, o.v), lvl = bulbY - (bulbY - top - w * 0.6) * o.v;
    glow(g, col, S * 0.08); g.fillStyle = col; g.beginPath(); g.arc(0, bulbY, br * 0.7, 0, TAU); g.fill(); rr(g, -w * 0.25, lvl, w * 0.5, bulbY - lvl, w * 0.25); g.fill(); noGlow(g);
    g.fillStyle = o.c1; for (let i = 0; i < 5; i++) g.fillRect(w * 0.7, top + w * 0.6 + i * (bulbY - top - w) / 5, S * 0.08, S * 0.02);
  } },
  { id: 'flame', name: tr("Calor"), kind: 'pulse', draw: (g, S, o) => {
    const k = (n: number) => 1 + 0.08 * Math.sin(o.t * (6 + n) + n);
    const shape = (s: number) => { g.beginPath(); g.moveTo(0, S * 0.46 * s); g.bezierCurveTo(-S * 0.38 * s * k(1), S * 0.3 * s, -S * 0.3 * s, -S * 0.1 * s, 0, -S * 0.48 * s * k(2)); g.bezierCurveTo(S * 0.1 * s, -S * 0.2 * s, S * 0.4 * s * k(3), S * 0.05 * s, 0, S * 0.46 * s); };
    glow(g, o.c2, S * 0.15); shape(1); g.fillStyle = o.c2; g.fill(); noGlow(g);
    g.save(); g.translate(0, S * 0.12); shape(0.55); g.fillStyle = o.c1; g.fill(); g.restore();
  } },
  { id: 'snow', name: tr("Resfriamento"), kind: 'spin', draw: (g, S, o) => {
    g.save(); g.rotate(o.spin * TAU * 0.25); g.strokeStyle = o.c1; g.lineWidth = S * 0.04; g.lineCap = 'round'; glow(g, o.c2, S * 0.1);
    for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -S * 0.44); g.moveTo(0, -S * 0.28); g.lineTo(-S * 0.1, -S * 0.38); g.moveTo(0, -S * 0.28); g.lineTo(S * 0.1, -S * 0.38); g.stroke(); }
    noGlow(g); g.fillStyle = o.c2; g.beginPath(); g.arc(0, 0, S * 0.07, 0, TAU); g.fill(); g.restore();
  } },
  { id: 'drop', name: tr("Líquido"), kind: 'pulse', draw: (g, S, o) => {
    const f = (o.t * 0.7) % 1;
    g.strokeStyle = a(o.c2, 1 - f); g.lineWidth = S * 0.02; g.beginPath(); g.ellipse(0, S * 0.36, S * 0.45 * f, S * 0.1 * f, 0, 0, TAU); g.stroke();
    const y = -S * 0.05 + Math.sin(o.t * 2) * S * 0.03;
    g.beginPath(); g.moveTo(0, y - S * 0.42); g.bezierCurveTo(S * 0.3, y - S * 0.05, S * 0.26, y + S * 0.3, 0, y + S * 0.3); g.bezierCurveTo(-S * 0.26, y + S * 0.3, -S * 0.3, y - S * 0.05, 0, y - S * 0.42);
    const gr = g.createLinearGradient(0, y - S * 0.4, 0, y + S * 0.3); gr.addColorStop(0, o.c1); gr.addColorStop(1, o.c2); glow(g, o.c2, S * 0.08); g.fillStyle = gr; g.fill(); noGlow(g);
    g.fillStyle = a('#ffffff', 0.5); g.beginPath(); g.ellipse(-S * 0.08, y + S * 0.02, S * 0.04, S * 0.08, 0.3, 0, TAU); g.fill();
  } },
  { id: 'pump', name: tr("Bomba do water cooler"), kind: 'spin', draw: (g, S, o) => {
    const r = S * 0.44;
    for (let i = 0; i < 36; i++) { const k = 0.5 + 0.5 * Math.sin((i / 36) * TAU * 2 - o.t * 3); g.strokeStyle = mix(o.c1, o.c2, k); g.lineWidth = S * 0.05; g.beginPath(); g.arc(0, 0, r, (i / 36) * TAU, ((i + 1.1) / 36) * TAU); g.stroke(); }
    g.fillStyle = a(o.c1, 0.15); g.beginPath(); g.arc(0, 0, r * 0.86, 0, TAU); g.fill();
    g.save(); g.rotate(o.spin * TAU); g.strokeStyle = o.c1; g.lineWidth = S * 0.035; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(r * 0.18, 0); g.quadraticCurveTo(r * 0.5, r * 0.25, r * 0.72, r * 0.1); g.stroke(); }
    g.restore(); glow(g, o.c2, S * 0.1); g.fillStyle = o.c2; g.beginPath(); g.arc(0, 0, r * 0.16, 0, TAU); g.fill(); noGlow(g);
  } },
  { id: 'radiator', name: tr("Radiador"), kind: 'pulse', draw: (g, S, o) => {
    const w = S * 0.9, h = S * 0.6;
    rr(g, -w / 2, -h / 2, w, h, S * 0.04); g.strokeStyle = o.c1; g.lineWidth = S * 0.03; g.stroke();
    for (let i = 1; i < 14; i++) { const x = -w / 2 + (i * w) / 14; g.strokeStyle = a(o.c1, 0.5); g.lineWidth = S * 0.012; g.beginPath(); g.moveTo(x, -h / 2 + S * 0.03); g.lineTo(x, h / 2 - S * 0.03); g.stroke(); }
    for (let k = 0; k < 4; k++) { const f = (o.t * 0.5 + k / 4) % 1; const x = -w / 2 + f * w; glow(g, o.c2, S * 0.08); g.fillStyle = a(o.c2, 0.8); g.fillRect(x - S * 0.02, -h / 2 + S * 0.05, S * 0.04, h - S * 0.1); noGlow(g); }
    g.fillStyle = o.c1; g.fillRect(-w / 2 - S * 0.06, -h * 0.3, S * 0.06, S * 0.08); g.fillRect(-w / 2 - S * 0.06, h * 0.2, S * 0.06, S * 0.08);
  } },
  { id: 'rpm', name: tr("Medidor de RPM"), kind: 'level', draw: (g, S, o) => {
    const r = S * 0.44, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    g.lineCap = 'round'; g.strokeStyle = a(o.c1, 0.25); g.lineWidth = S * 0.07; g.beginPath(); g.arc(0, 0, r * 0.82, a0, a1); g.stroke();
    const gr = g.createConicGradient(a0, 0, 0); gr.addColorStop(0, o.c1); gr.addColorStop(0.75, o.c2); gr.addColorStop(1, o.c2);
    glow(g, o.c2, S * 0.08); g.strokeStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.82, a0, a0 + (a1 - a0) * o.v); g.stroke(); noGlow(g);
    const an = a0 + (a1 - a0) * o.v; g.strokeStyle = o.c2; g.lineWidth = S * 0.035; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(an) * r * 0.6, Math.sin(an) * r * 0.6); g.stroke();
    g.fillStyle = o.c1; g.beginPath(); g.arc(0, 0, S * 0.06, 0, TAU); g.fill();
  } },
  { id: 'heartbeat', name: tr("Batimento"), kind: 'pulse', draw: (g, S, o) => {
    const p = 1 + 0.08 * Math.max(0, Math.sin(o.t * 6)) ** 8;
    g.save(); g.scale(p, p); g.beginPath(); g.moveTo(0, S * 0.36); g.bezierCurveTo(-S * 0.55, -S * 0.05, -S * 0.25, -S * 0.5, 0, -S * 0.2); g.bezierCurveTo(S * 0.25, -S * 0.5, S * 0.55, -S * 0.05, 0, S * 0.36);
    g.fillStyle = a(o.c1, 0.3); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.03; g.stroke(); g.restore();
    const f = (o.t * 0.8) % 1; g.strokeStyle = o.c2; g.lineWidth = S * 0.035; glow(g, o.c2, S * 0.08); g.beginPath();
    const pts = [[-0.45, 0], [-0.15, 0], [-0.07, -0.2], [0.02, 0.22], [0.1, -0.08], [0.16, 0], [0.45, 0]];
    pts.forEach(([x, y], i) => { const X = x * S, Y = y * S; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); noGlow(g);
    g.fillStyle = o.c2; g.beginPath(); g.arc((-0.45 + 0.9 * f) * S, 0, S * 0.025, 0, TAU); g.fill();
  } },
  { id: 'network', name: tr("Rede"), kind: 'pulse', draw: (g, S, o) => {
    g.lineCap = 'round'; g.lineWidth = S * 0.06;
    const up = (o.t * 1.2) % 1, dn = (o.t * 1.2 + 0.5) % 1;
    g.strokeStyle = o.c1; g.beginPath(); g.moveTo(-S * 0.18, S * 0.4); g.lineTo(-S * 0.18, -S * 0.3); g.moveTo(-S * 0.34, -S * 0.14); g.lineTo(-S * 0.18, -S * 0.32); g.lineTo(-S * 0.02, -S * 0.14); g.stroke();
    g.strokeStyle = o.c2; g.beginPath(); g.moveTo(S * 0.18, -S * 0.4); g.lineTo(S * 0.18, S * 0.3); g.moveTo(S * 0.02, S * 0.14); g.lineTo(S * 0.18, S * 0.32); g.lineTo(S * 0.34, S * 0.14); g.stroke();
    glow(g, o.c1, S * 0.08); g.fillStyle = o.c1; g.beginPath(); g.arc(-S * 0.18, S * 0.4 - up * S * 0.7, S * 0.04, 0, TAU); g.fill();
    glow(g, o.c2, S * 0.08); g.fillStyle = o.c2; g.beginPath(); g.arc(S * 0.18, -S * 0.4 + dn * S * 0.7, S * 0.04, 0, TAU); g.fill(); noGlow(g);
  } },
  { id: 'wifi', name: tr("Wi-Fi"), kind: 'pulse', draw: (g, S, o) => {
    g.lineCap = 'round'; g.lineWidth = S * 0.07;
    for (let i = 0; i < 3; i++) { const on = ((o.t * 1.5) % 4) > i; g.strokeStyle = on ? mix(o.c1, o.c2, i / 2) : a(o.c1, 0.2); g.beginPath(); g.arc(0, S * 0.3, S * (0.18 + i * 0.16), Math.PI * 1.25, Math.PI * 1.75); g.stroke(); }
    g.fillStyle = o.c2; g.beginPath(); g.arc(0, S * 0.3, S * 0.06, 0, TAU); g.fill();
  } },
  { id: 'monitor', name: tr("Monitor"), kind: 'pulse', draw: (g, S, o) => {
    const w = S * 0.9, h = S * 0.58, y = -S * 0.36;
    rr(g, -w / 2, y, w, h, S * 0.04); g.fillStyle = a(o.c1, 0.2); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.03; g.stroke();
    g.fillStyle = o.c1; g.fillRect(-S * 0.04, y + h, S * 0.08, S * 0.14); rr(g, -S * 0.2, y + h + S * 0.13, S * 0.4, S * 0.04, S * 0.02); g.fill();
    g.save(); rr(g, -w / 2 + S * 0.04, y + S * 0.04, w - S * 0.08, h - S * 0.08, S * 0.02); g.clip();
    const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0); gr.addColorStop(0, a(o.c2, 0.15)); gr.addColorStop(1, a(o.c1, 0.35)); g.fillStyle = gr; g.fillRect(-w / 2, y, w, h);
    const sy = y + ((o.t * 0.6) % 1) * h; glow(g, o.c2, S * 0.08); g.fillStyle = a(o.c2, 0.8); g.fillRect(-w / 2, sy, w, S * 0.02); noGlow(g); g.restore();
  } },
  { id: 'keyboard', name: tr("Teclado"), kind: 'pulse', draw: (g, S, o) => {
    const w = S * 0.94, h = S * 0.46;
    rr(g, -w / 2, -h / 2, w, h, S * 0.05); g.fillStyle = a(o.c1, 0.18); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.025; g.stroke();
    const cols = 10, rows = 3, kw = (w - S * 0.08) / cols;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const k = 0.5 + 0.5 * Math.sin(o.t * 3 - c * 0.5 - r * 0.3); g.fillStyle = mix(o.c1, o.c2, k); rr(g, -w / 2 + S * 0.04 + c * kw + S * 0.005, -h / 2 + S * 0.05 + r * kw, kw - S * 0.012, kw - S * 0.012, S * 0.01); g.fill(); }
    g.fillStyle = mix(o.c1, o.c2, 0.5); rr(g, -w * 0.25, h / 2 - S * 0.11, w * 0.5, S * 0.06, S * 0.02); g.fill();
  } },
  { id: 'mouse', name: tr("Mouse"), kind: 'pulse', draw: (g, S, o) => {
    rr(g, -S * 0.24, -S * 0.42, S * 0.48, S * 0.84, S * 0.24); g.fillStyle = a(o.c1, 0.2); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.03; g.stroke();
    g.beginPath(); g.moveTo(0, -S * 0.42); g.lineTo(0, -S * 0.08); g.stroke();
    const p = 0.5 + 0.5 * Math.sin(o.t * 3); glow(g, o.c2, S * 0.12 * p); g.fillStyle = o.c2; rr(g, -S * 0.035, -S * 0.32, S * 0.07, S * 0.14, S * 0.035); g.fill();
    g.strokeStyle = a(o.c2, 0.4 + 0.6 * p); g.lineWidth = S * 0.025; g.beginPath(); g.arc(0, S * 0.1, S * 0.2, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); noGlow(g);
  } },
  { id: 'headset', name: tr("Fone de ouvido"), kind: 'pulse', draw: (g, S, o) => {
    g.strokeStyle = o.c1; g.lineWidth = S * 0.05; g.beginPath(); g.arc(0, 0, S * 0.34, Math.PI, 0); g.stroke();
    for (const s of [-1, 1]) { rr(g, s * S * 0.34 - S * 0.09, -S * 0.02, S * 0.18, S * 0.3, S * 0.07); g.fillStyle = a(o.c1, 0.6); g.fill(); }
    for (let i = 0; i < 3; i++) { const f = (o.t * 0.8 + i / 3) % 1; g.strokeStyle = a(o.c2, 1 - f); g.lineWidth = S * 0.02; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * S * 0.34, S * 0.13, S * (0.12 + f * 0.2), s < 0 ? Math.PI * 0.75 : -Math.PI * 0.25, s < 0 ? Math.PI * 1.25 : Math.PI * 0.25); g.stroke(); } }
  } },
  { id: 'gamepad', name: tr("Controle"), kind: 'pulse', draw: (g, S, o) => {
    g.beginPath(); g.moveTo(-S * 0.3, -S * 0.2); g.lineTo(S * 0.3, -S * 0.2); g.quadraticCurveTo(S * 0.5, -S * 0.18, S * 0.48, S * 0.18); g.quadraticCurveTo(S * 0.45, S * 0.34, S * 0.3, S * 0.2); g.lineTo(-S * 0.3, S * 0.2); g.quadraticCurveTo(-S * 0.45, S * 0.34, -S * 0.48, S * 0.18); g.quadraticCurveTo(-S * 0.5, -S * 0.18, -S * 0.3, -S * 0.2); g.closePath();
    g.fillStyle = a(o.c1, 0.22); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.03; g.stroke();
    g.fillStyle = o.c1; g.fillRect(-S * 0.3, -S * 0.02, S * 0.16, S * 0.05); g.fillRect(-S * 0.245, -S * 0.075, S * 0.05, S * 0.16);
    [[0.25, -0.06], [0.33, 0.02], [0.25, 0.1], [0.17, 0.02]].forEach(([x, y], i) => { const on = Math.floor(o.t * 3) % 4 === i; if (on) glow(g, o.c2, S * 0.1); g.fillStyle = on ? o.c2 : a(o.c2, 0.35); g.beginPath(); g.arc(x * S, y * S, S * 0.035, 0, TAU); g.fill(); noGlow(g); });
  } },
  { id: 'battery', name: tr("Bateria"), kind: 'level', draw: (g, S, o) => {
    const w = S * 0.8, h = S * 0.42;
    rr(g, -w / 2, -h / 2, w, h, S * 0.06); g.strokeStyle = o.c1; g.lineWidth = S * 0.035; g.stroke(); g.fillStyle = o.c1; g.fillRect(w / 2, -h * 0.2, S * 0.06, h * 0.4);
    const col = mix(o.c2, o.c1, o.v); glow(g, col, S * 0.08); g.fillStyle = col; rr(g, -w / 2 + S * 0.04, -h / 2 + S * 0.04, (w - S * 0.08) * o.v, h - S * 0.08, S * 0.03); g.fill(); noGlow(g);
  } },
  { id: 'gear', name: tr("Engrenagem"), kind: 'spin', draw: (g, S, o) => {
    g.save(); g.rotate(o.spin * TAU * 0.3); const r = S * 0.34, n = 10;
    g.beginPath(); for (let i = 0; i < n * 2; i++) { const an = (i / (n * 2)) * TAU, rr2 = i % 2 ? r : r * 1.25; g.lineTo(Math.cos(an - 0.12) * rr2, Math.sin(an - 0.12) * rr2); g.lineTo(Math.cos(an + 0.12) * rr2, Math.sin(an + 0.12) * rr2); } g.closePath();
    const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, o.c1); gr.addColorStop(1, o.c2); g.fillStyle = gr; g.fill();
    g.fillStyle = '#000'; g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, r * 0.4, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; g.restore();
  } },
  { id: 'clock', name: tr("Cronômetro"), kind: 'spin', draw: (g, S, o) => {
    const r = S * 0.4; ring(g, 0, S * 0.04, r, S * 0.04, o.c1); g.fillStyle = o.c1; g.fillRect(-S * 0.06, -S * 0.46, S * 0.12, S * 0.06);
    const an = o.spin * TAU - Math.PI / 2; glow(g, o.c2, S * 0.08); g.strokeStyle = o.c2; g.lineWidth = S * 0.04; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, S * 0.04); g.lineTo(Math.cos(an) * r * 0.75, S * 0.04 + Math.sin(an) * r * 0.75); g.stroke(); noGlow(g);
    for (let i = 0; i < 12; i++) { const b = (i / 12) * TAU; g.strokeStyle = a(o.c1, 0.7); g.lineWidth = S * 0.015; g.beginPath(); g.moveTo(Math.cos(b) * r * 0.82, S * 0.04 + Math.sin(b) * r * 0.82); g.lineTo(Math.cos(b) * r * 0.92, S * 0.04 + Math.sin(b) * r * 0.92); g.stroke(); }
  } },
  { id: 'shield', name: tr("Proteção"), kind: 'pulse', draw: (g, S, o) => {
    const p = (o.t * 0.7) % 1;
    const path = (s: number) => { g.beginPath(); g.moveTo(0, -S * 0.44 * s); g.lineTo(S * 0.36 * s, -S * 0.3 * s); g.quadraticCurveTo(S * 0.34 * s, S * 0.24 * s, 0, S * 0.46 * s); g.quadraticCurveTo(-S * 0.34 * s, S * 0.24 * s, -S * 0.36 * s, -S * 0.3 * s); g.closePath(); };
    path(1 + p * 0.15); g.strokeStyle = a(o.c2, 1 - p); g.lineWidth = S * 0.02; g.stroke();
    path(1); const gr = g.createLinearGradient(0, -S / 2, 0, S / 2); gr.addColorStop(0, a(o.c1, 0.5)); gr.addColorStop(1, a(o.c2, 0.5)); g.fillStyle = gr; g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.035; g.stroke();
    g.strokeStyle = o.c2; g.lineWidth = S * 0.05; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-S * 0.14, 0); g.lineTo(-S * 0.03, S * 0.12); g.lineTo(S * 0.16, -S * 0.1); g.stroke();
  } },
  { id: 'tower', name: tr("Gabinete com ventoinhas"), kind: 'spin', draw: (g, S, o) => {
    const w = S * 0.6, h = S * 0.92;
    rr(g, -w / 2, -h / 2, w, h, S * 0.04); g.fillStyle = a(o.c1, 0.15); g.fill(); g.strokeStyle = o.c1; g.lineWidth = S * 0.025; g.stroke();
    for (let i = 0; i < 3; i++) { const cy = -h * 0.3 + i * h * 0.27; ring(g, 0, cy, w * 0.3, S * 0.015, mix(o.c1, o.c2, 0.5 + 0.5 * Math.sin(o.t * 2 + i))); blades(g, 0, cy, w * 0.27, 7, (o.spin + i * 0.1) * TAU, a(o.c1, 0.7), o.c2); }
    for (let i = 0; i < 10; i++) { const k = 0.5 + 0.5 * Math.sin(o.t * 3 - i * 0.5); g.fillStyle = mix(o.c1, o.c2, k); g.fillRect(-w / 2 + S * 0.02, -h / 2 + S * 0.03 + i * (h - S * 0.06) / 10, S * 0.025, (h - S * 0.06) / 10 - S * 0.008); }
  } },
  { id: 'chip-ai', name: tr("Chip com brilho"), kind: 'pulse', draw: (g, S, o) => {
    const r = S * 0.26; rr(g, -r, -r, r * 2, r * 2, S * 0.06);
    const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, o.c1); gr.addColorStop(1, o.c2); g.fillStyle = gr; g.fill();
    for (let i = 0; i < 4; i++) { const an = o.t * 1.2 + (i * TAU) / 4, d = S * (0.36 + 0.04 * Math.sin(o.t * 3 + i)); g.save(); g.translate(Math.cos(an) * d, Math.sin(an) * d); g.rotate(an); glow(g, o.c2, S * 0.08); g.fillStyle = o.c2; g.beginPath(); for (let k = 0; k < 4; k++) { g.rotate(TAU / 4); g.lineTo(0, -S * 0.07); g.lineTo(S * 0.015, -S * 0.015); } g.closePath(); g.fill(); noGlow(g); g.restore(); }
  } },
];

export const iconById = (id: string) => ICONS.find((i) => i.id === id);

/** Desenha um ícone dentro da caixa (x, y, w, h), centralizado e no maior tamanho que cabe. */
export function drawIcon(g: CanvasRenderingContext2D, id: string, x: number, y: number, w: number, h: number, o: IconOpts) {
  const d = iconById(id); if (!d) return;
  const S = Math.min(w, h);
  g.save(); g.translate(x + w / 2, y + h / 2); g.lineJoin = 'round';
  try { d.draw(g, S, o); } catch { /* um ícone com erro não pode apagar a tela */ }
  g.restore();
}
