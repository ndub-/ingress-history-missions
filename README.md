# 歴史さんぽ帖 — Ingress 歴史バナーミッション自動化ワークフロー

流山〜つくばエクスプレス〜新御徒町〜都営大江戸線〜新宿西口〜丸の内線〜新中野（および各駅から30分圏内）を対象に、**歴史テーマの Ingress バナーミッション**（6連／12連）を制作・公開するための自動化ワークフロー＆歴史まち歩き紹介サイトです。

Ingress をしない散歩好き（伊能忠敬界隈）の方にも楽しんでいただける歴史まち歩きガイドを公開し、自然な導線で Ingress バナーミッションの魅力も紹介する構成になっています。

## ワークフロー全体像

1. **ネタ収集 (`npm run mission:discover`)**
   - `docs/areas.yaml` の対象エリアから Wikipedia GeoSearch API と OpenStreetMap Overpass API で歴史スポットを自動収集。
2. **ルート設計・歴史記事執筆・バナー原画生成（AI エージェント：Antigravity + Gemini）**
   - 収集したスポットから駅発着 2〜3km（6連）／4〜6km（12連）の一筆書き徒歩ルートを設計し、`missions/<slug>/mission.yaml` と `story.md` を作成。
   - 著作権クリアなオリジナル和風アート `assets/banner-raw.png` を生成（または手持ち画像を配置）。
3. **バナー画像分割＆円形プレビュー生成 (`npm run mission:slice -- <slug>`)**
   - Sharp で 512×512 PNG（Ingress のメダル並び順：1=右下 → 6=左下…）に自動分割し、円形メダルプレビュー `assets/preview.png` を生成。
4. **公式 Mission Creator 半自動登録 (`npm run mission:creator -- <slug>`)**
   - Playwright の永続ブラウザプロファイルで Mission Creator を開き、フローティング補助パネルからタイトル・説明・分割画像パス・予定座標を参照しながらポータル紐付け＆入力（ログインと最終 Submit は手動確認）。
5. **Bannergress 半自動登録 (`npm run mission:bannergress -- <slug>`)**
   - 審査通過・公開後、Bannergress への連作登録を補助パネル付きブラウザで実施し、`bannergressUrl` を `mission.yaml` に記録。
6. **紹介ウェブサイト自動公開（Astro + GitHub Pages）**
   - `main` ブランチへ push すると GitHub Actions が自動で Astro サイトをビルドし、GitHub Pages に公開します。

## セットアップ & コマンド一覧

```bash
npm install
npm run build:core

# 対象エリア一覧を表示
npm run mission:discover -- --list

# 指定エリアの歴史スポットを収集
npm run mission:discover -- nagareyama-honcho

# バナー原画を 512x512 PNG に分割＆プレビュー生成
npm run mission:slice -- nagareyama-shinsengumi

# 全ミッションの進捗一覧・スキーマ検証
npm run mission:status
npm run mission:validate

# 公式 Mission Creator / Bannergress 半自動登録（ローカル環境でブラウザ起動）
npm run mission:creator -- nagareyama-shinsengumi
npm run mission:bannergress -- nagareyama-shinsengumi

# 紹介ウェブサイトのローカル確認・ビルド
npm run site:dev
npm run build:site
```

## ディレクトリ構成

- `docs/areas.yaml`: 対象エリア定義（流山・新中野・通勤ルート・30分圏内駅リスト）
- `missions/<slug>/`: ミッションごとの定義 (`mission.yaml`)・歴史コラム (`story.md`)・画像アセット (`assets/`)
- `packages/core/`: 共通 Zod スキーマ、距離・所要時間算出、Ingress バナー並び順計算
- `packages/cli/`: ネタ収集、画像分割、Playwright 半自動登録 CLI
- `packages/site/`: 散歩好き向け歴史まち歩き紹介サイト（Astro + Leaflet/OSM）
