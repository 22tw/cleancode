// Fundos animados da tela da bomba. Cada fundo é desenhado no canvas a cada quadro, por cima da cor de fundo e por baixo
// da imagem de fundo e dos elementos. Todos usam duas cores (c1 e c2), uma velocidade e, nos reativos, a carga do
// processador (de 0 a 1), que muda a velocidade ou a forma do desenho.
import { t as tr } from '../lib/i18n';

export interface BgOpts { c1: string; c2: string; speed: number; react: number }
type Draw = (ctx: CanvasRenderingContext2D, W: number, H: number, t: number, o: BgOpts) => void;
export interface BgDef { id: string; name: string; kind: 'tech' | 'minimal' | 'motion' | 'reactive'; draw: Draw }

// números pseudoaleatórios fixos (o mesmo fundo desenha sempre igual)
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const pts = new Map<string, number[][]>();
function points(key: string, n: number, dims: number, seed = 7) {
  const k = `${key}:${n}`;
  let p = pts.get(k);
  if (!p) { const r = rng(seed); p = Array.from({ length: n }, () => Array.from({ length: dims }, () => r())); pts.set(k, p); }
  return p;
}
const mix = (c: string, a: number) => `color-mix(in srgb, ${c} ${Math.round(Math.max(0, Math.min(1, a)) * 100)}%, transparent)`;
const TAU = Math.PI * 2;

