import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { findRepoRoot, loadMissionBySlug } from '@ihm/core';
import { launchUserBrowser } from '../utils/browser.js';

function buildBannergressHelperScript(data: {
  title: string;
  description: string;
  bannerCount: number;
  missionTitles: string[];
}): string {
  const json = JSON.stringify(data);
  return `(() => {
  if (window.__ihmBgLoaded) return;
  window.__ihmBgLoaded = true;
  const data = ${json};

  const el = (tag, styles, text) => {
    const node = document.createElement(tag);
    if (styles) Object.assign(node.style, styles);
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const ensureMounted = () => {
    if (!location.hostname.includes('bannergress.com')) return;
    if (!document.body) return;
    if (document.getElementById('ihm-bg-panel')) return;

    const panel = el('div', {
      position: 'fixed',
      top: '12px',
      right: '12px',
      width: '320px',
      maxHeight: '85vh',
      overflowY: 'auto',
      zIndex: '2147483647',
      background: '#161b26',
      color: '#f5f2eb',
      border: '1px solid #38bdf8',
      borderRadius: '10px',
      padding: '12px',
      fontFamily: 'sans-serif',
      fontSize: '12px',
      lineHeight: '1.45',
      boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
    });
    panel.id = 'ihm-bg-panel';
    panel.appendChild(el('strong', { color: '#7dd3fc' }, 'IHM Bannergress Helper'));

    const addBlock = (label, val) => {
      const wrap = el('div', { marginTop: '8px' });
      wrap.appendChild(el('div', { color: '#9ca3af', fontSize: '11px' }, label));
      wrap.appendChild(el('div', {
        background: '#0f131c',
        padding: '5px 7px',
        borderRadius: '4px',
        margin: '2px 0',
        whiteSpace: 'pre-wrap',
      }, val));
      const btn = el('button', {
        cursor: 'pointer',
        fontSize: '11px',
        padding: '3px 8px',
        borderRadius: '4px',
        border: '1px solid #475569',
        background: '#1e293b',
        color: '#f8fafc',
      }, 'コピー');
      btn.type = 'button';
      btn.addEventListener('click', () => {
        navigator.clipboard?.writeText(val).catch(() => {});
      });
      wrap.appendChild(btn);
      panel.appendChild(wrap);
    };

    addBlock('バナータイトル', data.title);
    addBlock('説明文', data.description);

    const listWrap = el('div', { marginTop: '8px' });
    listWrap.appendChild(el('div', { color: '#9ca3af', fontSize: '11px' }, 'ミッション順 (' + data.bannerCount + '連)'));
    const listBox = el('div', {
      background: '#0f131c',
      padding: '6px',
      borderRadius: '4px',
      fontSize: '11px',
      lineHeight: '1.5',
    });
    for (const title of data.missionTitles) {
      listBox.appendChild(el('div', {}, title));
    }
    listWrap.appendChild(listBox);
    panel.appendChild(listWrap);

    document.body.appendChild(panel);
  };

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', ensureMounted);
  } else {
    ensureMounted();
  }
  setInterval(ensureMounted, 1200);
})();`;
}

export async function runBannergress(slug: string): Promise<void> {
  const repoRoot = findRepoRoot();
  const loaded = loadMissionBySlug(slug, repoRoot);
  const m = loaded.mission;

  const sortedSubs = [...m.missions].sort((a, b) => a.order - b.order);
  const summaryData = {
    title: m.title,
    description: `${m.subtitle}\n${m.summary}\n発着: ${m.startStation} → ${m.endStation}`,
    bannerCount: m.bannerCount,
    missionTitles: sortedSubs.map((s) => `${s.order}. ${s.title}`),
  };

  const profileDir = path.join(repoRoot, '.playwright-profile', 'bannergress');
  fs.mkdirSync(profileDir, { recursive: true });

  console.log('\n=== Bannergress 半自動登録モード ===');
  console.log(`対象バナー: ${m.title} (${m.bannerCount}連)`);
  console.log('1. ブラウザが開いたら Bannergress にログインしてください。');
  console.log('2. 右上の補助パネルからバナー名・説明文・各ミッション名をコピーして登録を進めます。');
  console.log('3. 登録完了後、発行された Bannergress URL を mission.yaml の bannergressUrl に記録してください。\n');

  const context = await launchUserBrowser(profileDir);
  const helperScript = buildBannergressHelperScript(summaryData);

  await context.addInitScript({ content: helperScript });

  const injectIntoAllPages = async () => {
    for (const p of context.pages()) {
      try {
        if (p.url().includes('bannergress.com')) {
          await p.evaluate(helperScript);
        }
      } catch {
        // ignore navigation race
      }
    }
  };

  const timer = setInterval(() => {
    void injectIntoAllPages();
  }, 2000);

  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto('https://bannergress.com/banners/new', { waitUntil: 'domcontentloaded' });
  await injectIntoAllPages();

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('作業が終わったら、このターミナルで Enter キーを押すとブラウザを閉じます。');
  await rl.question('');
  clearInterval(timer);
  rl.close();
  await context.close();
}
