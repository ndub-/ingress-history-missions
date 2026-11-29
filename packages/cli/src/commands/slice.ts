import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import {
  findRepoRoot,
  getBannerGridDisplayOrder,
  getBannerTilePosition,
  loadMissionBySlug,
} from '@ihm/core';

const TILE_SIZE = 512;

export async function runSlice(slug: string, options: { input?: string }): Promise<void> {
  const repoRoot = findRepoRoot();
  const loaded = loadMissionBySlug(slug, repoRoot);
  const bannerCount = loaded.mission.bannerCount;
  const cols = 6;
  const rows = bannerCount / cols;

  const inputPath = options.input
    ? path.resolve(options.input)
    : path.join(loaded.assetsDir, 'banner-raw.png');

  if (!fs.existsSync(inputPath)) {
    throw new Error(`元画像が見つかりません: ${inputPath}`);
  }

  const slicesDir = path.join(loaded.assetsDir, 'slices');
  fs.mkdirSync(slicesDir, { recursive: true });

  const canvasWidth = cols * TILE_SIZE;
  const canvasHeight = rows * TILE_SIZE;

  // 元画像を 6:1 または 6:2 キャンバスにクロップ＆リサイズ
  const resizedBuffer = await sharp(inputPath)
    .resize(canvasWidth, canvasHeight, {
      fit: 'cover',
      position: 'centre',
    })
    .png()
    .toBuffer();

  console.log(`\nバナー画像を分割中: ${slug} (${bannerCount}連 / ${canvasWidth}x${canvasHeight}px)...`);

  // Ingress の並び順（1=右下 → 6=左下 → 7=右上 → 12=左上）で切り出して保存
  for (let order = 1; order <= bannerCount; order++) {
    const pos = getBannerTilePosition(order, bannerCount);
    const left = pos.col * TILE_SIZE;
    const top = pos.row * TILE_SIZE;
    const filename = `${String(order).padStart(2, '0')}.png`;
    const outPath = path.join(slicesDir, filename);

    await sharp(resizedBuffer)
      .extract({ left, top, width: TILE_SIZE, height: TILE_SIZE })
      .png()
      .toFile(outPath);

    console.log(`  ✓ ミッション #${String(order).padStart(2, '0')} → ${filename} (row=${pos.row}, col=${pos.col})`);
  }

  // Ingress プロフィール風の円形メダルプレビュー画像を生成
  const medalSize = 180;
  const gap = 18;
  const pad = 28;
  const previewWidth = pad * 2 + cols * medalSize + (cols - 1) * gap;
  const previewHeight = pad * 2 + rows * medalSize + (rows - 1) * gap;

  const circleMaskSvg = Buffer.from(
    `<svg width="${medalSize}" height="${medalSize}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${medalSize / 2}" cy="${medalSize / 2}" r="${medalSize / 2 - 2}" fill="white"/>
    </svg>`,
  );

  const ringOverlaySvg = Buffer.from(
    `<svg width="${medalSize}" height="${medalSize}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${medalSize / 2}" cy="${medalSize / 2}" r="${medalSize / 2 - 3}" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="3"/>
    </svg>`,
  );

  const composites: sharp.OverlayOptions[] = [];
  const displayTiles = getBannerGridDisplayOrder(bannerCount);

  for (const tile of displayTiles) {
    const slicePath = path.join(slicesDir, `${String(tile.missionOrder).padStart(2, '0')}.png`);
    const circularMedal = await sharp(slicePath)
      .resize(medalSize, medalSize)
      .composite([
        { input: circleMaskSvg, blend: 'dest-in' },
        { input: ringOverlaySvg, blend: 'over' },
      ])
      .png()
      .toBuffer();

    composites.push({
      input: circularMedal,
      left: pad + tile.col * (medalSize + gap),
      top: pad + tile.row * (medalSize + gap),
    });
  }

  const previewPath = path.join(loaded.assetsDir, 'preview.png');
  await sharp({
    create: {
      width: previewWidth,
      height: previewHeight,
      channels: 4,
      background: { r: 22, g: 27, b: 38, alpha: 1 },
    },
  })
    .composite(composites)
    .png()
    .toFile(previewPath);

  console.log(`✓ 円形メダルプレビューを生成しました: ${previewPath}\n`);
}
