// (v121) The LRCLIB lyrics search also runs in the other script: a song stored under 演員 is found by typing 演员 and
// the other way round; results are merged without duplicates, the typed form's first.
// Serve docs/ on 8765 first (see README).
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const URL0 = "http://localhost:8765/";
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const st = JSON.stringify({ v: 1, updatedAt: Date.now(), placed: true, skills: null, items: {}, recent: {}, log: {}, bank: {}, reads: {},
  gen: { ladder: [], passages: [], sen: [], mine: [], listen: [] }, best: { combo: 0 } });
const R = (id, t, a) => ({ id, trackName: t, artistName: a, albumName: "", duration: 260, syncedLyrics: "[00:01.00]" + t });
// the fake LRCLIB: each song is stored in one script only (3 in both); matching is on the text as written
const DB = [R(1, "演员", "薛之谦"), R(2, "演員", "薛之謙"), R(3, "演员 (Live)", "薛之谦")];
const DB_T = [R(3, "演员 (Live)", "薛之谦")];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  await ctx.addInitScript(s => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", 1); localStorage.setItem("zwlgf:state:v1", s); } }, st);
  const asked = []; let failTrad = false;
  await ctx.route("https://lrclib.net/**", r => {
    const u = new URL(r.request().url()), q = u.searchParams.get("q") || u.searchParams.get("track_name") || "", a = u.searchParams.get("artist_name") || "";
    asked.push(q + (a ? "|" + a : ""));
    const trad = /[員謙]/.test(q + a);
    if (trad && failTrad) return r.fulfill({ status: 500, headers: { "access-control-allow-origin": "*" }, body: "x" });
    let out = DB.filter(x => x.trackName.includes(q) && (!a || x.artistName === a));
    if (trad) out = out.concat(DB_T);
    return r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: JSON.stringify(out) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", e => { console.log("PAGE ERROR", e.message); fails++; });
  await page.goto(URL0); await page.waitForFunction(() => !document.querySelector("#tabs").hidden);
  await page.click('#tabs button[data-tab="listen"]'); await page.waitForSelector("#ladd"); await page.click("#ladd");
  await page.waitForSelector("#lrq");
  const search = async (q, a) => {
    asked.length = 0;
    await page.fill("#lrq", q); await page.fill("#lra", a || "");
    await page.click("#lrgo");
    await page.waitForFunction(() => !document.querySelector("#lrgo").disabled);
    return (await page.locator("[data-lr] b").first().count()) ? await page.locator("[data-lr] .zh b").allTextContents() : [];
  };

  let rows = await search("演员");
  ok(asked.includes("演员") && asked.includes("演員") && asked.length === 2, "simplified title: searched as typed and in traditional: " + asked.join(", "));
  ok(rows.join(",") === "演员,演员 (Live),演員", "both scripts' results, typed form's first, no duplicates: " + rows.join(","));

  rows = await search("演員");
  ok(asked.length === 0, "both searches were remembered from the first time (no new requests)");
  ok(rows[0] === "演員" && rows.includes("演员") && rows.length === 3, "traditional typed: its own result first: " + rows.join(","));

  rows = await search("演员", "薛之谦");
  ok(asked.includes("演员|薛之谦") && asked.includes("演員|薛之謙"), "the artist is converted along with the title: " + asked.join(", "));
  ok(rows.includes("演員"), "the traditional-only entry is found with a simplified artist");

  rows = await search("Lemon");
  ok(asked.length === 1, "no Chinese: one search only");

  failTrad = true;
  rows = await search("员");
  ok(asked.includes("員") && rows.length === 2 && !(await page.locator("#lrgo ~ span.small").filter({ hasText: "LRCLIB" }).count()), "one of the searches failing still shows the other's results, no error");

  // picking a result still fills in the lyrics
  await page.locator("[data-lr]").first().click();
  ok(/演员/.test(await page.inputValue("#ltr")), "choosing a merged result fills in its lyrics");

  await browser.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
