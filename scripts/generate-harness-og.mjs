/**
 * One-off OG card generator for the AI Harness Cost Calculator tool page.
 *
 * The shared `generate-og.mjs` only renders blog posts (it deletes everything
 * in public/og on each run). Tool cards live at public/images/og/<slug>.jpg
 * and are committed, exactly like the DeepSeek tool's card. Run this script by
 * hand when the card copy changes:
 *
 *   node scripts/generate-harness-og.mjs
 */
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fontDir = path.join(root, 'node_modules/@fontsource');
const outputPath = path.join(root, 'public/images/og/ai-harness-cost-calculator.jpg');

const colors = {
  background: '#FAF8F5',
  text: '#1A1814',
  muted: '#6B6760',
  border: '#E8E3DB',
  accent: '#6D28D9',
  accentSoft: '#F3EEFC',
};

const el = (type, props = {}, ...children) => {
  const base = type === 'div' ? { display: 'flex', flexDirection: 'column' } : {};
  const mergedStyle = type === 'div' ? { ...base, ...(props.style || {}) } : props.style;
  return { type, props: { ...props, ...(mergedStyle ? { style: mergedStyle } : {}), children: children.flat() } };
};

const card = el(
  'div',
  {
    style: {
      width: '1200px',
      height: '630px',
      display: 'flex',
      position: 'relative',
      backgroundColor: colors.background,
      color: colors.text,
      fontFamily: 'Inter',
      borderLeft: `14px solid ${colors.accent}`,
    },
  },
  el('div', { style: { position: 'absolute', left: '62px', top: '76px', width: '1048px', height: '2px', backgroundColor: colors.border } }),
  el('div', { style: { position: 'absolute', left: '62px', top: '75px', width: '100px', height: '4px', backgroundColor: colors.accent } }),
  el(
    'div',
    { style: { position: 'absolute', left: '62px', top: '104px', color: colors.accent, fontSize: '18px', fontWeight: 600, letterSpacing: '1.6px', textTransform: 'uppercase' } },
    'TOOLS · AI AGENT COSTS',
  ),
  el(
    'div',
    { style: { position: 'absolute', left: '62px', top: '158px', width: '700px', fontFamily: 'Newsreader', fontSize: '78px', lineHeight: 1.05, fontWeight: 600, letterSpacing: '-1.6px', display: 'flex' } },
    'AI Harness Cost Calculator',
  ),
  el(
    'div',
    { style: { position: 'absolute', left: '62px', top: '356px', width: '700px', fontFamily: 'Newsreader', fontSize: '40px', fontWeight: 600, color: colors.accent, display: 'flex' } },
    'OpenClaw & Hermes',
  ),
  el(
    'div',
    { style: { position: 'absolute', left: '62px', top: '428px', width: '680px', fontSize: '25px', fontWeight: 400, color: colors.muted, lineHeight: 1.4, display: 'flex' } },
    'Model spend, subscriptions, hosting, electricity and search — estimated from 90 days of measured usage.',
  ),
  // Mini cost card on the right
  el(
    'div',
    {
      style: {
        position: 'absolute',
        right: '76px',
        top: '168px',
        width: '320px',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: colors.accentSoft,
        border: `1px solid ${colors.border}`,
        borderRadius: '12px',
        padding: '26px 28px',
      },
    },
    el('div', { style: { fontSize: '17px', fontWeight: 600, color: colors.muted, letterSpacing: '0.6px', textTransform: 'uppercase', display: 'flex' } }, 'Typical monthly total'),
    el('div', { style: { fontFamily: 'Newsreader', fontSize: '82px', fontWeight: 600, lineHeight: 1.05, letterSpacing: '-2px', display: 'flex', marginTop: '6px' } }, '$6.68'),
    el('div', { style: { fontSize: '21px', fontWeight: 600, display: 'flex', marginTop: '4px' } }, '$3.79 – $11.36 estimated range'),
    el('div', { style: { height: '10px', width: '100%', backgroundColor: colors.border, borderRadius: '5px', display: 'flex', marginTop: '22px' } },
      el('div', { style: { height: '10px', width: '69%', backgroundColor: colors.accent, borderRadius: '5px', display: 'flex' } }),
    ),
    el('div', { style: { fontSize: '19px', color: colors.muted, display: 'flex', marginTop: '16px' } }, 'Model (API) $4.64 · Electricity $2.04'),
  ),
  el('div', { style: { position: 'absolute', left: '62px', top: '531px', width: '1048px', height: '2px', backgroundColor: colors.border } }),
  el('div', { style: { position: 'absolute', left: '62px', top: '555px', fontSize: '20px', fontWeight: 600, letterSpacing: '1.2px' } }, 'KEN MAZAIKA'),
  el('div', { style: { position: 'absolute', right: '76px', top: '556px', fontSize: '19px', fontWeight: 400, color: colors.muted } }, 'notesfromtheloop.com'),
);

const [newsreader600, inter400, inter600] = await Promise.all([
  readFile(path.join(fontDir, 'newsreader/files/newsreader-latin-600-normal.woff')),
  readFile(path.join(fontDir, 'inter/files/inter-latin-400-normal.woff')),
  readFile(path.join(fontDir, 'inter/files/inter-latin-600-normal.woff')),
]);

const svg = await satori(card, {
  width: 1200,
  height: 630,
  fonts: [
    { name: 'Newsreader', data: newsreader600, weight: 600, style: 'normal' },
    { name: 'Inter', data: inter400, weight: 400, style: 'normal' },
    { name: 'Inter', data: inter600, weight: 600, style: 'normal' },
  ],
});

await mkdir(path.dirname(outputPath), { recursive: true });
await sharp(Buffer.from(svg)).jpeg({ quality: 84, mozjpeg: true }).toFile(outputPath);
console.log(`wrote ${outputPath}`);
