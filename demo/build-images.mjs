// Illustrations des produits de démonstration (SVG), une par fiche, servies depuis public/demo.
// node demo/build-images.mjs (après les deux build-catalogue.mjs)
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const W = 640;
const H = 400;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const read = (path) => JSON.parse(readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8'));
const out = (shop, ref, svg) => {
  const dir = fileURLToPath(new URL(`../public/demo/${shop}/`, import.meta.url));
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}${ref}.svg`, svg);
};
const frame = (from, to, body, brand, title, subtitle) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
  `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>` +
  `<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></linearGradient></defs>` +
  `<rect width="${W}" height="${H}" fill="url(#g)"/>${body}<rect width="${W}" height="${H}" fill="url(#fade)"/>` +
  `<rect x="16" y="18" width="${brand.length * 11.5 + 24}" height="32" rx="16" fill="#0b1020" fill-opacity="0.45"/>` +
  `<text x="28" y="40" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="700" letter-spacing="2" fill="#fff">${esc(brand)}</text>` +
  `<text x="28" y="${H - 58}" font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="800" fill="#fff">${esc(title)}</text>` +
  `<text x="28" y="${H - 26}" font-family="Arial, Helvetica, sans-serif" font-size="18" fill="#fff" fill-opacity="0.9">${esc(subtitle)}</text></svg>`;

// --- Voyage : un paysage stylisé selon le type et la destination ---
const sun = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const hills = (c1, c2) =>
  `<path d="M0 300 Q160 220 320 280 T640 250 V400 H0Z" fill="${c1}"/><path d="M0 340 Q200 290 380 330 T640 320 V400 H0Z" fill="${c2}"/>`;
const sea = (c1, c2) =>
  `<rect y="270" width="${W}" height="130" fill="${c1}"/><path d="M0 300 Q40 290 80 300 T160 300 T240 300 T320 300 T400 300 T480 300 T560 300 T640 300" stroke="${c2}" stroke-width="4" fill="none"/><path d="M0 335 Q40 325 80 335 T160 335 T240 335 T320 335 T400 335 T480 335 T560 335 T640 335" stroke="${c2}" stroke-width="3" fill="none" opacity="0.7"/>`;
const mountains = (c1, snow) =>
  `<path d="M0 320 L140 170 L230 260 L360 120 L500 280 L560 220 L640 300 V400 H0Z" fill="${c1}"/><path d="M360 120 L330 160 L360 150 L390 165Z" fill="${snow}"/><path d="M140 170 L118 195 L140 188 L160 200Z" fill="${snow}"/>`;
const dunes = (c1, c2) =>
  `<path d="M0 290 Q180 230 340 290 T640 270 V400 H0Z" fill="${c1}"/><path d="M0 330 Q220 280 420 335 T640 320 V400 H0Z" fill="${c2}"/>`;
const city = (c) =>
  [40, 100, 150, 220, 270, 330, 400, 450, 520, 580]
    .map((x, i) => `<rect x="${x}" y="${220 + ((i * 37) % 70)}" width="${44 + (i % 3) * 8}" height="${180 - ((i * 37) % 70)}" fill="${c}"/>`)
    .join('');
const boat = `<path d="M250 262 H420 L395 292 H275Z" fill="#f8fafc"/><rect x="300" y="232" width="70" height="30" fill="#e2e8f0"/><rect x="315" y="212" width="12" height="20" fill="#ef4444"/>`;
const tent = `<path d="M260 330 L330 230 L400 330Z" fill="#f97316"/><path d="M315 330 L330 290 L345 330Z" fill="#7c2d12"/>`;
const house = `<rect x="300" y="250" width="90" height="70" fill="#f5e6d3"/><path d="M290 255 L345 210 L400 255Z" fill="#b45309"/><rect x="335" y="285" width="20" height="35" fill="#78350f"/>`;
const wheel = `<circle cx="470" cy="200" r="90" fill="none" stroke="#fff" stroke-width="6"/>${[0, 45, 90, 135].map((a) => `<line x1="${470 + 90 * Math.cos((a * Math.PI) / 180)}" y1="${200 + 90 * Math.sin((a * Math.PI) / 180)}" x2="${470 - 90 * Math.cos((a * Math.PI) / 180)}" y2="${200 - 90 * Math.sin((a * Math.PI) / 180)}" stroke="#fff" stroke-width="3"/>`).join('')}`;
const aurora = `<path d="M0 120 Q160 60 320 130 T640 90 L640 150 Q480 200 320 170 T0 180Z" fill="#4ade80" opacity="0.45"/>`;
const shield = `<path d="M320 110 L400 140 V220 Q400 280 320 310 Q240 280 240 220 V140Z" fill="#fff" fill-opacity="0.9"/><path d="M290 210 L315 235 L355 185" stroke="#0f766e" stroke-width="12" fill="none" stroke-linecap="round"/>`;

function travelScene(row) {
  const type = row['Type'];
  const dest = row['Destination'];
  if (['assurance', 'transfert', 'supplément', 'service', 'excursion'].includes(type)) return ['#475569', '#1e293b', shield];
  if (/Norvège|Laponie|Finlande|Islande/.test(dest) && /aurore|Tromsø|Rovaniemi|Laponie/i.test(row['Nom'] + dest))
    return ['#0b1e3f', '#1e3a8a', aurora + mountains('#1e293b', '#e2e8f0')];
  if (/Alpes|Islande|Norvège|Pyrénées|Pérou|Écosse|Canada/.test(dest)) return ['#93c5fd', '#e0f2fe', mountains('#334155', '#f8fafc') + hills('#15803d', '#166534')];
  if (type === 'croisière') return ['#38bdf8', '#bae6fd', sun(520, 110, 40, '#fde68a') + sea('#0369a1', '#7dd3fc') + boat];
  if (/Maroc \(Ouarzazate|Jordanie|Égypte|Merzouga/.test(dest)) return ['#fdba74', '#fde68a', sun(480, 120, 50, '#fff7ed') + dunes('#d97706', '#b45309')];
  if (type === 'week-end') return ['#a78bfa', '#fbcfe8', sun(500, 110, 36, '#fef3c7') + city('#4c1d95')];
  if (type === 'camping') return ['#86efac', '#dcfce7', hills('#15803d', '#166534') + tent];
  if (type === "parc d'attractions") return ['#f9a8d4', '#fde68a', wheel + hills('#be185d', '#9d174d')];
  if (type === 'location') return ['#a7f3d0', '#fef9c3', sun(520, 100, 36, '#fde68a') + hills('#65a30d', '#4d7c0f') + house];
  if (type === 'circuit') return ['#fb923c', '#fde68a', sun(470, 150, 55, '#fff7ed') + hills('#b45309', '#92400e')];
  return ['#38bdf8', '#fef3c7', sun(510, 110, 45, '#fde68a') + sea('#0284c7', '#bae6fd')];
}

for (const row of read('./voyage/catalogue.json')) {
  const [from, to, body] = travelScene(row);
  const country = row['Destination'].split(' (')[0];
  out('escales-lumiere', row['Référence'], frame(from, to, body, 'ESCALES LUMIÈRE · DÉMO', country, `${row['Type']} · ${row['Durée'] || row['Nom']}`));
}

// Vraies photos (roadmap V2 P6.43), logées dans le .svg pour garder l'adresse déjà enregistrée dans le corpus.
const photos = fileURLToPath(new URL('./voyage/photos/', import.meta.url));
for (const file of readdirSync(photos)) {
  const data = readFileSync(photos + file).toString('base64');
  out(
    'escales-lumiere',
    file.replace(/\.jpg$/, ''),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><image href="data:image/jpeg;base64,${data}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/></svg>`
  );
}

