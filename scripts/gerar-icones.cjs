// Gera todos os ícones do app a partir do desenho do logo (o C, o trecho separado e o ponto do centro).
//
// Uso: npx electron scripts/gerar-icones.cjs
//
// O script desenha cada versão do logo numa janela escondida do Electron e salva as imagens:
// - build/icon.ico           Windows: sem a placa, com o C branco e cinza (aparece bem na barra de tarefas escura)
// - build/icon-mac.png       macOS: com a placa preta, 1024 x 1024
// - build/trayTemplate*.png  macOS: silhueta preta para a barra de menus (o sistema pinta na cor certa)
// - public/icon.png          dentro do app, no tema claro: sem a placa, com o C azul-escuro
// - public/icon-dark.png     dentro do app, no tema escuro: sem a placa, com o C branco e cinza
// - build/logo/*.svg         o desenho de cada versão, para editar depois
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

// formas: anel de raio 19 em volta de (50, 50), grossura 10 e pontas redondas
const C_PATH = 'M55.87 31.93 A19 19 0 1 1 35.88 62.71';
const S_PATH = 'M31.56 45.40 A19 19 0 0 1 40.50 33.55';

function svg({ c, tile, viewBox, silhouette }) {
  const masks = `
<mask id="mC" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path d="${C_PATH}" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/></mask>
<mask id="mS" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path d="${S_PATH}" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/></mask>`;
  if (silhouette) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><defs>${masks}</defs>
<rect width="100" height="100" fill="#000" mask="url(#mC)"/><rect width="100" height="100" fill="#000" mask="url(#mS)"/><circle cx="50" cy="50" r="3.6" fill="#000"/></svg>`;
  }
  const navy = c === 'navy';
  const cLayers = navy ? `
<radialGradient id="cLuz" gradientUnits="userSpaceOnUse" cx="50" cy="50" r="24.5"><stop offset="0.55" stop-color="#4C685F"/><stop offset="0.68" stop-color="#2B4547"/><stop offset="0.84" stop-color="#0A1F2A"/><stop offset="1" stop-color="#011722"/></radialGradient>
<linearGradient id="cSombra" gradientUnits="userSpaceOnUse" x1="44" y1="28" x2="62" y2="58"><stop offset="0" stop-color="#011722" stop-opacity="0.85"/><stop offset="1" stop-color="#011722" stop-opacity="0"/></linearGradient>
<radialGradient id="cPonta" gradientUnits="userSpaceOnUse" cx="33.2" cy="63.6" r="9"><stop offset="0" stop-color="#A7C4CC"/><stop offset="0.45" stop-color="#6E8E99" stop-opacity="0.75"/><stop offset="1" stop-color="#6E8E99" stop-opacity="0"/></radialGradient>
<radialGradient id="cTopo" gradientUnits="userSpaceOnUse" cx="54.6" cy="27.6" r="5"><stop offset="0" stop-color="#3D4955"/><stop offset="1" stop-color="#3D4955" stop-opacity="0"/></radialGradient>
<linearGradient id="pDiag" x1="0.12" y1="0.08" x2="0.88" y2="0.92"><stop offset="0" stop-color="#7E8C8B"/><stop offset="0.5" stop-color="#3D5453"/><stop offset="1" stop-color="#2D4341"/></linearGradient>` : `
<radialGradient id="cLuz" gradientUnits="userSpaceOnUse" cx="50" cy="50" r="24.5"><stop offset="0.55" stop-color="#FFFFFF"/><stop offset="0.68" stop-color="#E4E7EA"/><stop offset="0.84" stop-color="#ADB2B9"/><stop offset="1" stop-color="#80868E"/></radialGradient>
<linearGradient id="cSombra" gradientUnits="userSpaceOnUse" x1="44" y1="28" x2="62" y2="58"><stop offset="0" stop-color="#6E747C" stop-opacity="0.75"/><stop offset="1" stop-color="#6E747C" stop-opacity="0"/></linearGradient>
<radialGradient id="cPonta" gradientUnits="userSpaceOnUse" cx="33.2" cy="63.6" r="9"><stop offset="0" stop-color="#D7E6EB"/><stop offset="0.5" stop-color="#C3D3DA" stop-opacity="0.6"/><stop offset="1" stop-color="#C3D3DA" stop-opacity="0"/></radialGradient>
<radialGradient id="cTopo" gradientUnits="userSpaceOnUse" cx="54.6" cy="27.6" r="5"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.8"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
<linearGradient id="pDiag" x1="0.12" y1="0.08" x2="0.88" y2="0.92"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.5" stop-color="#C9CDD2"/><stop offset="1" stop-color="#8E949B"/></linearGradient>`;
  const sLayers = `
<linearGradient id="sBase" gradientUnits="userSpaceOnUse" x1="38" y1="29" x2="29" y2="49"><stop offset="0" stop-color="#B89B7C"/><stop offset="0.45" stop-color="#B4A088"/><stop offset="0.75" stop-color="#ACBDBF"/><stop offset="1" stop-color="#A8C3CA"/></linearGradient>
<radialGradient id="sNevoa" gradientUnits="userSpaceOnUse" cx="37.6" cy="44.5" r="7.5"><stop offset="0" stop-color="#F3F6F4"/><stop offset="0.55" stop-color="#E6ECEA" stop-opacity="0.6"/><stop offset="1" stop-color="#E6ECEA" stop-opacity="0"/></radialGradient>
<radialGradient id="sSombra" gradientUnits="userSpaceOnUse" cx="44.8" cy="32.6" r="4.6"><stop offset="0" stop-color="#857260"/><stop offset="1" stop-color="#857260" stop-opacity="0"/></radialGradient>`;
  const tileDefs = tile === 'black' ? `
<linearGradient id="tPlaca" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="#232326"/><stop offset="0.6" stop-color="#121214"/><stop offset="1" stop-color="#060607"/></linearGradient>
<linearGradient id="tBorda" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.24"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.04"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0.1"/></linearGradient>
<filter id="tSombra" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.2"/></filter>` : '';
  const tileShapes = tile === 'black' ? `
<rect x="14" y="17" width="72" height="72" rx="20" fill="#000" opacity="0.45" filter="url(#tSombra)"/>
<rect x="13" y="13" width="74" height="74" rx="20" fill="url(#tPlaca)"/>
<rect x="13.4" y="13.4" width="73.2" height="73.2" rx="19.6" fill="none" stroke="url(#tBorda)" stroke-width="0.8"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><defs>${masks}${cLayers}${sLayers}${tileDefs}</defs>${tileShapes}
<g mask="url(#mC)"><rect width="100" height="100" fill="${navy ? '#011722' : '#80868E'}"/><rect width="100" height="100" fill="url(#cLuz)"/><rect width="100" height="100" fill="url(#cSombra)"/><rect width="100" height="100" fill="url(#cPonta)"/><rect width="100" height="100" fill="url(#cTopo)"/></g>
<g mask="url(#mS)"><rect width="100" height="100" fill="url(#sBase)"/><rect width="100" height="100" fill="url(#sNevoa)"/><rect width="100" height="100" fill="url(#sSombra)"/></g>
<circle cx="50" cy="50" r="3.6" fill="url(#pDiag)"/></svg>`;
}