const defs: BgDef[] = [
  { id: 'aurora', name: tr("Aurora"), kind: 'motion', draw: (c, W, H, t, o) => {
    for (let i = 0; i < 3; i++) {
      const g = c.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, mix(i % 2 ? o.c2 : o.c1, 0)); g.addColorStop(0.5, mix(i % 2 ? o.c2 : o.c1, 0.35)); g.addColorStop(1, mix(i % 2 ? o.c2 : o.c1, 0));
      c.fillStyle = g; c.beginPath();
      for (let x = 0; x <= W; x += 8) { const y = H * (0.3 + i * 0.15) + Math.sin(x / 50 + t * 0.6 * o.speed + i) * 22 + Math.sin(x / 23 + t * o.speed * 0.9) * 8; x ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1;
    }
  } },
  { id: 'stars', name: tr("Campo de estrelas"), kind: 'motion', draw: (c, W, H, t, o) => {
    for (const [a, b, z] of points('stars', 140, 3)) {
      const d = ((z + t * 0.15 * o.speed) % 1), k = 0.1 + d * 1.6;
      const x = W / 2 + (a - 0.5) * W * k, y = H / 2 + (b - 0.5) * H * k;
      c.fillStyle = d > 0.6 ? o.c2 : o.c1; c.globalAlpha = Math.min(1, d * 1.5); c.fillRect(x, y, 1 + d * 2, 1 + d * 2);
    }
    c.globalAlpha = 1;
  } },
  { id: 'network', name: tr("Rede de partículas"), kind: 'tech', draw: (c, W, H, t, o) => {
    const p = points('net', 26, 4).map(([a, b, va, vb]) => [((a + Math.sin(t * 0.2 * o.speed + va * 9) * 0.08) * W), ((b + Math.cos(t * 0.17 * o.speed + vb * 9) * 0.08) * H)]);
    c.lineWidth = 1;
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      const d = Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]); if (d > 70) continue;
      c.strokeStyle = mix(o.c1, (1 - d / 70) * 0.6); c.beginPath(); c.moveTo(p[i][0], p[i][1]); c.lineTo(p[j][0], p[j][1]); c.stroke();
    }
    c.fillStyle = o.c2; for (const [x, y] of p) { c.beginPath(); c.arc(x, y, 2, 0, TAU); c.fill(); }
  } },
  { id: 'matrix', name: tr("Chuva de código"), kind: 'tech', draw: (c, W, H, t, o) => {
    const cols = Math.ceil(W / 12); c.font = '11px Consolas, monospace'; c.textAlign = 'center';
    const r = points('matrix', cols, 3);
    for (let i = 0; i < cols; i++) {
      const head = ((t * (40 + r[i][1] * 60) * o.speed + r[i][0] * H * 2) % (H + 120)) - 20;
      for (let k = 0; k < 10; k++) {
        const y = head - k * 13; if (y < -12 || y > H + 12) continue;
        const ch = String.fromCharCode(0x30a0 + Math.floor((r[i][2] * 96 + k * 7 + Math.floor(t * 4)) % 96));
        c.fillStyle = k === 0 ? o.c2 : mix(o.c1, 1 - k / 10); c.fillText(ch, i * 12 + 6, y);
      }
    }
  } },
  { id: 'synthwave', name: tr("Grade retrô"), kind: 'motion', draw: (c, W, H, t, o) => {
    const hz = H * 0.55;
    const sun = c.createLinearGradient(0, hz - 70, 0, hz); sun.addColorStop(0, o.c2); sun.addColorStop(1, o.c1);
    c.fillStyle = sun; c.beginPath(); c.arc(W / 2, hz, 55, Math.PI, TAU); c.fill();
    c.strokeStyle = mix(o.c1, 0.8); c.lineWidth = 1;
    for (let i = -10; i <= 10; i++) { c.beginPath(); c.moveTo(W / 2 + i * 12, hz); c.lineTo(W / 2 + i * 70, H); c.stroke(); }
    for (let k = 0; k < 10; k++) { const d = ((k + t * 0.8 * o.speed) % 10) / 10, y = hz + (H - hz) * d * d; c.globalAlpha = d; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.globalAlpha = 1;
  } },
  { id: 'circuit', name: tr("Circuito"), kind: 'tech', draw: (c, W, H, t, o) => {
    const r = points('circuit', 18, 4); c.lineWidth = 1.2;
    for (const [a, b, d, e] of r) {
      const x0 = a * W, y0 = b * H, x1 = x0 + (d - 0.5) * 140, y1 = y0 + (e > 0.5 ? 50 : -50);
      c.strokeStyle = mix(o.c1, 0.35); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y0); c.lineTo(x1, y1); c.stroke();
      const p = (t * 0.5 * o.speed + a) % 1, L1 = Math.abs(x1 - x0), L = L1 + Math.abs(y1 - y0), s = p * L;
      const px = s < L1 ? x0 + Math.sign(x1 - x0) * s : x1, py = s < L1 ? y0 : y0 + Math.sign(y1 - y0) * (s - L1);
      c.fillStyle = o.c2; c.beginPath(); c.arc(px, py, 2.2, 0, TAU); c.fill();
      c.fillStyle = mix(o.c1, 0.7); c.fillRect(x0 - 2, y0 - 2, 4, 4);
    }
  } },
  { id: 'hex', name: tr("Colmeia pulsante"), kind: 'tech', draw: (c, W, H, t, o) => {
    const s = 16, h = s * Math.sqrt(3);
    for (let y = -1, row = 0; y * h / 2 < H + h; y++, row++) for (let x = -1; x * s * 1.5 < W + s; x++) {
      const cx = x * s * 1.5, cy = y * h / 2 + (x % 2 ? h / 4 : -h / 4) + h / 2;
      const p = 0.5 + 0.5 * Math.sin(t * 1.5 * o.speed - Math.hypot(cx - W / 2, cy - H / 2) / 25);
      c.strokeStyle = mix(p > 0.8 ? o.c2 : o.c1, 0.15 + p * 0.45); c.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; const px = cx + Math.cos(a) * (s - 2), py = cy + Math.sin(a) * (s - 2); k ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.closePath(); c.stroke();
    }
  } },
  { id: 'plasma', name: tr("Plasma"), kind: 'motion', draw: (c, W, H, t, o) => {
    const cw = 20, ch = 20, ts = t * o.speed;
    for (let y = 0; y < H; y += ch) for (let x = 0; x < W; x += cw) {
      const v = (Math.sin(x / 40 + ts) + Math.sin(y / 30 + ts * 1.3) + Math.sin((x + y) / 50 + ts * 0.7)) / 3;
      c.fillStyle = v > 0 ? mix(o.c1, v * 0.7) : mix(o.c2, -v * 0.7); c.fillRect(x, y, cw, ch);
    }
  } },
  { id: 'bokeh', name: tr("Bokeh"), kind: 'minimal', draw: (c, W, H, t, o) => {
    for (const [a, b, r0, sp] of points('bokeh', 14, 4)) {
      const x = ((a + t * 0.02 * o.speed * (0.5 + sp)) % 1.2 - 0.1) * W, y = b * H + Math.sin(t * 0.5 + a * 9) * 10, r = 10 + r0 * 30;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, mix(sp > 0.5 ? o.c1 : o.c2, 0.45)); g.addColorStop(1, mix(o.c1, 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
  } },
  { id: 'rain', name: tr("Chuva"), kind: 'motion', draw: (c, W, H, t, o) => {
    c.strokeStyle = mix(o.c1, 0.6); c.lineWidth = 1;
    for (const [a, b, sp] of points('rain', 90, 3)) { const y = ((b + t * (0.6 + sp) * o.speed) % 1.1) * H - 20, x = a * W; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 2, y + 10 + sp * 8); c.stroke(); }
  } },
  { id: 'snow', name: tr("Neve"), kind: 'minimal', draw: (c, W, H, t, o) => {
    c.fillStyle = o.c1;
    for (const [a, b, sp] of points('snow', 80, 3)) { const y = ((b + t * 0.08 * (0.5 + sp) * o.speed) % 1) * H, x = a * W + Math.sin(t + b * 9) * 6; c.globalAlpha = 0.4 + sp * 0.6; c.beginPath(); c.arc(x, y, 1 + sp * 1.6, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
  } },
  { id: 'waves', name: tr("Ondas"), kind: 'minimal', draw: (c, W, H, t, o) => {
    c.lineWidth = 1.5;
    for (let i = 0; i < 7; i++) {
      c.strokeStyle = mix(i % 2 ? o.c2 : o.c1, 0.25 + i * 0.07); c.beginPath();
      for (let x = 0; x <= W; x += 6) { const y = H / 2 + Math.sin(x / (30 + i * 6) + t * o.speed * (0.6 + i * 0.1)) * (14 + i * 6) + (i - 3) * 12; x ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke();
    }
  } },
  { id: 'radar', name: tr("Radar"), kind: 'tech', draw: (c, W, H, t, o) => {
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.45, a = t * 1.2 * o.speed;
    c.strokeStyle = mix(o.c1, 0.35); c.lineWidth = 1;
    for (let i = 1; i <= 4; i++) { c.beginPath(); c.arc(cx, cy, (R * i) / 4, 0, TAU); c.stroke(); }
    c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
    const g = c.createConicGradient(a - 0.8, cx, cy); g.addColorStop(0, mix(o.c2, 0)); g.addColorStop(0.127, mix(o.c2, 0.55)); g.addColorStop(0.13, mix(o.c2, 0)); g.addColorStop(1, mix(o.c2, 0));
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
    for (const [p, q] of points('radar', 6, 2)) { const ang = p * TAU, rr = q * R, fade = ((a - ang) % TAU + TAU) % TAU; c.fillStyle = mix(o.c2, Math.max(0, 1 - fade / 3)); c.beginPath(); c.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, 3, 0, TAU); c.fill(); }
  } },
  { id: 'crt', name: tr("Monitor antigo"), kind: 'tech', draw: (c, W, H, t, o) => {
    c.fillStyle = mix(o.c1, 0.08); for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1);
    const y = ((t * 40 * o.speed) % (H + 60)) - 30; const g = c.createLinearGradient(0, y - 30, 0, y + 30);
    g.addColorStop(0, mix(o.c2, 0)); g.addColorStop(0.5, mix(o.c2, 0.22)); g.addColorStop(1, mix(o.c2, 0)); c.fillStyle = g; c.fillRect(0, y - 30, W, 60);
  } },
  { id: 'flow', name: tr("Degradê fluindo"), kind: 'minimal', draw: (c, W, H, t, o) => {
    const a = t * 0.3 * o.speed, x = Math.cos(a) * W, y = Math.sin(a) * H;
    const g = c.createLinearGradient(W / 2 - x / 2, H / 2 - y / 2, W / 2 + x / 2, H / 2 + y / 2); g.addColorStop(0, mix(o.c1, 0.55)); g.addColorStop(1, mix(o.c2, 0.55));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  } },
  { id: 'lava', name: tr("Lâmpada de lava"), kind: 'motion', draw: (c, W, H, t, o) => {
    c.globalCompositeOperation = 'lighter';
    for (const [a, b, r0, sp] of points('lava', 7, 4)) {
      const x = W * (0.5 + 0.4 * Math.sin(t * 0.3 * o.speed * (0.5 + sp) + a * 9)), y = H * (0.5 + 0.4 * Math.cos(t * 0.25 * o.speed * (0.5 + sp) + b * 9)), r = 30 + r0 * 40;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, mix(sp > 0.5 ? o.c1 : o.c2, 0.55)); g.addColorStop(1, mix(o.c1, 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  } },
  { id: 'rings', name: tr("Anéis pulsando"), kind: 'minimal', draw: (c, W, H, t, o) => {
    const R = Math.hypot(W, H) / 2; c.lineWidth = 2;
    for (let i = 0; i < 6; i++) { const d = ((t * 0.25 * o.speed + i / 6) % 1); c.strokeStyle = mix(i % 2 ? o.c2 : o.c1, (1 - d) * 0.6); c.beginPath(); c.arc(W / 2, H / 2, d * R, 0, TAU); c.stroke(); }
  } },
  { id: 'dots', name: tr("Matriz de pontos"), kind: 'minimal', draw: (c, W, H, t, o) => {
    for (let y = 8; y < H; y += 16) for (let x = 8; x < W; x += 16) {
      const p = 0.5 + 0.5 * Math.sin(x / 30 + y / 40 + t * 1.6 * o.speed);
      c.fillStyle = mix(p > 0.7 ? o.c2 : o.c1, 0.2 + p * 0.6); c.beginPath(); c.arc(x, y, 1 + p * 2.6, 0, TAU); c.fill();
    }
  } },
  { id: 'eq', name: tr("Equalizador (reage à carga)"), kind: 'reactive', draw: (c, W, H, t, o) => {
    const n = 24, bw = W / n;
    for (let i = 0; i < n; i++) {
      const v = (0.15 + o.react * 0.75) * (0.55 + 0.45 * Math.sin(t * (3 + (i % 5)) * o.speed + i * 1.7)) * (0.6 + 0.4 * Math.sin(i * 0.9));
      const h = Math.max(4, v * H * 0.8); const g = c.createLinearGradient(0, H - h, 0, H); g.addColorStop(0, o.c2); g.addColorStop(1, o.c1);
      c.fillStyle = g; c.globalAlpha = 0.65; c.fillRect(i * bw + 2, H - h, bw - 4, h);
    }
    c.globalAlpha = 1;
  } },
  { id: 'fire', name: tr("Fogo"), kind: 'motion', draw: (c, W, H, t, o) => {
    c.globalCompositeOperation = 'lighter';
    for (const [a, b, sp] of points('fire', 70, 3)) {
      const life = (b + t * (0.4 + sp * 0.4) * o.speed) % 1, x = a * W + Math.sin(t * 3 + a * 20) * 6 * life, y = H - life * H * 0.9, r = (1 - life) * 14 + 2;
      c.fillStyle = mix(life < 0.4 ? o.c2 : o.c1, (1 - life) * 0.5); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  } },
  { id: 'nebula', name: tr("Nebulosa"), kind: 'motion', draw: (c, W, H, t, o) => {
    for (let i = 0; i < 4; i++) {
      const x = W * (0.5 + 0.35 * Math.sin(t * 0.08 * o.speed + i * 2)), y = H * (0.5 + 0.3 * Math.cos(t * 0.06 * o.speed + i * 3)), r = 90 + i * 20;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, mix(i % 2 ? o.c2 : o.c1, 0.35)); g.addColorStop(1, mix(o.c1, 0)); c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    c.fillStyle = '#ffffff'; for (const [a, b] of points('neb', 40, 2)) { c.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t + a * 20)); c.fillRect(a * W, b * H, 1, 1); }
    c.globalAlpha = 1;
  } },
  { id: 'polys', name: tr("Polígonos girando"), kind: 'minimal', draw: (c, W, H, t, o) => {
    c.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      const n = 3 + i, r = 20 + i * 22, a = t * (i % 2 ? -0.3 : 0.3) * o.speed;
      c.strokeStyle = mix(i % 2 ? o.c2 : o.c1, 0.5); c.beginPath();
      for (let k = 0; k <= n; k++) { const ang = a + (k / n) * TAU; const x = W / 2 + Math.cos(ang) * r, y = H / 2 + Math.sin(ang) * r; k ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke();
    }
  } },
  { id: 'beams', name: tr("Raios de luz"), kind: 'motion', draw: (c, W, H, t, o) => {
    const n = 12, a0 = t * 0.2 * o.speed, R = Math.hypot(W, H);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU; c.fillStyle = mix(i % 2 ? o.c2 : o.c1, 0.15); c.beginPath(); c.moveTo(W / 2, H / 2);
      c.lineTo(W / 2 + Math.cos(a) * R, H / 2 + Math.sin(a) * R); c.lineTo(W / 2 + Math.cos(a + 0.18) * R, H / 2 + Math.sin(a + 0.18) * R); c.closePath(); c.fill();
    }
  } },
  { id: 'confetti', name: tr("Confete"), kind: 'motion', draw: (c, W, H, t, o) => {
    for (const [a, b, sp, rot] of points('conf', 60, 4)) {
      const y = ((b + t * 0.12 * (0.5 + sp) * o.speed) % 1.1) * H - 10, x = a * W + Math.sin(t * 2 + a * 10) * 8;
      c.save(); c.translate(x, y); c.rotate(t * 3 * (rot - 0.5)); c.fillStyle = sp > 0.5 ? o.c1 : o.c2; c.fillRect(-3, -1.5, 6, 3); c.restore();
    }
  } },
  { id: 'tunnel', name: tr("Túnel"), kind: 'motion', draw: (c, W, H, t, o) => {
    c.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) {
      const d = ((i / 12 + t * 0.15 * o.speed) % 1), k = d * d * 1.6, w = W * k, h = H * k;
      c.strokeStyle = mix(i % 2 ? o.c2 : o.c1, d); c.strokeRect(W / 2 - w / 2, H / 2 - h / 2, w, h);
    }
  } },
  { id: 'binary', name: tr("Fluxo binário"), kind: 'tech', draw: (c, W, H, t, o) => {
    c.font = '10px Consolas, monospace'; c.textBaseline = 'top';
    const rows = Math.ceil(H / 14); const r = points('bin', rows, 2);
    for (let i = 0; i < rows; i++) {
      const off = (t * (20 + r[i][0] * 40) * o.speed) % 14; let s = '';
      for (let k = 0; k < Math.ceil(W / 7) + 4; k++) s += (Math.floor(r[i][1] * 1000 + k * 7 + Math.floor(t * 2) * (i % 3)) % 2) ? '1' : '0';
      c.fillStyle = mix(i % 4 === 0 ? o.c2 : o.c1, 0.35); c.fillText(s, -off, i * 14);
    }
  } },
  { id: 'dna', name: tr("Hélice de DNA"), kind: 'tech', draw: (c, W, H, t, o) => {
    for (let x = 0; x < W; x += 8) {
      const a = x / 26 + t * 1.5 * o.speed, y1 = H / 2 + Math.sin(a) * 40, y2 = H / 2 + Math.sin(a + Math.PI) * 40, front = Math.cos(a) > 0;
      c.strokeStyle = mix(o.c1, 0.25); c.beginPath(); c.moveTo(x, y1); c.lineTo(x, y2); c.stroke();
      c.fillStyle = front ? o.c1 : o.c2; c.beginPath(); c.arc(x, y1, front ? 3 : 2, 0, TAU); c.fill();
      c.fillStyle = front ? o.c2 : o.c1; c.beginPath(); c.arc(x, y2, front ? 2 : 3, 0, TAU); c.fill();
    }
  } },
  { id: 'ripples', name: tr("Gotas na água"), kind: 'minimal', draw: (c, W, H, t, o) => {
    c.lineWidth = 1.5;
    for (const [a, b, ph] of points('rip', 6, 3)) {
      const d = ((t * 0.3 * o.speed + ph) % 1); for (let k = 0; k < 3; k++) { const dd = d - k * 0.12; if (dd <= 0) continue; c.strokeStyle = mix(k % 2 ? o.c2 : o.c1, (1 - dd) * 0.6); c.beginPath(); c.ellipse(a * W, b * H, dd * 70, dd * 35, 0, 0, TAU); c.stroke(); }
    }
  } },
  { id: 'grain', name: tr("Granulado"), kind: 'minimal', draw: (c, W, H, t, o) => {
    const r = rng(Math.floor(t * 12 * o.speed) + 1);
    for (let i = 0; i < 400; i++) { c.fillStyle = r() > 0.5 ? mix(o.c1, 0.25) : mix(o.c2, 0.18); c.fillRect(r() * W, r() * H, 1.5, 1.5); }
  } },
  { id: 'ecg', name: tr("Batimento (reage à carga)"), kind: 'reactive', draw: (c, W, H, t, o) => {
    const amp = 18 + o.react * 50, rate = (1 + o.react * 2.5) * o.speed;
    c.strokeStyle = o.c1; c.lineWidth = 2; c.shadowColor = o.c1; c.shadowBlur = 8; c.beginPath();
    for (let x = 0; x <= W; x += 2) {
      const ph = ((x / W) * 3 - t * rate * 0.5) % 1, p = ph < 0 ? ph + 1 : ph;
      const y = H / 2 - (p > 0.45 && p < 0.5 ? amp : p >= 0.5 && p < 0.55 ? -amp * 0.6 : p >= 0.6 && p < 0.7 ? amp * 0.25 * Math.sin((p - 0.6) * 31) : 0);
      x ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke(); c.shadowBlur = 0; c.shadowColor = 'transparent';
  } },
  { id: 'orbit', name: tr("Órbitas"), kind: 'minimal', draw: (c, W, H, t, o) => {
    const cx = W / 2, cy = H / 2;
    for (let i = 1; i <= 4; i++) {
      const R = i * 24, a = t * (0.9 / i) * o.speed + i;
      c.strokeStyle = mix(o.c1, 0.2); c.beginPath(); c.ellipse(cx, cy, R * 1.4, R * 0.7, 0, 0, TAU); c.stroke();
      c.fillStyle = i % 2 ? o.c2 : o.c1; c.beginPath(); c.arc(cx + Math.cos(a) * R * 1.4, cy + Math.sin(a) * R * 0.7, 3 + i * 0.5, 0, TAU); c.fill();
    }
    c.fillStyle = mix(o.c2, 0.8); c.beginPath(); c.arc(cx, cy, 6, 0, TAU); c.fill();
  } },
  { id: 'heat', name: tr("Calor (reage à carga)"), kind: 'reactive', draw: (c, W, H, t, o) => {
    const g = c.createRadialGradient(W / 2, H * 1.1, 0, W / 2, H * 1.1, H * (0.5 + o.react * 0.9));
    g.addColorStop(0, mix(o.c2, 0.65)); g.addColorStop(0.5, mix(o.c1, 0.35)); g.addColorStop(1, mix(o.c1, 0));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (const [a, b, sp] of points('heat', 30, 3)) { const life = (b + t * (0.2 + o.react * 0.8) * o.speed * (0.5 + sp)) % 1; c.fillStyle = mix(o.c2, (1 - life) * 0.6); c.beginPath(); c.arc(a * W, H - life * H, 1.5, 0, TAU); c.fill(); }
  } },
  { id: 'spectrum', name: tr("Espectro circular (reage à carga)"), kind: 'reactive', draw: (c, W, H, t, o) => {
    const n = 48, R = Math.min(W, H) * 0.25; c.lineWidth = 3; c.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, v = (0.2 + o.react * 0.8) * (0.5 + 0.5 * Math.sin(t * 4 * o.speed + i * 0.7)) * 40;
      c.strokeStyle = i % 2 ? o.c2 : o.c1; c.beginPath(); c.moveTo(W / 2 + Math.cos(a) * R, H / 2 + Math.sin(a) * R); c.lineTo(W / 2 + Math.cos(a) * (R + 4 + v), H / 2 + Math.sin(a) * (R + 4 + v)); c.stroke();
    }
    c.lineCap = 'butt';
  } },
];

export const BACKGROUNDS = defs;
export const bgById = (id: string) => defs.find((d) => d.id === id);

/** Desenha o fundo animado (se houver) dentro da tela. t em segundos. */
export function drawBackground(ctx: CanvasRenderingContext2D, id: string, W: number, H: number, t: number, o: BgOpts) {
  const d = bgById(id); if (!d) return;
  ctx.save();
  try { d.draw(ctx, W, H, t, o); } catch { /* um fundo com erro não pode apagar a tela */ }
  ctx.restore();
}
