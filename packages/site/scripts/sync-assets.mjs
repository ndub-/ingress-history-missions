import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(siteDir, '..', '..');
const missionsDir = path.join(repoRoot, 'missions');
const publicMissionsDir = path.join(siteDir, 'public', 'missions');

fs.mkdirSync(publicMissionsDir, { recursive: true });

if (fs.existsSync(missionsDir)) {
  for (const entry of fs.readdirSync(missionsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('_') || entry.name.startsWith('.')) {
      continue;
    }
    const srcAssets = path.join(missionsDir, entry.name, 'assets');
    if (!fs.existsSync(srcAssets)) continue;

    const destAssets = path.join(publicMissionsDir, entry.name);
    fs.rmSync(destAssets, { recursive: true, force: true });
    fs.cpSync(srcAssets, destAssets, { recursive: true });
    console.log(`[sync-assets] ${entry.name} -> public/missions/${entry.name}`);
  }
}
