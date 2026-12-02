// ============================================================
//  construeix.mjs — genera els fitxers per enganxar a Apps Script i la pàgina del Pla B2.
//  Ús:  node eines/construeix.mjs
//  Font de veritat: src/  (no editis mai a mà els fitxers generats d'apps-script/*/ *.html ni pla-b/)
// ============================================================
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ARREL = join(dirname(fileURLToPath(import.meta.url)), '..');
const llegeix = p => readFileSync(join(ARREL, p), 'utf8');
const escriu = (p, t) => { mkdirSync(dirname(join(ARREL, p)), { recursive: true }); writeFileSync(join(ARREL, p), t); };

const b64 = p => readFileSync(join(ARREL, p)).toString('base64');
const FONTS = [400, 600, 700].map(w => `@font-face { font-family: "Lexend"; font-style: normal; font-weight: ${w}; font-display: swap;
  src: url(data:font/woff2;base64,${b64(`src/fonts/Lexend-${w}.woff2`)}) format("woff2"); }`).join('\n');
const IL_SRC = llegeix('src/comu/illustracions.js');
// Imatges WebP incrustades (autocontingut: la xarxa de l'escola no ha de servir res més)
const IMATGES = readdirSync(join(ARREL, 'src/imatges')).filter(f => f.endsWith('.webp')).sort();
const imgObj = filtre => '{' + IMATGES.filter(f => filtre(f.replace('.webp', ''))).map(f =>
  `${JSON.stringify(f.replace('.webp', ''))}:"data:image/webp;base64,${b64('src/imatges/' + f)}"`).join(',\n') + '}';
const IL = `const IMG = ${imgObj(() => true)};\n` + IL_SRC;
const ESCENES = ['ozo-cami', 'ozo-arriba', 'mestre', 'carta', 'e-encen', 'e-nose', 'ozo-boto', 'ozo-calibra'];
const MARCA = llegeix('src/marca/robomon-icona.svg').trim().replace(/ width="512" height="512"/, '');
/* Materials imprimibles: Nunito (norma de l'escola) + Lexend (dibuixos de l'app), capçalera oficial i icona */
const FONTS_MAT = FONTS + '\n' + [400, 700].map(w => `@font-face { font-family: "Nunito"; font-style: normal; font-weight: ${w}; font-display: swap;
  src: url(data:font/woff2;base64,${b64(`src/fonts/Nunito-${w}.woff2`)}) format("woff2"); }`).join('\n');
