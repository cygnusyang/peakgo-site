#!/usr/bin/env node
// 生成 assets/og-card.png（1200x630）：把 tools/og-card.html 按 1:1 渲染后截图。
// 分享卡上的文案是首屏文案的副本，改 index.html 首屏就重跑一次：
//   node tools/make-og-card.mjs
// 依赖本机 Playwright；没有则跳过（exit 0），不因缺依赖误红。
import { existsSync } from 'node:fs';
const PW = '/opt/homebrew/lib/node_modules/playwright';
if (!existsSync(PW)) { console.log('  skip  未安装 Playwright'); process.exit(0); }
const { chromium } = (await import(PW + '/index.js')).default ?? await import(PW + '/index.js');

const b = await chromium.launch({ args: ['--no-sandbox'] });
const page = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto('file://' + process.cwd() + '/tools/og-card.html', { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(150);
await page.screenshot({ path: 'assets/og-card.png', clip: { x: 0, y: 0, width: 1200, height: 630 } });
await b.close();
console.log('  ok    assets/og-card.png 1200x630');
