import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { chromium } from 'playwright';
import { findRepoRoot, loadMissionBySlug, type SubMission } from '@ihm/core';

interface MissionPayload {
  order: number;
  title: string;
  description: string;
  missionType: string;
  imagePath: string;
  waypoints: Array<{ name: string; lat: number; lng: number; action: string; portalName?: string }>;
}

export async function runCreator(slug: string, options: { mission?: string }): Promise<void> {
  const repoRoot = findRepoRoot();
  const loaded = loadMissionBySlug(slug, repoRoot);
  const allSubs = [...loaded.mission.missions].sort((a, b) => a.order - b.order);

  const targetSubs: SubMission[] = options.mission
    ? allSubs.filter((m) => m.order === Number(options.mission))
    : allSubs;

  if (targetSubs.length === 0) {
    throw new Error(`対象のミッションが見つかりません (slug=${slug}, mission=${options.mission ?? 'all'})`);
  }

  const payloads: MissionPayload[] = targetSubs.map((sub) => {
    const slicePath = path.join(
      loaded.assetsDir,
      'slices',
      `${String(sub.order).padStart(2, '0')}.png`,
    );
    return {
      order: sub.order,
      title: sub.title,
      description: sub.description,
      missionType: sub.missionType,
      imagePath: fs.existsSync(slicePath) ? slicePath : '(未生成: npm run mission:slice を実行してください)',
      waypoints: sub.waypoints.map((w) => ({
        name: w.name,
        lat: w.lat,
        lng: w.lng,
        action: w.action,
        portalName: w.portalName,
      })),
    };
  });

  const profileDir = path.join(repoRoot, '.playwright-profile', 'ingress-creator');
  fs.mkdirSync(profileDir, { recursive: true });

  console.log('\n=== Ingress Mission Creator 半自動登録モード ===');
  console.log(`対象バナー: ${loaded.mission.title} (${payloads.length}件)`);
  console.log('1. ブラウザが開いたら、未ログインの場合はご自身でログインしてください。');
  console.log('2. 画面右上に表示される補助パネルから、各ミッションの自動入力・コピー・座標検索を行えます。');
  console.log('3. 各ミッションのポータル配置と最終 Submit は必ず目視確認して押してください。\n');

  const context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: { width: 1440, height: 900 },
  });

  const page = context.pages()[0] ?? (await context.newPage());

  // ページ遷移しても消えないフローティング補助パネルを注入
  await context.addInitScript((items: MissionPayload[]) => {
    const mountPanel = () => {
      if (document.getElementById('ihm-helper-panel')) return;
      let idx = 0;

      const panel = document.createElement('div');
      panel.id = 'ihm-helper-panel';
      Object.assign(panel.style, {
        position: 'fixed',
        top: '12px',
        right: '12px',
        width: '340px',
        maxHeight: '85vh',
        overflowY: 'auto',
        zIndex: '999999',
        background: '#161b26',
        color: '#f5f2eb',
        border: '1px solid #d4a359',
        borderRadius: '10px',
        padding: '12px',
        fontFamily: 'sans-serif',
        fontSize: '12px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
      });

      const render = () => {
        const cur = items[idx];
        panel.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="color:#f0c377;">IHM Creator Helper (${idx + 1}/${items.length})</strong>
            <div>
              <button id="ihm-prev" style="cursor:pointer;">◀</button>
              <button id="ihm-next" style="cursor:pointer;">▶</button>
            </div>
          </div>
          <div style="margin-bottom:6px;">
            <div style="color:#9ca3af;">タイトル (Mission #${cur.order})</div>
            <div style="background:#0f131c;padding:4px 6px;border-radius:4px;margin:2px 0;">${cur.title}</div>
            <button id="ihm-copy-title" style="cursor:pointer;font-size:11px;">タイトルをコピー</button>
          </div>
          <div style="margin-bottom:6px;">
            <div style="color:#9ca3af;">説明文</div>
            <div style="background:#0f131c;padding:4px 6px;border-radius:4px;margin:2px 0;white-space:pre-wrap;">${cur.description}</div>
            <button id="ihm-copy-desc" style="cursor:pointer;font-size:11px;">説明文をコピー</button>
          </div>
          <div style="margin-bottom:8px;">
            <div style="color:#9ca3af;">メダル画像パス</div>
            <div style="background:#0f131c;padding:4px 6px;border-radius:4px;word-break:break-all;font-size:10px;">${cur.imagePath}</div>
            <button id="ihm-copy-img" style="cursor:pointer;font-size:11px;margin-top:2px;">画像パスをコピー</button>
          </div>
          <div style="margin-bottom:8px;">
            <div style="color:#9ca3af;">予定ウェイポイント (${cur.waypoints.length}件 / ${cur.missionType})</div>
            <ol style="padding-left:18px;margin:4px 0;">
              ${cur.waypoints
                .map(
                  (w) =>
                    `<li style="margin-bottom:4px;"><strong>${w.name}</strong><br/><span style="color:#93c5fd;">${w.lat.toFixed(5)}, ${w.lng.toFixed(5)}</span> (${w.action})</li>`,
                )
                .join('')}
            </ol>
          </div>
          <div style="font-size:11px;color:#fbbf24;border-top:1px solid #334155;padding-top:6px;">
            ※最終 Submit は必ず内容を目視確認してから手動で押してください。
          </div>
        `;

        panel.querySelector('#ihm-prev')?.addEventListener('click', () => {
          idx = (idx - 1 + items.length) % items.length;
          render();
        });
        panel.querySelector('#ihm-next')?.addEventListener('click', () => {
          idx = (idx + 1) % items.length;
          render();
        });
        panel.querySelector('#ihm-copy-title')?.addEventListener('click', () => {
          navigator.clipboard.writeText(cur.title);
        });
        panel.querySelector('#ihm-copy-desc')?.addEventListener('click', () => {
          navigator.clipboard.writeText(cur.description);
        });
        panel.querySelector('#ihm-copy-img')?.addEventListener('click', () => {
          navigator.clipboard.writeText(cur.imagePath);
        });
      };

      document.body.appendChild(panel);
      render();
    };

    if (document.readyState === 'loading') {
      window.addEventListener('DOMContentLoaded', mountPanel);
    } else {
      mountPanel();
    }
  }, payloads);

  await page.goto('https://missions.ingress.com/', { waitUntil: 'domcontentloaded' });

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('作業が終わったら、このターミナルで Enter キーを押すとブラウザを閉じます。');
  await rl.question('');
  rl.close();
  await context.close();
}