// --- Matériaux : un pictogramme par famille ---
const layers = (colors, wavy) =>
  colors
    .map((c, i) => {
      const y = 140 + i * 45;
      return wavy
        ? `<path d="M120 ${y} Q170 ${y - 18} 220 ${y} T320 ${y} T420 ${y} T520 ${y} V${y + 40} Q470 ${y + 58} 420 ${y + 40} T320 ${y + 40} T220 ${y + 40} T120 ${y + 40}Z" fill="${c}"/>`
        : `<rect x="120" y="${y}" width="400" height="40" rx="4" fill="${c}"/>`;
    })
    .join('');
const board = (face, edge) => `<path d="M150 150 L470 110 L520 150 L200 190Z" fill="${face}"/><path d="M150 150 L200 190 V215 L150 175Z" fill="${edge}"/><path d="M200 190 L520 150 V175 L200 215Z" fill="${edge}" opacity="0.8"/>`;
const profile = `<path d="M180 120 H460 V160 H420 V145 H220 V280 H420 V265 H460 V305 H180Z" fill="#cbd5e1" stroke="#64748b" stroke-width="4"/>`;
const screw = `<rect x="300" y="110" width="40" height="20" rx="4" fill="#475569"/><path d="M308 130 H332 L326 300 L320 318 L314 300Z" fill="#64748b"/>${[150, 175, 200, 225, 250, 275].map((y) => `<line x1="306" y1="${y}" x2="334" y2="${y + 8}" stroke="#334155" stroke-width="4"/>`).join('')}`;
const bucket = `<path d="M230 150 H410 L390 300 H250Z" fill="#f8fafc" stroke="#94a3b8" stroke-width="4"/><rect x="225" y="140" width="190" height="16" rx="4" fill="#cbd5e1"/><path d="M250 200 H390" stroke="#0f766e" stroke-width="18"/>`;
const roll = `<ellipse cx="230" cy="210" rx="40" ry="80" fill="#94a3b8"/><rect x="230" y="130" width="230" height="160" fill="#cbd5e1"/><ellipse cx="460" cy="210" rx="40" ry="80" fill="#e2e8f0"/><ellipse cx="460" cy="210" rx="14" ry="28" fill="#64748b"/>`;
const box = `<path d="M220 170 L320 130 L420 170 L320 210Z" fill="#fde68a"/><path d="M220 170 L320 210 V300 L220 260Z" fill="#f59e0b"/><path d="M420 170 L320 210 V300 L420 260Z" fill="#d97706"/>`;
const trowel = `<path d="M200 260 L420 160 L450 200 L230 300Z" fill="#cbd5e1" stroke="#64748b" stroke-width="4"/><rect x="430" y="120" width="26" height="70" rx="6" transform="rotate(-25 443 155)" fill="#b45309"/>`;