/* Al paper, en blanc i negre (norma de l'escola: es fotocopia) */
const SIMBOL = llegeix('src/marca/robomon-simbol.svg').trim().replace(/ width="\d+" height="\d+"/, '').replace(/#1f6f78/gi, '#000').replace(/#d9a441/gi, '#000');
const ESCOLA = `const LOGO_ESCOLA = "data:image/png;base64,${b64('src/marca/escola-logo.png')}";\nconst SIMBOL_ROBOMON = ${JSON.stringify(SIMBOL)};\n` + llegeix('src/materials/escola.js');
const ESCOLA_CSS = llegeix('src/materials/escola.css');
/* Al tauler només calen els 9 dibuixos del codi (per veure el codi de cada alumne) */
const PIN_ADMIN = `const PIN_IMG = ${imgObj(k => k.startsWith('pin-'))};\nconst PIN_NOMS = { sol: 'Sol', lluna: 'Lluna', estrella: 'Estrella', peix: 'Peix', arbre: 'Arbre', casa: 'Casa', poma: 'Poma', nuvol: 'Núvol', flor: 'Flor' };`;
const IL_MAT = `const IMG = ${imgObj(() => false)};\n` + IL_SRC;   /* materials: només esquemes vectorials */
const IL_PROJ = `const IMG = ${imgObj(k => k === 'mapa' || ESCENES.includes(k))};\n` + IL_SRC;

function munta(src, subs) {
  let t = llegeix(src);
  for (const [k, v] of Object.entries(subs)) {
    const marca = `/*@@${k}@@*/`;
    if (!t.includes(marca)) throw new Error(`Falta la marca ${marca} a ${src}`);
    t = t.split(marca).join(v);
  }
  return t;
}

const sortides = {
  'apps-script/mon/Mon.html': munta('src/mon/Mon.src.html', { FONTS, IL, MARCA, INICIAL: '<?!= inicial ?>', TRANSPORT: 'gas' }),
  'pla-b/index.html': munta('src/mon/Mon.src.html', { FONTS, IL, MARCA, INICIAL: '{"pla":"B"}', TRANSPORT: 'fetch' }),
  'apps-script/admin/Admin.html': munta('src/admin/Admin.src.html', { FONTS, IL: PIN_ADMIN, MARCA, PRESENTACIO: JSON.stringify(JSON.parse(llegeix('src/comu/presentacio.json'))), URL_ADMIN: '<?!= urlAdmin ?>', AVIS: '<?!= avis ?>' }),
  'apps-script/admin/Projeccio.html': munta('src/admin/Projeccio.src.html', { FONTS, IL: IL_PROJ, MARCA })
};

// ---------- Comprovacions (si una falla, no es genera res) ----------
const errors = [];
for (const [nom, t] of Object.entries(sortides)) {
  const scriptlets = (t.match(/<\?/g) || []).length;
  const esperats = nom.endsWith('Mon.html') ? 1 : nom.endsWith('Admin.html') ? 2 : 0;
  if (scriptlets !== esperats) errors.push(`${nom}: hi ha ${scriptlets} «<?» i n'hi ha d'haver ${esperats} (Apps Script els interpreta).`);
  if (/font-weight\s*:\s*(800|900|bolder|black)/i.test(t) || /font-weight="(800|900)"/.test(t)) errors.push(`${nom}: pes tipogràfic > 700.`);
  if (/<pattern|url\(#/.test(t)) errors.push(`${nom}: <pattern> o url(#id) a l'SVG.`);
  if (/\bImpact\b/.test(t)) errors.push(`${nom}: Impact a la pila de lletres.`);
  // Google (HtmlService) esborra el que hi ha després de «//» a cada línia dels <script> (ho tracta com un comentari,
  // fins i tot dins d'un text). Per això el codi del navegador no pot tenir cap «//» (fora de les línies de dades base64).
  (t.match(/<script>[\s\S]*?<\/script>/g) || []).forEach(scr => scr.split('\n').forEach((l, k) => {
    if (l.includes('//') && !/^\s*"[\w-]+":"data:/.test(l) && !/^const [A-Z_]+ = \{"[\w-]+":"data:/.test(l)) errors.push(`${nom}: «//» dins d'un <script> (Google ho esborraria): ${l.trim().slice(0, 80)}`);
  }));
  if (nom.includes('Mon') || nom.startsWith('pla-b')) {
    if (/window\.(top|parent)/.test(t)) errors.push(`${nom}: window.top / window.parent a l'app dels alumnes.`);
  }
}
if (errors.length) { console.error('ERRORS:\n - ' + errors.join('\n - ')); process.exit(1); }

for (const [nom, t] of Object.entries(sortides)) escriu(nom, t);
// Materials imprimibles: materials/*/index.src.html → index.html (amb la lletra incrustada)
for (const carpeta of readdirSync(join(ARREL, 'materials'))) {
  const src = join('materials', carpeta, 'index.src.html');
  try { readFileSync(join(ARREL, src)); } catch (e) { continue; }
  const t = llegeix(src), subs = { FONTS: FONTS_MAT };
  if (t.includes('/*@@IL@@*/')) subs.IL = IL_MAT;
  if (t.includes('/*@@ESCOLA@@*/')) subs.ESCOLA = ESCOLA;
  if (t.includes('/*@@ESCOLA_CSS@@*/')) subs.ESCOLA_CSS = ESCOLA_CSS;
  escriu(join('materials', carpeta, 'index.html'), munta(src, subs));
  console.log(`✓ materials/${carpeta}/index.html`);
}
copyFileSync(join(ARREL, 'apps-script/comu/Comu.gs'), join(ARREL, 'apps-script/mon/Comu.gs'));
copyFileSync(join(ARREL, 'apps-script/comu/Comu.gs'), join(ARREL, 'apps-script/admin/Comu.gs'));

const manifest = (webapp, extra = []) => JSON.stringify({
  timeZone: 'Europe/Madrid', exceptionLogging: 'STACKDRIVER', runtimeVersion: 'V8',
  oauthScopes: [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/script.container.ui',
    'https://www.googleapis.com/auth/userinfo.email'
  ].concat(extra),
  webapp
}, null, 2) + '\n';
escriu('apps-script/mon/appsscript.json', manifest({ executeAs: 'USER_DEPLOYING', access: 'DOMAIN' }));
escriu('apps-script/admin/appsscript.json', manifest({ executeAs: 'USER_DEPLOYING', access: 'MYSELF' }, [
  'https://www.googleapis.com/auth/script.projects',
  'https://www.googleapis.com/auth/script.deployments',
  'https://www.googleapis.com/auth/script.external_request'
]));

for (const [nom, t] of Object.entries(sortides)) console.log(`✓ ${nom}  (${Math.round(t.length / 1024)} KB)`);
console.log('✓ Comu.gs copiat a mon/ i admin/');