// área só do desenho, com uma margem pequena; o ícone do Mac usa a grade padrão da Apple (placa de 824 em 1024)
const TIGHT = '25 25 50 50';
const MAC = '4.1 4.1 91.8 91.8';

const VERSIONS = {
  'logo-claro': svg({ c: 'navy', viewBox: TIGHT }),
  'logo-escuro': svg({ c: 'light', viewBox: TIGHT }),
  'logo-mac': svg({ c: 'light', tile: 'black', viewBox: MAC }),
  'logo-silhueta': svg({ silhouette: true, viewBox: TIGHT }),
};

/** Desenha um SVG numa janela escondida e devolve o PNG (com fundo transparente). */
async function render(svgText, size) {
  const win = new BrowserWindow({ width: size, height: size, show: false, frame: false, transparent: true, useContentSize: true, webPreferences: { offscreen: true } });
  const html = `<!doctype html><html><head><style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svgText}</body></html>`;
  const tmp = path.join(require('os').tmpdir(), `cc-icone-${process.pid}-${size}-${Date.now()}.html`);
  fs.writeFileSync(tmp, html);
  await win.loadFile(tmp);
  await new Promise((r) => setTimeout(r, 300));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: size, height: size });
  win.destroy();
  try { fs.unlinkSync(tmp); } catch { /* */ }
  return img.resize({ width: size, height: size, quality: 'best' }).toPNG();
}

/** Junta vários PNGs num arquivo .ico (o formato aceita PNG dentro). */
function ico(pngs) {
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  const dir = Buffer.alloc(16 * pngs.length);
  let offset = 6 + dir.length;
  pngs.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o); dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2); dir.writeUInt8(0, o + 3); dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(data.length, o + 8); dir.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([head, dir, ...pngs.map((p) => p.data)]);
}

app.disableHardwareAcceleration();
// cada imagem usa uma janela própria; sem isto, o Electron fecharia o app quando a primeira janela fecha
app.on('window-all-closed', () => { /* o script fecha sozinho no fim */ });
app.whenReady().then(async () => {
  try {
    const logoDir = path.join(root, 'build', 'logo');
    fs.mkdirSync(logoDir, { recursive: true });
    for (const [name, text] of Object.entries(VERSIONS)) fs.writeFileSync(path.join(logoDir, name + '.svg'), text);

    const winSizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
    const pngs = [];
    for (const s of winSizes) pngs.push({ size: s, data: await render(VERSIONS['logo-escuro'], s) });
    fs.writeFileSync(path.join(root, 'build', 'icon.ico'), ico(pngs));

    fs.writeFileSync(path.join(root, 'build', 'icon-mac.png'), await render(VERSIONS['logo-mac'], 1024));
    fs.writeFileSync(path.join(root, 'build', 'trayTemplate.png'), await render(VERSIONS['logo-silhueta'], 16));
    fs.writeFileSync(path.join(root, 'build', 'trayTemplate@2x.png'), await render(VERSIONS['logo-silhueta'], 32));
    fs.writeFileSync(path.join(root, 'public', 'icon.png'), await render(VERSIONS['logo-claro'], 256));
    fs.writeFileSync(path.join(root, 'public', 'icon-dark.png'), await render(VERSIONS['logo-escuro'], 256));
    console.log('Ícones gerados.');
  } catch (e) {
    console.error('Falhou ao gerar os ícones:', e);
    process.exitCode = 1;
  }
  app.quit();
});
