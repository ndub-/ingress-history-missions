import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { findRepoRoot, loadMissionBySlug, type SubMission } from '@ihm/core';
import { launchUserBrowser } from '../utils/browser.js';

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
      imagePath: fs.existsSync(slicePath)
        ? slicePath
        : '(未生成: npm run mission:slice を実行してください)',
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
  console.log('2. ログイン後、画面右上に表示される補助パネルからタイトル・説明文・画像パス・予定座標を参照できます。');
  console.log('3. 各ミッションのポータル配置と最終 Submit は必ず目視確認して押してください。\n');

  const context = await launchUserBrowser(profileDir);

  // Trusted Types CSP 対策のため innerHTML を使わず DOM API のみで構築し、SPA再描画時も維持する
  await context.addInitScript((items: MissionPayload[]) => {
    let idx = 0;
    let collapsed = false;

    const el = <K extends keyof HTMLElementTagNameMap>(
      tag: K,
      styles: Partial<CSSStyleDeclaration> = {},
      text?: string,
    ): HTMLElementTagNameMap[K] => {
      const node = document.createElement(tag);
      Object.assign(node.style, styles);
      if (text !== undefined) node.textContent = text;
      return node;
    };

    const copyBtn = (label: string, getText: () => string) => {
      const btn = el(
        'button',
        {
          cursor: 'pointer',
          fontSize: '11px',
          padding: '3px 8px',
          borderRadius: '4px',
          border: '1px solid #475569',
          background: '#1e293b',
          color: '#f8fafc',
          marginTop: '3px',
        },
        label,
      );
      btn.type = 'button';
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(getText());
          const prev = btn.textContent;
          btn.textContent = 'コピーしました ✓';
          setTimeout(() => {
            btn.textContent = prev;
          }, 1200);
        } catch {
          window.prompt('以下をコピーしてください:', getText());
        }
      });
      return btn;
    };

    const renderPanel = (panel: HTMLElement) => {
      while (panel.firstChild) panel.removeChild(panel.firstChild);

      const cur = items[idx];

      const header = el('div', {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: collapsed ? '0' : '8px',
        gap: '6px',
      });
      const titleSpan = el(
        'strong',
        { color: '#f0c377', fontSize: '12px' },
        `IHM Creator Helper (${idx + 1}/${items.length})`,
      );
      const navBox = el('div', { display: 'flex', gap: '4px' });

      const navBtnStyle: Partial<CSSStyleDeclaration> = {
        cursor: 'pointer',
        padding: '2px 7px',
        borderRadius: '4px',
        border: '1px solid #475569',
        background: '#1e293b',
        color: '#fff',
        fontSize: '11px',
      };

      const prevBtn = el('button', navBtnStyle, '◀');
      prevBtn.type = 'button';
      prevBtn.addEventListener('click', () => {
        idx = (idx - 1 + items.length) % items.length;
        renderPanel(panel);
      });

      const nextBtn = el('button', navBtnStyle, '▶');
      nextBtn.type = 'button';
      nextBtn.addEventListener('click', () => {
        idx = (idx + 1) % items.length;
        renderPanel(panel);
      });

      const toggleBtn = el('button', navBtnStyle, collapsed ? '開く' : '畳む');
      toggleBtn.type = 'button';
      toggleBtn.addEventListener('click', () => {
        collapsed = !collapsed;
        renderPanel(panel);
      });

      navBox.append(prevBtn, nextBtn, toggleBtn);
      header.append(titleSpan, navBox);
      panel.appendChild(header);

      if (collapsed) return;

      const makeField = (label: string, value: string, btnLabel: string, mono = false) => {
        const wrap = el('div', { marginBottom: '8px' });
        wrap.appendChild(el('div', { color: '#9ca3af', fontSize: '11px' }, label));
        const box = el(
          'div',
          {
            background: '#0f131c',
            padding: '5px 7px',
            borderRadius: '4px',
            margin: '2px 0',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
            fontSize: mono ? '10px' : '12px',
          },
          value,
        );
        wrap.appendChild(box);
        wrap.appendChild(copyBtn(btnLabel, () => value));
        return wrap;
      };

      panel.appendChild(makeField(`タイトル (Mission #${cur.order})`, cur.title, 'タイトルをコピー'));
      panel.appendChild(makeField('説明文', cur.description, '説明文をコピー'));
      panel.appendChild(makeField('メダル画像パス', cur.imagePath, '画像パスをコピー', true));

      const wpWrap = el('div', { marginBottom: '8px' });
      wpWrap.appendChild(
        el(
          'div',
          { color: '#9ca3af', fontSize: '11px' },
          `予定ウェイポイント (${cur.waypoints.length}件 / ${cur.missionType})`,
        ),
      );
      const list = el('ol', { paddingLeft: '18px', margin: '4px 0' });
      for (const w of cur.waypoints) {
        const li = el('li', { marginBottom: '6px' });
        li.appendChild(el('div', { fontWeight: '700' }, w.name));
        const coordText = `${w.lat.toFixed(6)}, ${w.lng.toFixed(6)}`;
        const coordBtn = el(
          'button',
          {
            cursor: 'pointer',
            background: 'transparent',
            border: 'none',
            padding: '0',
            color: '#93c5fd',
            fontSize: '11px',
            textDecoration: 'underline',
          },
          `${coordText} (${w.action}) [座標コピー]`,
        );
        coordBtn.type = 'button';
        coordBtn.addEventListener('click', () => {
          navigator.clipboard?.writeText(coordText).catch(() => {});
        });
        li.appendChild(coordBtn);
        list.appendChild(li);
      }
      wpWrap.appendChild(list);
      panel.appendChild(wpWrap);

      panel.appendChild(
        el(
          'div',
          {
            fontSize: '11px',
            color: '#fbbf24',
            borderTop: '1px solid #334155',
            paddingTop: '6px',
          },
          '※最終 Submit は必ず内容を目視確認してから手動で押してください。',
        ),
      );
    };

    const ensureMounted = () => {
      if (!location.hostname.includes('ingress.com')) return;
      if (!document.body) return;
      if (document.getElementById('ihm-helper-panel')) return;

      const panel = el('div', {
        position: 'fixed',
        top: '12px',
        right: '12px',
        width: '340px',
        maxHeight: '85vh',
        overflowY: 'auto',
        zIndex: '2147483647',
        background: '#161b26',
        color: '#f5f2eb',
        border: '1px solid #d4a359',
        borderRadius: '10px',
        padding: '12px',
        fontFamily: 'sans-serif',
        fontSize: '12px',
        lineHeight: '1.45',
        boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
      });
      panel.id = 'ihm-helper-panel';
      document.body.appendChild(panel);
      renderPanel(panel);
    };

    if (document.readyState === 'loading') {
      window.addEventListener('DOMContentLoaded', ensureMounted);
    } else {
      ensureMounted();
    }
    setInterval(ensureMounted, 1500);
  }, payloads);

  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto('https://missions.ingress.com/', { waitUntil: 'domcontentloaded' });

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('作業が終わったら、このターミナルで Enter キーを押すとブラウザを閉じます。');
  await rl.question('');
  rl.close();
  await context.close();
}
