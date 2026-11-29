import { findRepoRoot, loadAllMissions } from '@ihm/core';

export async function runValidate(): Promise<void> {
  const repoRoot = findRepoRoot();
  const missions = loadAllMissions(repoRoot);
  let errorCount = 0;

  if (missions.length === 0) {
    console.log('検証対象のミッションがありません。');
    return;
  }

  for (const item of missions) {
    const m = item.mission;
    const issues: string[] = [];

    if (m.missions.length !== m.bannerCount) {
      issues.push(`missions 件数 (${m.missions.length}) が bannerCount (${m.bannerCount}) と一致しません`);
    }

    const orders = m.missions.map((s) => s.order).sort((a, b) => a - b);
    for (let i = 0; i < orders.length; i++) {
      if (orders[i] !== i + 1) {
        issues.push(`ミッション番号が連番ではありません: ${orders.join(', ')}`);
        break;
      }
    }

    if (m.status !== 'idea' && m.status !== 'planned') {
      if (!item.hasRawBanner) issues.push('assets/banner-raw.png が存在しません');
      if (item.sliceFiles.length < m.bannerCount) {
        issues.push(`分割画像が不足しています (${item.sliceFiles.length}/${m.bannerCount})`);
      }
      if (!item.hasPreview) issues.push('assets/preview.png が存在しません');
    }

    if (issues.length === 0) {
      console.log(`✓ ${m.slug}: OK`);
    } else {
      errorCount += issues.length;
      console.error(`✗ ${m.slug}:`);
      for (const issue of issues) {
        console.error(`    - ${issue}`);
      }
    }
  }

  if (errorCount > 0) {
    process.exitCode = 1;
  } else {
    console.log('\nすべてのミッション定義は正常です。');
  }
}
