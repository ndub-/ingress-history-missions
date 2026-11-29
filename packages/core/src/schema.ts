import { z } from 'zod';

export const MissionStatusSchema = z.enum([
  'idea',
  'planned',
  'assets_ready',
  'submitted',
  'live',
  'bannergress_registered',
  'published',
]);

export type MissionStatus = z.infer<typeof MissionStatusSchema>;

export const WaypointSchema = z.object({
  name: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  /** Ingress Mission Creator 上で紐付けた実ポータル名（未紐付けなら省略可） */
  portalName: z.string().optional(),
  /** Ingress ポータル GUID（任意） */
  portalGuid: z.string().optional(),
  /** アクション種別（基本は hack） */
  action: z.enum(['hack', 'capture', 'passphrase', 'field_trip']).default('hack'),
  /** 歴史スポットとしての見どころ解説（サイト地図ポップアップ＆記事用） */
  spotSummary: z.string().optional(),
  /** 関連する時代タグ */
  era: z.string().optional(),
  /** 史跡・見どころのハイライトとして強調表示するか */
  isHighlight: z.boolean().default(false),
});

export type Waypoint = z.infer<typeof WaypointSchema>;

export const SubMissionSchema = z.object({
  /** ミッション番号 (1〜6 または 1〜12) */
  order: z.number().int().min(1).max(24),
  /** Mission Creator に登録するタイトル */
  title: z.string().min(1).max(50),
  /** Mission Creator に登録する説明文 */
  description: z.string().min(1).max(200),
  /** 順番指定（基本 sequential） */
  missionType: z.enum(['sequential', 'any_order', 'hidden']).default('sequential'),
  /** このミッションのウェイポイント一覧（通常6個前後） */
  waypoints: z.array(WaypointSchema).min(1),
  /** 公開後に付与される Ingress Mission ID */
  ingressMissionId: z.string().optional(),
  /** Mission Creator 提出ステータス */
  creatorStatus: z.enum(['draft', 'submitted', 'live']).default('draft'),
});

export type SubMission = z.infer<typeof SubMissionSchema>;

export const BannerMissionSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  status: MissionStatusSchema.default('idea'),
  areaId: z.string().min(1),
  areaLabel: z.string().min(1),
  corridor: z.string().min(1),
  startStation: z.string().min(1),
  endStation: z.string().min(1),
  /** 歴史時代タグ（例: 江戸時代, 幕末, 明治） */
  eras: z.array(z.string()).min(1),
  /** 歴史テーマタグ（例: 新選組, 白みりん） */
  themes: z.array(z.string()).min(1),
  /** バナー構成（6連=6, 12連=12） */
  bannerCount: z.union([z.literal(6), z.literal(12)]).default(6),
  /** 散歩好き向けの概要文 */
  summary: z.string().min(1),
  /** おすすめの季節・時間帯・歩き方メモ */
  walkingTips: z.array(z.string()).default([]),
  /** 推定所要時間（分）。未指定なら距離から自動算出 */
  estimatedMinutes: z.number().int().positive().optional(),
  /** Bannergress の公開 URL（登録後に記入） */
  bannergressUrl: z.string().url().optional(),
  /** バナーアートの説明・制作メモ */
  bannerArtCaption: z.string().optional(),
  /** 作成日・更新日 */
  createdAt: z.string(),
  updatedAt: z.string(),
  /** 各ミッション定義（1..bannerCount） */
  missions: z.array(SubMissionSchema).min(1),
});

export type BannerMission = z.infer<typeof BannerMissionSchema>;

export const AreaDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  corridor: z.string().min(1),
  station: z.string().min(1),
  lat: z.number(),
  lng: z.number(),
  radiusMeters: z.number().int().positive().default(1500),
  themes: z.array(z.string()).default([]),
  notes: z.string().optional(),
});

export const AreasFileSchema = z.object({
  areas: z.array(AreaDefinitionSchema),
});

export type AreaDefinition = z.infer<typeof AreaDefinitionSchema>;
