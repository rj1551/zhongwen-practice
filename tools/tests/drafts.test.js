// (v120) Half-filled forms survive a redraw of the page: the "add your own text" paste box emptied itself when a
// background sync redrew the screen while the learner was filling in the title. Same for "add words" in Progress.
// Serve docs/ on 8765 first (see README).
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const URL0 = "http://localhost:8765/";
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const st = JSON.stringify({ v: 1, updatedAt: Date.now(), placed: true, skills: null, items: {}, recent: {}, log: {}, bank: {}, reads: {},
  gen: { ladder: [], passages: [], sen: [], mine: [], listen: [] }, best: { combo: 0 } });
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  await ctx.addInitScript(s => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", 1); localStorage.setItem("zwlgf:state:v1", s); } }, st);
  const page = await ctx.newPage();
  page.on("pageerror", e => { console.log("PAGE ERROR", e.message); fails++; });
  await page.goto(URL0); await page.waitForFunction(() => !document.querySelector("#tabs").hidden);

  // ---- 1. add your own text: paste, move to the title, background redraw ----
  await page.click('#tabs button[data-tab="read"]');
  await page.waitForSelector("#mineadd"); await page.click("#mineadd");
  await page.waitForSelector("#mtext");
  const TXT = "今天我们去了外滩。\n晚上的风很大，但是灯光很好看。";
  await page.fill("#mtext", TXT);
  await page.click("#mtitle"); await page.keyboard.type("上海");
  ok(await page.evaluate(() => draftOpen()), "a half-filled form counts as being typed in (no background redraw after a sync)");
  await page.evaluate(() => render()); // what a sync used to do
  ok(await page.inputValue("#mtext") === TXT, "the pasted text is still there after a redraw");
  ok(await page.inputValue("#mtitle") === "上海", "the title is still there after a redraw");
  ok(await page.evaluate(() => document.activeElement && document.activeElement.id) === "mtitle", "the title field keeps the focus");
  ok(/字 →/.test(await page.textContent("#mcount")), "the character count is redrawn too");
  await page.keyboard.type("外滩");
  ok(await page.inputValue("#mtitle") === "上海外滩", "typing carries on where it was");
  // a sync bringing a change while the form is open: no redraw
  ok(!(await page.evaluate(() => !busyView() && !draftOpen())), "pullInner's redraw condition is off while the form is filled in");
  // leaving the form on purpose doesn't carry the text anywhere
  await page.click("#back"); await page.waitForSelector("#mineadd");
  await page.click("#mineadd"); await page.waitForSelector("#mtext");
  ok(await page.inputValue("#mtext") === "" && await page.inputValue("#mtitle") === "", "← back and Add again starts empty");
  // saving works as before
  await page.fill("#mtext", TXT); await page.fill("#mtitle", "外滩");
  await page.evaluate(() => render());
  await page.click("#msave"); await page.waitForSelector("#go");
  ok(await page.evaluate(() => (S.gen.mine || []).length === 1 && S.gen.mine[0].title === "外滩"), "the text saves with its title after a redraw");

  // ---- 2. add words (Progress) ----
  await page.click('#tabs button[data-tab="me"]');
  await page.waitForSelector("#bankadd"); await page.click("#bankadd");
  await page.waitForSelector("#aw");
  await page.fill("#aw", "外滩 灯光"); await page.fill("#as", "晚上的灯光很好看。");
  await page.click("#at"); await page.keyboard.type("上海");
  await page.evaluate(() => render());
  ok(await page.inputValue("#aw") === "外滩 灯光" && await page.inputValue("#as") === "晚上的灯光很好看。" && await page.inputValue("#at") === "上海", "add-words fields survive a redraw");

  await browser.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
