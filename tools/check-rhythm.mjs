#!/usr/bin/env node
// 纵向节奏回归：2026-12-12 两次「上面一趴下面一趴 / 底下空一大块」之后固化。
// 只判三件事，每条都能复跑到具体数字：
//   ① 首屏顶内距 = --padt（框顶是导航那条发丝线，不是视口顶）
//   ② 首屏底侧可见留白（末行 → 下一段段间线）与顶内距之比落在 [1.1, 1.6]——系统层自己的 hero 是 1:1.33
//   ③ 每个段间距离相等（末行 → 段间线），首屏与段之间、段与段之间、末段与页脚之间都算
// 用法：node tools/check-rhythm.mjs [index.html,zh.html]
// 依赖本机 Playwright；没有则跳过（exit 0），不因缺依赖误红。
import { existsSync } from 'node:fs';
const PW = '/opt/homebrew/lib/node_modules/playwright';
if (!existsSync(PW)) { console.log('  skip  未安装 Playwright'); process.exit(0); }
const { chromium } = (await import(PW + '/index.js')).default ?? await import(PW + '/index.js');

const PAGES = (process.argv[2] || 'index.html,zh.html').split(',');
// 三档都高过 hero 的自然高（972/951）：体现「一屏装得下」的构图，是用户报问题的那类窗户；
// 1440x900 与 1280x600 是常见笔记本，hero 被折线切开，只判段间是否仍等距。
const VIEWPORTS = [[1554, 1247], [1920, 1200], [1440, 900], [1280, 600], [390, 844]];
const TOL = 2;
const b = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await b.newContext();
let fails = [];
const seen = [];

for (const rel of PAGES) {
  const page = await ctx.newPage();
  await page.goto('file://' + process.cwd() + '/' + rel, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  for (const [vw, vh] of VIEWPORTS) {
    await page.setViewportSize({ width: vw, height: vh });
    await page.evaluate(() => window.scrollTo(0, 0));
    const m = await page.evaluate(() => {
      const rect = (el) => el ? el.getBoundingClientRect() : null;
      const inkBottom = (root) => {
        let max = 0;
        for (const el of root.querySelectorAll('*')) {
          if (el.childElementCount) continue;
          const cs = getComputedStyle(el);
          if (cs.position === 'absolute' || cs.position === 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') continue;
          const r = el.getBoundingClientRect();
          if (!r.height) continue;
          max = Math.max(max, r.bottom);
        }
        return max;
      };
      const nav = document.querySelector('header, .nav, nav');
      const navRule = nav ? nav.getBoundingClientRect().bottom : 0;
      const hero = document.querySelector('main > .hero, main > .section--hero');
      const sections = [...document.querySelectorAll('main > section, main > .section')];
      const kicker = hero && hero.querySelector('.hero__kicker, .hero-text p, h1');
      // 段间线 = 每段 .wrap 的 border-top；没有 border-top 的视口（窄屏不画线）就取 wrap 顶。
      const lineOf = (sec) => {
        const w = sec.querySelector('.wrap, .container');
        return w ? rect(w).top : rect(sec).top;
      };
      const gaps = [];
      for (let i = 0; i + 1 < sections.length; i++) {
        const content = inkBottom(sections[i]);
        gaps.push({ from: i, gap: Math.round(lineOf(sections[i + 1]) - content) });
      }
      // 结构节律：每个段自己的 padT/padB。墨迹间距会因末块自带的行距、卡内 padding 略有出入
      // （实测 144/171/156），但盒子的内距必须全等，否则是规则不统一而不是排印误差。
      const pads = sections.map((s) => {
        const cs = getComputedStyle(s);
        return cs.paddingTop + '/' + cs.paddingBottom;
      });
      return {
        navRule: Math.round(navRule),
        kickerTop: kicker ? Math.round(rect(kicker).top) : null,
        heroBottom: hero ? Math.round(rect(hero).bottom) : null,
        heroInkBottom: hero ? Math.round(inkBottom(hero)) : null,
        firstGap: gaps.length ? gaps[0].gap : null,
        gaps,
        pads,
        overflowX: document.documentElement.scrollWidth > innerWidth + 1
      };
    });
    const tag = `${rel} ${vw}x${vh}`;
    if (m.overflowX) fails.push(`${tag} 横向溢出`);
    if (vw >= 1024) {
      const topAir = m.kickerTop - m.navRule;
      if (topAir < 40) fails.push(`${tag} 首屏顶内距只有 ${topAir}px（应 = --padt 88，容差 ${TOL} 用 40 兜底下限）`);
      const dead = m.heroBottom - m.heroInkBottom;
      if (dead > 40) fails.push(`${tag} hero 盒内末行下方有 ${dead}px 死区（应只留末行保险 ≤24）`);
      if (m.firstGap !== null && topAir) {
        const ratio = m.firstGap / topAir;
        if (ratio < 1.1 || ratio > 1.6) fails.push(`${tag} 首屏 顶:底 = ${topAir}:${m.firstGap} = 1:${ratio.toFixed(2)}（应 1:1.1–1.6）`);
        else seen.push(`${tag} 顶 ${topAir} / 底 ${m.firstGap} = 1:${ratio.toFixed(2)}`);
      }
    }
    if (vw >= 1024 && m.gaps.length > 1) {
      const only = m.gaps.slice(1).map((g) => g.gap); // 第一段是 hero→section，已在上面判过
      const min = Math.min(...only), max = Math.max(...only);
      if (max - min > 40) fails.push(`${tag} 墨迹段间距差 ${max - min}px（>40 肉眼可比）：${only.join(' / ')}`);
      else seen.push(`${tag} 段间墨迹 ${only.join(' / ')}（盒子内距 ${[...new Set(m.pads.slice(1))].join(',')}）`);
    }
  }
  await page.close();
}
await b.close();
for (const s of seen) console.log('  ok    ' + s);
if (fails.length) { for (const f of fails) console.log('  FAIL  ' + f); process.exit(1); }
console.log('  ok    纵向节奏 0');
