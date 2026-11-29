import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import {
  AreasFileSchema,
  BannerMissionSchema,
  type AreaDefinition,
  type BannerMission,
} from './schema.js';

export interface LoadedMission {
  mission: BannerMission;
  dirPath: string;
  yamlPath: string;
  storyPath: string;
  storyMarkdown: string;
  assetsDir: string;
  hasRawBanner: boolean;
  hasPreview: boolean;
  sliceFiles: string[];
}

export function findRepoRoot(startDir: string = process.cwd()): string {
  let current = path.resolve(startDir);
  while (true) {
    if (
      fs.existsSync(path.join(current, 'missions')) &&
      fs.existsSync(path.join(current, 'docs', 'areas.yaml'))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      throw new Error(`リポジトリルートが見つかりません (開始位置: ${startDir})`);
    }
    current = parent;
  }
}

export function loadAreas(repoRoot: string = findRepoRoot()): AreaDefinition[] {
  const areasPath = path.join(repoRoot, 'docs', 'areas.yaml');
  const raw = fs.readFileSync(areasPath, 'utf-8');
  const parsed = YAML.parse(raw);
  return AreasFileSchema.parse(parsed).areas;
}

export function loadMissionBySlug(slug: string, repoRoot: string = findRepoRoot()): LoadedMission {
  const dirPath = path.join(repoRoot, 'missions', slug);
  const yamlPath = path.join(dirPath, 'mission.yaml');
  if (!fs.existsSync(yamlPath)) {
    throw new Error(`ミッション定義が見つかりません: ${yamlPath}`);
  }
  const raw = fs.readFileSync(yamlPath, 'utf-8');
  const parsed = YAML.parse(raw);
  const mission = BannerMissionSchema.parse(parsed);

  const storyPath = path.join(dirPath, 'story.md');
  const storyMarkdown = fs.existsSync(storyPath) ? fs.readFileSync(storyPath, 'utf-8') : '';

  const assetsDir = path.join(dirPath, 'assets');
  const hasRawBanner = fs.existsSync(path.join(assetsDir, 'banner-raw.png'));
  const hasPreview = fs.existsSync(path.join(assetsDir, 'preview.png'));
  const slicesDir = path.join(assetsDir, 'slices');
  const sliceFiles = fs.existsSync(slicesDir)
    ? fs
        .readdirSync(slicesDir)
        .filter((f) => f.endsWith('.png'))
        .sort()
    : [];

  return {
    mission,
    dirPath,
    yamlPath,
    storyPath,
    storyMarkdown,
    assetsDir,
    hasRawBanner,
    hasPreview,
    sliceFiles,
  };
}

export function loadAllMissions(repoRoot: string = findRepoRoot()): LoadedMission[] {
  const missionsRoot = path.join(repoRoot, 'missions');
  if (!fs.existsSync(missionsRoot)) return [];
  const entries = fs.readdirSync(missionsRoot, { withFileTypes: true });
  const loaded: LoadedMission[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('_') || entry.name.startsWith('.')) {
      continue;
    }
    const yamlPath = path.join(missionsRoot, entry.name, 'mission.yaml');
    if (fs.existsSync(yamlPath)) {
      loaded.push(loadMissionBySlug(entry.name, repoRoot));
    }
  }
  return loaded.sort((a, b) => b.mission.updatedAt.localeCompare(a.mission.updatedAt));
}
