import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { chromium } from 'playwright';
import { findRepoRoot, loadMissionBySlug } from '@ihm/core';

export async function runBannergress(slug: string): Promise<void> {
  const repoRoot = findRepoRoot();
  const loaded = loadMissionBySlug(slug, repoRoot);
  const m = loaded.mission;

  const sortedSubs = [...m.missions].sort((a, b) => a.order - b.order);
  const summaryData = {
    title: m.title,
    description: `${m.subtitle}\n${m.summary}\n発着: ${m.startStation} → ${m.endStation}`,
    areaLabel: m.areaLabel,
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

  const context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: { width: 1440, height: 900 },
  });

  const page = context.pages()[0] ?? (await context.newPage());

  await context.addInitScript((data: typeof summaryData) => {
    const mount = () => {
      if (document.getElementById('ihm-bg-panel')) return;
      const panel = document.createElement('div');
      panel.id = 'ihm-bg-panel';
      Object.assign(panel.style, {
        position: 'fixed',
        top: '12px',
        right: '12px',
        width: '320px',
        maxHeight: '85vh',
        overflowY: 'auto',
        zIndex: '999999',
        background: '#161b26',
        color: '#f5f2eb',
        border: '1px solid #38bdf8',
        borderRadius: '10px',
        padding: '12px',
        fontFamily: 'sans-serif',
        fontSize: '12px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
      });
      panel.innerHTML = `
        <strong style="color:#7dd3fc;">IHM Bannergress Helper</strong>
        <div style="margin-top:8px;">
          <div style="color:#9ca3af;">バナータイトル</div>
          <div style="background:#0f131c;padding:4px 6px;border-radius:4px;margin:2px 0;">${data.title}</div>
          <button id="bg-copy-title" style="cursor:pointer;font-size:11px;">コピー</button>
        </div>
        <div style="margin-top:8px;">
          <div style="color:#9ca3af;">説明文</div>
          <div style="background:#0f131c;padding:4px 6px;border-radius:4px;margin:2px 0;white-space:pre-wrap;">${data.description}</div>
          <button id="bg-copy-desc" style="cursor:pointer;font-size:11px;">コピー</button>
        </div>
        <div style="margin-top:8px;">
          <div style="color:#9ca3af;">ミッション順 (${data.bannerCount}連)</div>
          <div style="background:#0f131c;padding:6px;border-radius:4px;font-size:11px;line-height:1.5;">
            ${data.missionTitles.join('<br/>')}
          </div>
        </div>
      `;
      document.body.appendChild(panel);
      panel.querySelector('#bg-copy-title')?.addEventListener('click', () => {
        navigator.clipboard.writeText(data.title);
      });
      panel.querySelector('#bg-copy-desc')?.addEventListener('click', () => {
        navigator.clipboard.writeText(data.description);
      });
    };
    if (document.readyState === 'loading') {
      window.addEventListener('DOMContentLoaded', mount);
    } else {
      mount();
    }
  }, summaryData);

  await page.goto('https://bannergress.com/banners/new', { waitUntil: 'domcontentloaded' });

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('作業が終わったら、このターミナルで Enter キーを押すとブラウザを閉じます。');
  await rl.question('');
  rl.close();
  await context.close();
}
