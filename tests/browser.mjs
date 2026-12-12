import JSZip from "jszip";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage({viewport:{width:1280,height:800}}),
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
  async function checkFocus() {
    assert.equal(await button("Focus Graph").getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator(".code-panel").count(), 0);
  }
  async function openSource() {
    await checkFocus();
    await page.locator(".studio-overlay").waitFor();
    await click("Open in Split Editor");
    await page.locator(".code-panel .active-code-line").waitFor();
  }
  assert.deepEqual(await page.locator(".sidebar .nav-item").evaluateAll(items=>items.map(i=>i.ariaLabel)),
    ["Overview","Studio","3D Code City","Live Replay"]);
  await page.getByRole("heading",{name:"Analyze a repository"}).waitFor();
  await page.getByLabel("GitHub repository").waitFor();
  await page.getByLabel("Local folder path").waitFor();
  await page.getByRole("heading",{name:"Analyzed Repositories"}).waitFor();
  await button("Select files").waitFor();
  assert.equal(await page.locator(".upload-panel input[type=file][multiple]").count(),2);
  assert.equal(await page.locator(".fingerprint-page").count(),0);
  await click("Studio");
  await checkFocus();
  assert.equal(await page.locator(".breadcrumb strong").innerText(),"Studio");
  await page.locator(".explorer-stats").filter({hasText:"e-commerce-api"}).waitFor();
  await click("Settings");
  await page.getByRole("dialog").filter({hasText:/FastAPI :8000.*(Gemini|Local AST).*Language adapters/}).waitFor();
  await page.keyboard.press("Escape");
  const deep = async mode=>{
    await click(mode);
    await click(mode==="Ask AI"?"Open AI Assistant":"Open Full Analyzer");
    await page.getByRole("dialog").waitFor();
  };
  await deep("Ask AI");
  await page.getByLabel("Question",{exact:true}).fill("checkout");
  await page.locator(".ai-input button").click();
  await click("[orders.py:3]");
  await openSource();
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
  await deep("Detective");
  await page.getByLabel("Source file",{exact:true}).selectOption("db.py");
  await page.locator(".detective-issue").first().waitFor();
  await page.getByLabel("Source file",{exact:true}).selectOption(":paste");
  await page.getByLabel("Pasted code").fill("def f(x):\n    return x/0");
  await page.getByText("Division by zero", { exact: true }).first().waitFor();
  await page.getByLabel("Pasted code").fill("def f(x):\n    return x");
  await page.getByText("No matching findings. This does not guarantee bug-free code.").waitFor();
  await click("Detective Challenges");
  await click("Hint");
  await page.locator("article button").first().click();
  await page
    .getByText(/Correct\.|Answer:/)
    .first()
    .waitFor();
  await click("Inspect in Studio");
  await openSource();
  await page.locator(".active-code-line").waitFor();
  await click("Export");
  await page.locator(".report-document").waitFor();
  await page.locator(".report-template").filter({hasText:/Architecture/}).click();
  await click(".SVG");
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
  await click("Close dialog");
  await click("Overview");
  for (const project of [
    "e-commerce-api",
    "payment-service",
    "legacy-ledger",
  ]) {
    if (project !== "e-commerce-api") {
      const archive = new JSZip();
      if (project === "payment-service") {
        archive.file("api.ts", "import { charge } from './billing';\nexport function pay(amount:number){\n if(amount>0){\n return charge(amount);\n }\n return false;\n}");
        archive.file("billing.ts", "export function charge(amount:number){\n return fetch('/payments',{method:'POST'});\n}");
      } else {
        archive.file("ledger.cbl", [
          "IDENTIFICATION DIVISION.", "PROGRAM-ID. LEDGER.", "PROCEDURE DIVISION.",
          "RUN-BATCH.", "    PERFORM LOAD-ENTRY", "    IF VALID-ENTRY",
          "       PERFORM POST-ENTRY", "    END-IF.", "LOAD-ENTRY.", "    READ LEDGER-FILE.",
          "POST-ENTRY.", "    WRITE AUDIT-RECORD.", "    CALL 'AUDIT'."
        ].map(line=>"       "+line).join("\n"));
        archive.file("audit.cbl","       IDENTIFICATION DIVISION.\n       PROGRAM-ID. AUDIT.\n       PROCEDURE DIVISION.\n       SAVE-AUDIT.\n           WRITE AUDIT-FILE.");
      }
      await page.locator(".upload-panel input[type=file]").first().setInputFiles({
        name:project+".zip",mimeType:"application/zip",buffer:await archive.generateAsync({type:"nodebuffer"})
      });
      await page.locator(".metrics-grid").filter({hasText:project}).waitFor();
      await button("Code DNA for "+project).waitFor();
    }
    await click("Studio");
    if (await page.locator(".studio-overlay").count()) await click("Close inspector");
    await page
      .getByRole("button", { name: "Focus Graph", exact: true })
      .waitFor();
    await checkFocus();
    if(project==="e-commerce-api"){
      const stage=page.locator(".studio-stage");
      await stage.evaluate(el=>el.scrollIntoView({block:"center"}));
      assert.equal(await stage.locator(".studio-node").count(),7);
      assert.equal(await stage.locator('[data-role="module"]').count(),0);
      await stage.locator(".studio-live-pill").filter({hasText:"LIVE FLOW"}).waitFor();
      assert.ok(await stage.locator(".flow-packet animateMotion").count()>0);
      const entry=stage.locator('[data-role="entrypoint"]').first();
      const paths=stage.locator("path.flow-edge");
      assert.equal(await stage.locator(".tier-label").count(),5);
      assert.equal(await stage.locator('[data-role="database"]').count(),1);
      assert.equal(await stage.locator('[data-role="api"]').count(),1);
      assert.equal(await paths.first().evaluate(el=>getComputedStyle(el).animationName),"edge-flow");
      await stage.locator(".studio-node").filter({hasText:"checkout"}).hover();
      assert.equal(await stage.locator(".neighbor").count(),2);
      assert.equal(await stage.locator(".adjacent").count(),2);
      assert.ok(await stage.locator(".dim").count()>0);
      const initial=await entry.boundingBox();
      const route=()=>paths.evaluateAll(items=>items.map(el=>el.getAttribute("d")));
      const original=await route();
      await page.mouse.move(initial.x+35,initial.y+30);
      await page.mouse.down();
      await page.mouse.move(initial.x+50,initial.y+95,{steps:6});
      assert.notDeepEqual(await route(),original);
      await page.mouse.up();
      assert.equal(await stage.locator(".studio-overlay").count(),0);
      await click("Fit");
      assert.deepEqual(await route(),original);
      await click("Zoom in");
      await click("Zoom in");
      await stage.locator(".studio-minimap").click({position:{x:134,y:45}});
      await page.waitForFunction(()=>document.querySelector(".studio-scroll").scrollLeft>0);
      await click("Fit");
      await page.waitForFunction(()=>document.querySelector(".studio-scroll").scrollLeft===0);
      await click("Split View");
      await page.locator(".code-panel").waitFor();
      await click("Focus Graph");
      await click("Auto-Tour");
      const banner=page.locator(".tour-banner");
      const nextStage=()=>banner.getByRole("button",{name:"Next"}).click();
      await banner.filter({hasText:"Stage 1/4 · Entry Point"}).waitFor();
      await banner.filter({hasText:"Stage 2/4"}).waitFor();
      await page.locator(".replay-inspector").filter({hasText:"Step 2 /"}).waitFor();
      await nextStage();
      await banner.filter({hasText:"Stage 3/4 · Highest Impact Symbol"}).waitFor();
      assert.ok(await page.locator("path.studio-pulse").first().evaluate(path=>path.getTotalLength()>0 && getComputedStyle(path).stroke!=="none"));
      await nextStage();
      await banner.filter({hasText:"Stage 4/4 · Code Risk Check"}).waitFor();
      await page.locator(".studio-overlay").filter({hasText:"Detective"}).waitFor();
      await click("Stop Tour");
      await banner.waitFor({state:"detached"});
      await click("Auto-Tour");
      await nextStage();
      await click("Stop Tour");
      await page.locator(".replay-inspector").getByRole("button",{name:"Play",exact:true}).waitFor();
      await click("Close inspector");
      await click("Auto-Tour");
      await click("Source");
      await banner.waitFor({state:"detached"});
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
      await page.locator(".studio-fullscreen svg").waitFor();
      await page.locator(".studio-overlay .chip-stat").first().waitFor();
      await page.locator(".studio-overlay .link-chip").first().waitFor();
      await page.locator(".studio-overlay .primary-action").waitFor();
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
    await checkFocus();
    await click("Blast Radius");
    await page.locator(".studio-overlay").waitFor();
    await click("Detective");
    await page.locator(".studio-overlay").filter({hasText:"Detective"}).waitFor();
    await click("Ask AI");
    await click("Explain selected node");
    await page
      .locator(".studio-overlay button")
      .filter({ hasText: /^\[/ })
      .first()
      .waitFor();
    await click("Module Map");
    const count = await page.locator(".studio-node").count();
    const fileCount = await page.getByLabel("Explorer file").locator("option").count();
    assert.equal(await page.locator(".studio-node[aria-expanded]").count(),fileCount);
    await page.locator(".studio-node").first().click();
    assert.ok((await page.locator(".studio-node").count()) > count);
    assert.equal(await page.locator('[data-role="module"]').count(),fileCount);
    await page.locator(".studio-node").first().click();
    assert.equal(await page.locator(".studio-node").count(), count);
    await page.locator(".studio-node[aria-expanded=false]").first().click();
    await page.locator(".studio-node:not([aria-expanded])").first().click();
    await page.locator(".studio-overlay").waitFor();
    await click("Function Graph");
    await click("3D Code City");
    const canvas = page.locator(".code-city canvas").first();
    await canvas.waitFor({ timeout: 20000 });
    await page.waitForFunction(() => {
      const el = document.querySelector(".code-city canvas");
      return el?.width > 0 && el.height > 0 && el.dataset.engine?.includes("three");
    });
    await page.locator(".city-building-label").first().waitFor();
    await click("Live Replay");
    assert.equal(await button("Visual Execution Replay").getAttribute("aria-pressed"), "true");
    await page.getByRole("heading",{name:"Live Execution Replay"}).waitFor();
    assert.ok(await page.locator("main select").first().isEnabled());
    if (project === "e-commerce-api") {
      const config = page.locator(".replay-config select");
      const entry = config.first();
      await entry.selectOption({index:1});
      assert.equal(await entry.evaluate(el=>el.selectedIndex),1);
      await config.nth(1).selectOption("failure");
      await page.getByLabel("Playback speed").selectOption("4");
      await click("Start Execution");
      await page.getByText("FINISHED",{exact:true}).first().waitFor();
      assert.equal(await page.locator(".replay-play-button").getAttribute("aria-label"),"Play");
    }
    await click("Source-Level Replay");
    await page
      .getByLabel("Entry function")
      .selectOption({
        label: {
          "e-commerce-api": "checkout · orders.py",
          "payment-service": "pay · api.ts",
          "legacy-ledger": "RUN-BATCH · ledger.cbl",
        }[project],
      });
    for (let i = 0; i < 12 && !(await button("False").count()); i++)
      await click("Next step");
    await page.locator(".replay-page code.current").filter({hasText:/if/i}).waitFor();
    await click("False");
    assert.equal(await button("False").getAttribute("aria-pressed"),"true");
    await click("True");
    assert.equal(await button("True").getAttribute("aria-pressed"),"true");
    await page
      .getByRole("heading", { name: "Simulated payload diff" })
      .waitFor();
    await click("Studio");
    await deep("Blast Radius");
    await page.locator(".blast-page h1").waitFor();
    assert.equal(await button("Blast-Radius Simulator").getAttribute("aria-pressed"), "true");
    assert.ok(await page.locator(".blast-config select").first().isEnabled());
    await click("Dependency Analysis");
    await page.locator(".impact-page h1").waitFor();
    await click("Close dialog");
    await deep("Ask AI");
    await page.locator(".ai-side-note").waitFor();
    await click("Close dialog");
    await deep("Detective");
    await page.locator(".detective-workspace").waitFor();
    await click("Close dialog");
    await click("Export");
    await page.locator(".report-document").waitFor();
    assert.ok((await page.locator(".report-document").innerText()).includes(project));
    await click("Close dialog");
    await click("Overview");
    assert.equal(await page.locator(".fingerprint-metrics").count(),0);
    assert.ok(
      (await page.locator(".metrics-grid").innerText()).includes(project),
    );
  }
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Search symbols or files").fill("POST-ENTRY");
  await page.keyboard.press("Enter");
  await checkFocus();
  await page.locator(".studio-node.chosen").waitFor();
  assert.ok(
    (await page.locator(".studio-node.chosen").innerText()).includes(
      "POST-ENTRY",
    ),
  );
  await page.locator(".studio-overlay").filter({hasText:"POST-ENTRY"}).waitFor();
  await click("Overview");
  const folder=await page.evaluateHandle(()=>{
    const data=new DataTransfer();
    data.items.add(new File(["def one():\n    return 1"],"one.py"));
    data.items.add(new File(["def two():\n    return 2"],"two.py"));
    return data;
  });
  await page.locator(".upload-panel").dispatchEvent("drop",{dataTransfer:folder});
  await page.locator(".metrics-grid").filter({hasText:"one.py"}).waitFor();
  await page.locator(".metric strong").first().filter({hasText:/^2$/}).waitFor();
  await folder.dispose();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "hello.py",
      mimeType: "text/plain",
      buffer: Buffer.from("def hello():\n    return greet()\n\ndef greet():\n    return 1"),
    });
  await page.locator(".metrics-grid").filter({hasText:"hello.py"}).waitFor();
  await page.getByText(/Parsed successfully/).waitFor();
  for (const selector of [".fingerprint-tile",".fingerprint-row"]) {
    await click("Code DNA for hello.py");
    await page.getByRole("heading",{name:"Code DNA & Health"}).waitFor();
    await page.locator(".fingerprint-score").filter({hasText:"/100"}).waitFor();
    await page.getByText("Language profile").waitFor();
    await page.locator(selector).filter({hasText:"hello"}).first().click();
    await checkFocus();
    assert.equal(await page.locator(".breadcrumb strong").innerText(),"Studio");
    assert.equal(await page.locator(".studio-node.chosen strong").innerText(),"hello");
    await page.locator(".studio-overlay").filter({hasText:"def hello"}).waitFor();
    if (selector===".fingerprint-tile") await click("Overview");
  }
  await deep("Ask AI");
  await click("Explain hello");
  await page.locator(".ai-input button").click();
  await click("[hello.py:1]");
  await openSource();
  assert.match(
    await page.locator(".active-code-line").innerText(),
    /def hello/,
  );
  await click("Auto-Tour");
  for (let i=1; i<=3; i++) await page.locator(".tour-banner").getByRole("button",{name:"Next"}).click();
  await page.locator(".tour-banner").filter({hasText:"0 static issues found"}).waitFor();
  await click("Finish");
  if (process.env.TRACEVERSE_BACKEND_TEST) {
    await click("Overview");
    await page.getByText("FastAPI :8000 Connected").waitFor();
    const path = process.env.TRACEVERSE_BACKEND_TEST;
    await page.getByLabel("Local folder path").fill(path);
    const created = page.waitForResponse(r=>r.url().endsWith("/api/repos/local") && r.request().method()==="POST");
    await click("Analyze Local Folder Path");
    const result = await (await created).json();
    assert.ok(result.repo_id, JSON.stringify(result));
    await page.locator(".studio-node").filter({hasText:/place/}).first().click();
    await page.locator(".studio-overlay").filter({hasText:/def place/}).waitFor();
    await click("Open in Split Editor");
    assert.match(await page.locator(".active-code-line").innerText(), /def place/);
    await click("Play Graph");
    await page.locator(".replay-inspector h3").filter({hasText:/place/}).waitFor();
    await click("Overview");
    const saved=page.locator(".saved-repositories button").filter({hasText:result.repo_name}).first();
    await saved.click();
    await page.locator(".studio-node").filter({hasText:/place/}).first().waitFor();
    await click("Overview");
    await saved.waitFor();
    await click("Code DNA for "+result.repo_name);
    await page.locator(".fingerprint-score").waitFor();
    await click("Overview");

    // Exercise the deferred source path with a real multi-file FastAPI upload.
    const zip = new JSZip();
    for (let i=0; i<45; i++) {
      const body = i === 0 ? "helper()\n\ndef helper():\n    return 0" : String(i);
      zip.file("workspace/module"+i+".py", "def symbol"+i+"():\n    return "+body+"\n");
    }
    const requested = new Set();
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.pathname.endsWith("/file")) requested.add(url.searchParams.get("path"));
    });
    await page.locator("input[type=file]").first().setInputFiles({
      name:"traceverse-smoke.zip",mimeType:"application/zip",buffer:await zip.generateAsync({type:"nodebuffer"})
    });
    await page.getByText("Python backend: Parsed successfully").waitFor();
    assert.equal(requested.size,8);
    const deferred = Array.from({length:45},(_,i)=>i).filter(i=>!requested.has("module"+i+".py"));
    await click("Studio");
    await page.getByLabel("Explorer file").selectOption("module"+deferred[0]+".py");
    await page.locator(".code-panel").getByText("def symbol"+deferred[0]+"():",{exact:true}).waitFor();
    await deep("Detective");
    await page.getByLabel("Source file",{exact:true}).selectOption("module"+deferred[1]+".py");
    await page.locator(".detective-code").getByText("def symbol"+deferred[1]+"():",{exact:true}).waitFor();
    await click("Close dialog"); await deep("Ask AI");
    await page.getByLabel("Question",{exact:true}).fill("Explain symbol"+deferred[2]);
    await page.locator(".ai-input button").click();
    await button("[module"+deferred[2]+".py:1]").waitFor();
    assert.ok(requested.has("module"+deferred[2]+".py"));

  }
  assert.deepEqual(errors, []);
  console.log("Browser flows passed including all six downloads.");
} finally {
  await browser.close();
}
