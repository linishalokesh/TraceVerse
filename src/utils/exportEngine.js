import { isCallable } from "./symbols";
import { generateReplay } from "./replayEngine";
import { analyzeImpact } from "./impactAnalyzer";
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c],
  );
export function generateArchitectureSvg(g) {
  const groups = [...new Set(g.nodes.map((n) => n.district || n.file))];
  const positions = new Map(),
    cards = [],
    headers = [];
  let height = 160;
  groups.forEach((group, col) => {
    const x = 20 + col * 220;
    headers.push('<text x="' + x + '" y="35">' + escape(group) + "</text>");
    g.nodes
      .filter((n) => (n.district || n.file) === group)
      .forEach((n, row) => {
        const y = 65 + row * 85;
        positions.set(n.id, { x, y });
        height = Math.max(height, y + 80);
        cards.push(
          '<g data-id="' +
            escape(n.id) +
            '"><title>' +
            escape(n.file + ":" + n.start_line) +
            '</title><rect x="' +
            x +
            '" y="' +
            y +
            '" width="175" height="42" rx="6" fill="#272039" stroke="#9472bf"/><text x="' +
            (x + 9) +
            '" y="' +
            (y + 26) +
            '">' +
            escape(n.label) +
            "</text></g>",
        );
      });
  });
  const paths = g.edges
    .filter((e) => !e.uncertain)
    .map((e) => {
      const a = positions.get(e.source),
        b = positions.get(e.target);
      if (!a || !b) return "";
      const from = a.x + 175,
        to = a.x === b.x ? b.x + 175 : b.x,
        ay = a.y + 21,
        by = b.y + 21;
      return (
        '<path d="M' +
        from +
        " " +
        ay +
        " C" +
        (from + 35) +
        " " +
        ay +
        " " +
        (a.x === b.x ? to + 35 : to - 35) +
        " " +
        by +
        " " +
        to +
        " " +
        by +
        '" fill="none" stroke="#ac93da" marker-end="url(#arrow)"/>'
      );
    });
  const width = Math.max(260, groups.length * 220 + 20);
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    width +
    '" height="' +
    height +
    '" viewBox="0 0 ' +
    width +
    " " +
    height +
    '" font-family="monospace" font-size="13" fill="#ebe5fc"><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8" fill="#ac93da"/></marker></defs><rect width="100%" height="100%" fill="#100e1b"/>' +
    [...headers, ...paths, ...cards].join("") +
    "</svg>"
  );
}
export function generateInteractiveHtml(g) {
  const json = JSON.stringify(g).replaceAll("<", "\\u003c");
  return `<!DOCTYPE html><meta charset="utf-8"><title>${escape(g.project.name)} · TraceVerse</title><style>body{background:#100e1b;color:#eee;font:16px system-ui;margin:24px}main{height:58vh;overflow:auto;border:1px solid #635379;touch-action:none}button,input{padding:8px}svg{display:block}g{cursor:pointer}pre{white-space:pre-wrap}</style><h1>${escape(g.project.name)}</h1><input id="search" placeholder="Search symbols"><button id="plus">Zoom in</button><button id="minus">Zoom out</button><main>${generateArchitectureSvg(g)}</main><pre id="details">Select a symbol to inspect its source.</pre><script type="application/json" id="graph">${json}</script><script>
const g=JSON.parse(document.querySelector('#graph').textContent),view=document.querySelector('main'),svg=view.querySelector('svg'),cards=[...svg.querySelectorAll('[data-id]')];let scale=1,drag;
function zoom(f){scale=Math.max(.2,Math.min(5,scale*f));svg.style.width=svg.width.baseVal.value*scale+'px';svg.style.height=svg.height.baseVal.value*scale+'px'}
plus.onclick=()=>zoom(1.25);minus.onclick=()=>zoom(.8);view.onpointerdown=e=>{drag=[e.clientX,e.clientY,view.scrollLeft,view.scrollTop]};window.onpointerup=()=>drag=null;view.onpointermove=e=>{if(drag){view.scrollLeft=drag[2]+drag[0]-e.clientX;view.scrollTop=drag[3]+drag[1]-e.clientY}};
search.oninput=()=>cards.forEach(c=>c.style.opacity=c.textContent.toLowerCase().includes(search.value.toLowerCase())?'1':'.2');
cards.forEach(c=>c.onclick=()=>{const n=g.nodes.find(n=>n.id===c.dataset.id),ids=new Set([n.id]);g.edges.filter(e=>!e.uncertain&&(e.source===n.id||e.target===n.id)).forEach(e=>{ids.add(e.source);ids.add(e.target)});cards.forEach(el=>el.style.opacity=ids.has(el.dataset.id)?'1':'.2');details.textContent=n.file+':'+n.start_line+'–'+n.end_line+'\\n'+(g.files[n.file]||'').split('\\n').slice(n.start_line-1,n.end_line).join('\\n')})
</script>`;
}
export function generateReportContent({
  graphData: g,
  issues = [],
  format,
  reportType = "Analysis",
}) {
  const stats = {
    project: g.project.name,
    reportType,
    files: Object.keys(g.files).length,
    functions: g.nodes.filter(isCallable).length,
    edges: g.edges.length,
    complexity: g.nodes.map((n) => ({
      symbol: n.label,
      file: n.file,
      line: n.start_line,
      complexity: n.metrics?.complexity ?? null,
    })),
    issues,
  };
  const resolved=g.edges.filter(e=>e.target&&!e.uncertain);
  const base={project:stats.project,reportType,files:stats.files,functions:stats.functions,resolvedEdges:resolved.length,unresolvedEdges:g.edges.length-resolved.length,warnings:g.warnings||[]};
  let data;
  if(reportType==="Architecture Report") data={...base,modules:Object.keys(g.files),dependencies:resolved};
  else if(reportType==="Execution Report"){const entry=g.nodes.find(n=>!n.nodeType);data={...base,entry:entry?.label??null,simulation:true,limitation:"Static simulation, not runtime measurements; up to 400 steps.",steps:entry?generateReplay(g,entry.id):[]};}
  else if(reportType==="Security & Impact Report")data={...base,issues,impact:g.nodes.map(n=>({symbol:n.label,file:n.file,...analyzeImpact(g,n.id)})),limitation:"Heuristic findings and static reachability, not a security audit."};
  else data={...base,complexity:stats.complexity,issues};
  if(format==="JSON")return JSON.stringify(data,null,2);
  if(reportType!=="Code Analysis Report"&&reportType!=="Analysis")return (format==="MD"?"# ":"")+reportType+" — "+g.project.name+"\n\n"+Object.entries(data).map(([k,v])=>k+": "+(typeof v==="object"?JSON.stringify(v,null,2):v)).join("\n\n");
  const header = format === "MD" ? "# " : "";
  return [
    header + stats.project + " · " + reportType,
    "Files: " + stats.files,
    "Functions: " + stats.functions,
    "Edges: " + stats.edges,
    "",
    "Complexity",
    ...stats.complexity.map(
      (n) =>
        "- " +
        n.symbol +
        " · " +
        n.complexity +
        " (" +
        n.file +
        ":" +
        n.line +
        ")",
    ),
    "",
    "Findings: " + issues.length,
    ...issues.map((i) => "- " + i.title + " · " + i.file + ":" + i.line),
  ].join("\n");
}
function download(name, blob) {
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const downloadTextFile = (name, text, type = "text/plain") =>
  download(name, new Blob([text], { type }));
export const downloadSvg = (name, svg) =>
  downloadTextFile(name, svg, "image/svg+xml");
export async function downloadPngFromSvg(name, svg) {
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width * 2;
  canvas.height = image.height * 2;
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve));
  if (!blob) throw Error("Diagram exceeds canvas limits.");
  download(name, blob);
}
