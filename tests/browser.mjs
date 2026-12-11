import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage(),
    errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(process.env.TRACEVERSE_URL || "http://127.0.0.1:5188");
  await page.waitForLoadState("networkidle");
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const click = (name) => button(name).click();
  for (const route of [
    "Code DNA",
    "Architecture Map",
    "Live Replay",
    "Impact Analysis",
  ]) {
    await click(route);
    await page.locator("main h1").waitFor();
    assert.equal(await page.locator(".breadcrumb strong").innerText(), route);
  }
  await click("AI Assistant");
  await page.getByLabel("Question").fill("checkout");
  await page.locator(".ai-input button").click();
  await click("[orders.py:3]");
  assert.match(
    await page.locator(".active-code-line").innerText(),
    /def checkout/,
  );
  for (const part of [
    ".explorer-stats",
    ".graph-panel",
    ".studio-node.chosen",
    ".explorer-toolbar",
  ])
    await page.locator(part).first().waitFor();
  await click("Code Detective");
  await page.getByLabel("Source file").selectOption("db.py");
  await page.locator(".detective-issue").first().waitFor();
  await page.getByLabel("Source file").selectOption(":paste");
  await page.getByLabel("Pasted code").fill("def f(x):\n    return x/0");
  await page.getByText("Division by zero", { exact: true }).first().waitFor();
  await page.getByLabel("Pasted code").fill("def f(x):\n    return x");
  await page.getByText("0 issues — Healthy").waitFor();
  await click("Detective Challenges");
  await click("Hint");
  await page.locator("article button").first().click();
  await page
    .getByText(/Correct\.|Answer:/)
    .first()
    .waitFor();
  await click("Inspect in Code Explorer");
  await page.locator(".active-code-line").waitFor();
  await click("Reports");
  await page.locator(".report-document").waitFor();
  await page.getByAltText("Architecture preview").waitFor();
  for (const format of ["SVG", "PNG", "HTML", "MD", "TXT", "JSON"]) {
    await click("." + format);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator(".report-download").click(),
    ]);
    const bytes = await readFile(await download.path());
    assert.ok(bytes.length > 100);
    if (format === "PNG") assert.equal(bytes.toString("ascii", 1, 4), "PNG");
    if (format === "JSON")
      assert.equal(JSON.parse(bytes).project, "e-commerce-api");
    if (format === "HTML") {
      const offline = await browser.newPage();
      await offline.setContent(bytes.toString());
      await offline.locator("[data-id]").first().click();
      assert.match(await offline.locator("#details").innerText(), /def /);
      await offline.getByPlaceholder("Search symbols").fill("checkout");
      await offline.getByText("Zoom in").click();
      await offline.close();
    }
  }
  await click("Overview");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "hello.py",
      mimeType: "text/plain",
      buffer: Buffer.from("def hello():\n    return 1"),
    });
  await page.getByText("Parsed", { exact: true }).waitFor();
  await click("AI Assistant");
  await click("Explain hello");
  await page.locator(".ai-input button").click();
  await click("[hello.py:1]");
  assert.match(
    await page.locator(".active-code-line").innerText(),
    /def hello/,
  );
  for (const project of [
    "e-commerce-api",
    "payment-service",
    "legacy-ledger",
  ]) {
    await click("Overview");
    await click("Open " + project);
    await page
      .getByRole("button", { name: "Focus Graph", exact: true })
      .waitFor();
    if(project==="e-commerce-api"){
      await click("Play Graph");
      const inspector=page.locator(".replay-inspector");
      const control=name=>inspector.getByRole("button",{name,exact:true});
      await control("Pause").click();
      await inspector.getByLabel("Entry").selectOption({label:"checkout · orders.py"});
      await control("Pause").click();
      await control("Next").click();
      await control("False").click();
      assert.match(await inspector.locator("code.current").innerText(),/if total/);
      assert.match(await inspector.locator("p").innerText(),/false branch/);
      await control("True").click();
      await control("Next").click();
      await control("Next").click();
      assert.equal(await inspector.locator("h3").innerText(),"charge_card");
      assert.match(await inspector.locator("code.current").innerText(),/def charge_card/);
      assert.match(await inspector.locator("p").innerText(),/Enters charge_card/);
      assert.ok(await page.locator("path.studio-pulse").count()>0);
      await page.getByLabel("Close inspector").click();
    }
    await page.locator(".studio-node").first().click();
    if (project === "e-commerce-api") {
      await click("Fullscreen");
      await page.locator(".studio-stage:fullscreen").waitFor();
      const checkAnchor = async () => {
        const node = await page.locator(".studio-node.chosen").boundingBox();
        const popup = await page.locator(".studio-overlay").boundingBox();
        assert.ok(popup.x < node.x + node.width && popup.x + popup.width > node.x);
        assert.ok(Math.min(Math.abs(popup.y-node.y-node.height),Math.abs(node.y-popup.y-popup.height)) < 12);
      };
      await checkAnchor();
      await click("Zoom in");
      await checkAnchor();
      await click("Exit fullscreen");
      await page.locator(".studio-stage:fullscreen").waitFor({state:"detached"});
      await page.locator(".studio-node").nth(1).click();
      await checkAnchor();
    }
    await page.getByRole("button", { name: "Open in Split Editor" }).click();
    await page.locator(".code-panel").waitFor();
    await click("Focus Graph");
    await click("Blast Radius");
    await page.locator(".studio-overlay").waitFor();
    await click("Detective");
    await click("Ask AI");
    await click("Explain selected node");
    await page
      .locator(".studio-overlay button")
      .filter({ hasText: /^\[/ })
      .first()
      .waitFor();
    await click("Architecture Map");
    const count = await page.locator(".studio-node").count();
    await page.locator(".studio-node").first().click();
    assert.ok((await page.locator(".studio-node").count()) > count);
    await page.locator(".studio-node").first().click();
    assert.equal(await page.locator(".studio-node").count(), count);
    await click("3D Code City");
    await page.locator(".city-frame canvas").waitFor();
    await click("Live Replay");
    await page
      .getByLabel("Entry function")
      .selectOption({
        label: {
          "e-commerce-api": "checkout",
          "payment-service": "pay",
          "legacy-ledger": "RUN-BATCH",
        }[project],
      });
    for (let i = 0; i < 12 && !(await button("False").count()); i++)
      await click("Next step");
    await click("False");
    await page
      .getByRole("heading", { name: "Simulated payload diff" })
      .waitFor();
    for (const [route, selector] of [
      ["Code DNA", ".dna-metrics"],
      ["Impact Analysis", ".studio-columns"],
      ["AI Assistant", ".ai-side-note"],
      ["Code Detective", ".detective-workspace"],
      ["Reports", ".report-document"],
    ]) {
      await click(route);
      await page.locator(selector).waitFor();
      if (route === "Reports")
        assert.ok((await page.locator(selector).innerText()).includes(project));
    }
    await click("Overview");
    assert.ok(
      (await page.locator(".metrics-grid").innerText()).includes(project),
    );
  }
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Search symbols or files").fill("POST-ENTRY");
  await page.keyboard.press("Enter");
  await page.locator(".studio-node.chosen").waitFor();
  assert.ok(
    (await page.locator(".studio-node.chosen").innerText()).includes(
      "POST-ENTRY",
    ),
  );
  assert.deepEqual(errors, []);
  console.log("Browser flows passed including all six downloads.");
} finally {
  await browser.close();
}
