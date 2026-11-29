#!/usr/bin/env node
import { Command } from 'commander';
import { runStatus } from './commands/status.js';
import { runValidate } from './commands/validate.js';
import { runDiscover } from './commands/discover.js';
import { runSlice } from './commands/slice.js';
import { runCreator } from './commands/creator.js';
import { runBannergress } from './commands/bannergress.js';

const program = new Command();

program
  .name('ihm')
  .description('Ingress 歴史バナーミッション制作自動化 CLI')
  .version('0.1.0');

program
  .command('status')
  .description('全ミッションの進捗・ステータス一覧を表示')
  .action(runStatus);

program
  .command('validate')
  .description('missions/ 配下の YAML スキーマとアセット整合性を検証')
  .action(runValidate);

program
  .command('discover')
  .description('Wikipedia と OpenStreetMap から対象エリアの歴史スポットを収集')
  .argument('[areaId]', 'docs/areas.yaml に定義されたエリアID')
  .option('--list', '登録済みエリア一覧を表示')
  .option('--radius <meters>', '検索半径（メートル）')
  .action(runDiscover);

program
  .command('slice')
  .description('バナー原画を 512x512 PNG (6連/12連) に分割し円形プレビューを生成')
  .argument('<slug>', 'ミッションの slug')
  .option('--input <path>', '入力画像のパス（省略時は assets/banner-raw.png）')
  .action(runSlice);

program
  .command('creator')
  .description('公式 Ingress Mission Creator をブラウザで開き、ポータル紐付けと下書き入力を半自動支援')
  .argument('<slug>', 'ミッションの slug')
  .option('--mission <order>', '特定のミッション番号だけ対象にする')
  .action(runCreator);

program
  .command('bannergress')
  .description('Bannergress をブラウザで開き、連作バナー登録を半自動支援')
  .argument('<slug>', 'ミッションの slug')
  .action(runBannergress);

program.parseAsync(process.argv).catch((err) => {
  console.error('エラー:', err instanceof Error ? err.message : err);
  process.exit(1);
});
