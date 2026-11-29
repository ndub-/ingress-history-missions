import fs from 'node:fs';
import { chromium, type BrowserContext } from 'playwright';

/**
 * Google ログインの「このブラウザまたはアプリは安全でない可能性があります」ブロックを回避するため、
 * 通常の Google Chrome / Edge チャンネルを優先し、自動化検知フラグを抑制して起動する。
 */
export async function launchUserBrowser(
  profileDir: string,
  preferredChannel?: 'chrome' | 'msedge' | 'chromium',
): Promise<BrowserContext> {
  fs.mkdirSync(profileDir, { recursive: true });

  const baseOptions = {
    headless: false,
    viewport: null as null,
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--disable-blink-features=AutomationControlled', '--start-maximized'],
  };

  const candidates: Array<'chrome' | 'msedge' | undefined> =
    preferredChannel === 'chromium'
      ? [undefined]
      : preferredChannel
        ? [preferredChannel, undefined]
        : ['chrome', 'msedge', undefined];

  let lastError: unknown;
  for (const channel of candidates) {
    try {
      const context = await chromium.launchPersistentContext(profileDir, {
        ...baseOptions,
        ...(channel ? { channel } : {}),
      });
      console.log(`ブラウザ起動成功: ${channel ?? 'playwright-chromium'}`);
      return context;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
