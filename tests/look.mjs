import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage();
p.on("pageerror", console.log);
await p.goto(process.env.URL || "http://127.0.0.1:5193", {
  waitUntil: "networkidle",
});
for (const width of [1440, 390, 1180]) {
  await p.setViewportSize({ width, height: 940 });
  await p.screenshot({ path: "/tmp/pilar" + width + ".png" });
}
await b.close();
