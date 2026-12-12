import { it, expect, vi, afterEach } from "vitest";
import { normalizeGraph } from "../src/utils/graphAdapter";
import { generateReportContent } from "../src/utils/exportEngine";
import { generateReplay } from "../src/utils/replayEngine";
import { generateExecutionTrace } from "../src/utils/executionEngine";
import { analyzeCodeIssues } from "../src/utils/detectiveAnalyzer";
import { isCallable } from "../src/utils/symbols";
import { listRepositories, loadLocalRepository, deleteRepository, getRepositoryGraph } from "../src/services/graphService";

afterEach(() => vi.restoreAllMocks());
const method = {type:"method",id:"orders:Service.place",name:"place",file:"orders.py",start_line:1,end_line:2};
it("includes backend methods in the replay and report",()=>{
  const g=normalizeGraph({nodes:[method],edges:[],files:{"orders.py":"def place(self):\n    return 42"}});
  expect(g.nodes.filter(isCallable)).toHaveLength(1);
  expect(generateReplay(g,method.id)[0].node).toBe(method.id);
  expect(JSON.parse(generateReportContent({graphData:g,format:"JSON"})).functions).toBe(1);
  expect(generateExecutionTrace(g,method.id,"fail:"+method.id).some(e=>e.type==="error")).toBe(true);
});
it("handles a deferred source file",()=>{
  const g=normalizeGraph({nodes:[method],edges:[],files:{}});
  expect(generateReplay(g,method.id)[0].event).toBe("Source unavailable");
  expect(analyzeCodeIssues(method.file,undefined,g)).toEqual([]);
});
it("lists, creates and deletes analyses using the FastAPI contract",async()=>{
  const fetcher=vi.spyOn(globalThis,"fetch").mockImplementation(async()=>Response.json({repo_id:"sample"}));
  await listRepositories();
  await loadLocalRepository(" repo ");
  await deleteRepository("sample");
  expect(fetcher.mock.calls[0][0]).toMatch(/\/api\/repos$/);
  expect(fetcher.mock.calls[1][0]).toMatch(/\/repos\/local$/);
  expect(fetcher.mock.calls[1][1]).toMatchObject({method:"POST",body:'{"path":"repo"}'});
  expect(fetcher.mock.calls[2][1].method).toBe("DELETE");
});
it("prioritizes callable files and bounds eager source fetches",async()=>{
  const files=Array.from({length:50},(_,i)=>({path:i+".py"}));
  const requests=vi.spyOn(globalThis,"fetch").mockImplementation(async url=>Response.json(url.includes("/graph?")?{nodes:[method],edges:[],files,repo_id:"x"}:{content:"pass"}));
  const graph=await getRepositoryGraph("x");
  expect(requests).toHaveBeenCalledTimes(9);
  expect(graph.sourcePaths.length).toBe(51);
  expect(graph.files["orders.py"]).toBe("pass");
});

it("parses saved JS repositories when FastAPI lists files but produces no symbols",async()=>{
  const files=Array.from({length:44},(_,i)=>({path:i+".js"}));
  vi.spyOn(globalThis,"fetch").mockImplementation(async url=>Response.json(url.includes("/graph?")?
    {nodes:[],edges:[],files,repo_id:"saved",repo_name:"web",stats:{languages:{javascript:44}}}:
    {content:url.endsWith("43.js")?"function run(){ return save() } function save(){return 1}":"export default {}"}));
  const graph=await getRepositoryGraph("saved");
  expect(graph.project.language).toMatch(/JavaScript/);
  expect(graph.repo_id).toBe("saved");
  expect(graph.sourcePaths).toHaveLength(44);
  const symbols = graph.nodes.filter(n=>n.kind!=="module");
  expect(graph.nodes.filter(n=>n.kind==="module")).toHaveLength(files.length);
  expect(symbols.map(n=>n.label)).toEqual(["run","save"]);
  expect(graph.edges).toContainEqual(expect.objectContaining({
    source:symbols[0].id, target:symbols[1].id, uncertain:false
  }));
});
