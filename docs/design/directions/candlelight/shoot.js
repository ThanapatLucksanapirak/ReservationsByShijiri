// Screenshots for the Candlelight comps. Run: node shoot.js [name ...]
const { chromium } = require(require.resolve("playwright", { paths: ["/home/user/ReservationsByShijiri/web", __dirname] }));
const path = require("path");
const dir = __dirname;
const shots = [
  { name: "guest-when", file: "guest-when.html", w: 390, h: 844 },
  { name: "guest-when-full", file: "guest-when.html", w: 390, h: 844, full: true },
  { name: "guest-when-photo", file: "guest-when.html?photo=1", w: 390, h: 844 },
  { name: "guest-reserve", file: "guest-reserve.html", w: 390, h: 844 },
  { name: "guest-reserve-full", file: "guest-reserve.html", w: 390, h: 844, full: true },
  { name: "guest-reserve-error", file: "guest-reserve.html?state=error", w: 390, h: 844 },
  { name: "guest-confirmed", file: "guest-confirmed.html", w: 390, h: 844 },
  { name: "guest-confirmed-full", file: "guest-confirmed.html", w: 390, h: 844, full: true },
  { name: "host-floor", file: "host-floor.html", w: 1180, h: 820 },
  { name: "host-floor-day", file: "host-floor.html?theme=light", w: 1180, h: 820 },
  { name: "admin", file: "admin.html", w: 1440, h: 900 },
];
(async () => {
  const only = process.argv.slice(2);
  const browser = await chromium.launch();
  for (const s of shots) {
    if (only.length && !only.some((o) => s.name.startsWith(o))) continue;
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("file://" + path.join(dir, s.file));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    if (s.full) await page.evaluate(() => document.querySelectorAll(".bar").forEach((b) => (b.style.position = "static")));
    const report = await page.evaluate(() => {
      const fonts = [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family} ${f.weight}`);
      const over = [...document.querySelectorAll("body *")].filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === "visible" && el.clientWidth > 0 && !["svg","path"].includes(el.tagName.toLowerCase())).map((el) => el.className || el.tagName).slice(0, 5);
      return { fonts: [...new Set(fonts)].join(", "), docW: document.documentElement.scrollWidth, over };
    });
    await page.screenshot({ path: path.join(dir, s.name + ".png"), fullPage: !!s.full });
    console.log(s.name, JSON.stringify(report));
    await ctx.close();
  }
  await browser.close();
})();
