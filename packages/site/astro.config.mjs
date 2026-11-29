import { defineConfig } from 'astro/config';

const base = process.env.SITE_BASE ?? '/ingress-history-missions';
const site = process.env.SITE_URL ?? 'https://ndub-.github.io';

export default defineConfig({
  site,
  base,
  output: 'static',
});
