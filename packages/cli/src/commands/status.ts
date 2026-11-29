import {
  estimateWalkingDistanceKm,
  estimateWalkingMinutes,
  findRepoRoot,
  loadAllMissions,
} from '@ihm/core';

export async function runStatus(): Promise<void> {
  const repoRoot = findRepoRoot();
  const missions = loadAllMissions(repoRoot);

  if (missions.length === 0) {
    console.log('登録されているミッションはまだありません (missions/<slug>/mission.yaml)');
    return;
  }

  console.log('\n=== Ingress 歴史バナーミッション 進捗一覧 ===\n');
  for (const item of missions) {
    const m = item.mission;
    const dist = estimateWalkingDistanceKm(m);
    const mins = estimateWalkingMinutes(m);
    const totalWps = m.missions.reduce((acc, sub) => acc + sub.waypoints.length, 0);
    const linkedPortals = m.missions.reduce(
      (acc, sub) => acc + sub.waypoints.filter((w) => Boolean(w.portalName)).length,
      0,
    );

    console.log(`[${m.status.toUpperCase()}] ${m.title} (${m.slug})`);
    console.log(`  エリア: ${m.areaLabel} | 発着: ${m.startStation} → ${m.endStation}`);
    console.log(`  構成: ${m.bannerCount}連 (${m.missions.length}件定義) | 距離: 約${dist}km / 約${mins}分`);
    console.log(
      `  アセット: 原画=${item.hasRawBanner ? 'OK' : '未'} / 分割=${item.sliceFiles.length}/${m.bannerCount} / プレビュー=${item.hasPreview ? 'OK' : '未'} / 記事=${item.storyMarkdown.length > 0 ? 'OK' : '未'}`,
    );
    console.log(`  ポータル紐付け: ${linkedPortals}/${totalWps} | Bannergress: ${m.bannergressUrl ?? '未登録'}`);
    console.log('');
  }
}