const FAMILY = {
  'Laine de verre': ['#fde68a', '#fef9c3', layers(['#facc15', '#eab308', '#ca8a04'], true)],
  'Laine de roche': ['#a8a29e', '#e7e5e4', layers(['#78716c', '#57534e', '#44403c'], true)],
  'Fibre de bois': ['#d6b48c', '#f5e6d3', layers(['#a16207', '#92400e', '#78350f'], false)],
  'Ouate de cellulose': ['#cbd5e1', '#f1f5f9', layers(['#94a3b8', '#64748b', '#475569'], true)],
  'Polystyrène expansé': ['#e0f2fe', '#f8fafc', layers(['#f8fafc', '#e2e8f0', '#cbd5e1'], false)],
  Polyuréthane: ['#e2e8f0', '#f8fafc', layers(['#fef08a', '#cbd5e1', '#fef08a'], false)],
  'Plaque de plâtre': ['#bfdbfe', '#eff6ff', board('#f8fafc', '#cbd5e1')],
  'Ossature métallique': ['#94a3b8', '#e2e8f0', profile],
  Visserie: ['#cbd5e1', '#f1f5f9', screw],
  'Bande et enduit': ['#99f6e4', '#f0fdfa', bucket],
  Membrane: ['#bae6fd', '#f0f9ff', roll],
  'Accessoire de cloison': ['#fde68a', '#fffbeb', box],
  Outillage: ['#fed7aa', '#fff7ed', trowel],
};

for (const row of read('./materiaux/catalogue.json')) {
  const [from, to, body] = FAMILY[row['Famille']] ?? FAMILY['Accessoire de cloison'];
  const name = row['Nom'].length > 34 ? `${row['Nom'].slice(0, 33)}…` : row['Nom'];
  out('comptoir-verdel', row['Référence'], frame(from, to, body, 'COMPTOIR VERDEL · DÉMO', row['Famille'], name));
}
console.log('illustrations écrites');
