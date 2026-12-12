import { useMemo, useState, useRef, useEffect, useLayoutEffect } from "react";
import { Maximize2, Minimize2, Zap, Code2, Database, Globe, Folder } from "lucide-react";
import {layerGraph,cardHeight,cardWidth} from "../utils/layerGraph";
const roles = {
  entrypoint:{icon:Zap,color:"#5eb88a"},
  function:{icon:Code2,color:"#c99a5b"},
  module:{icon:Folder,color:"#8a94a6"},
  database:{icon:Database,color:"#9389d4"},
  api:{icon:Globe,color:"#62a3c7"}
};

function edgePath(a,b) {
  const x=a.x+cardWidth+4, y=a.y+cardHeight/2;
  const end=b.x-5, target=b.y+cardHeight/2;
  if (end>x) {
    const mid=(x+end)/2;
    return "M"+x+" "+y+" C"+mid+" "+y+" "+mid+" "+target+" "+end+" "+target;
  }
  const bridge = a===b ? a.y-14 : (y+target)/2;
  return "M"+x+" "+y+" Q"+(x+17)+" "+y+" "+(x+17)+" "+bridge+
    " H"+(end-15)+" Q"+(end-15)+" "+target+" "+end+" "+target;
}

export default function StudioGraph({
  nodes: symbols,
  edges: connections,
  modules, files,
  selected, blast,
  onSelect,
  decorations = {},
  traversedEdges,
  children,
}) {
  const [expanded,setExpanded] = useState(new Set());
  const {nodes,edges,layout} = useMemo(()=>{
    const nodes = modules ? [] : symbols, representatives = new Map();
    if (modules) {
      const groups = new Map(files.map(file=>[file,[]]));
      for (const n of symbols) groups.get(n.file)?.push(n);
      for (const [file,members] of groups) {
        const id = "module:" + file;
        nodes.push({id,file,kind:"module",label:file,group:true});
        representatives.set(id,id);
        for (const n of members) {
          const visible = expanded.has(file) || n.nodeType;
          if (visible) nodes.push(n);
          representatives.set(n.id, visible ? n.id : id);
        }
      }
    }
    const edges = modules ? connections.filter(e=>!e.uncertain && e.target)
      .map(e=>({...e,source:representatives.get(e.source),target:representatives.get(e.target)}))
      .filter(e=>e.source && e.target && e.source!==e.target) : connections;
    return {nodes,edges,layout:layerGraph(nodes,edges)};
  },[modules,files,symbols,expanded,connections]);
  function choose(n) {
    if (!n.group) return onSelect(n);
    setExpanded(previous=>{
      const next = new Set(previous);
      if (!next.delete(n.file)) next.add(n.file);
      return next;
    });
  }
  const [manualScale, zoom] = useState(null),
    view = useRef(null),
    drag = useRef(null);
  const replaying = Boolean(traversedEdges);
  const selectedRef = useRef(null);
  const stage = useRef(null);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  async function toggleFullscreen() {
    if (document.fullscreenElement === stage.current) await document.exitFullscreen();
    else await stage.current.requestFullscreen();
  }

  const [dragOffsets,setDragOffsets] = useState(new Map());
  const [hoverId,setHoverId] = useState(null);
  const [liveFlow,setLiveFlow] = useState(true);
  const [viewport,setViewport] = useState({w:0,h:0,x:0,y:0});
  const skipClick = useRef(false);
  useLayoutEffect(()=>{
    const el=view.current;
    function update(){
      setViewport({w:el.clientWidth,h:el.clientHeight,x:el.scrollLeft,y:el.scrollTop});
    }
    const observer=new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll",update);
    return ()=>{observer.disconnect();el.removeEventListener("scroll",update)};
  },[]);

  const fitScale=viewport.w ? Math.min(1,viewport.w/layout.width,viewport.h/layout.height) : 1;
  const scale=manualScale ?? Math.max(0.72,fitScale);
  const pos=new Map();
  let width=layout.width, height=layout.height;
  for (const [id,item] of layout.positions) {
    const offset=dragOffsets.get(id);
    const x=Math.max(12,item.x+(offset?.x||0)), y=Math.max(40,item.y+(offset?.y||0));
    pos.set(id,{...item,x,y});
    width=Math.max(width,x+cardWidth+26);
    height=Math.max(height,y+cardHeight+20);
  }
  const hover = replaying || blast ? null : pos.get(hoverId);
  function pointerDown(e) {
    if(e.button!==0) return;
    const button=e.target.closest(".studio-node");
    const id=button ? nodes[Number(button.dataset.index)].id : null;
    skipClick.current=false;
    drag.current={id,x:e.clientX,y:e.clientY,left:view.current.scrollLeft,top:view.current.scrollTop,
      offset:dragOffsets.get(id)||{x:0,y:0}};
    (button||view.current).setPointerCapture(e.pointerId);
  }
  function pointerMove(e) {
    const start=drag.current;
    if (!start) return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    if (start.id==null) {
      view.current.scrollTo(start.left-dx,start.top-dy);
      return;
    }
    if (!skipClick.current && Math.hypot(dx,dy)<=4) return;
    skipClick.current=true;
    const base=layout.positions.get(start.id);
    setDragOffsets(prev=>new Map(prev).set(start.id,{
      x:Math.max(12-base.x,start.offset.x+dx/scale),
      y:Math.max(40-base.y,start.offset.y+dy/scale)
    }));
  }
  function fit() {
    setDragOffsets(new Map());
    zoom(fitScale);
    view.current.scrollTo(0,0);
  }
  useLayoutEffect(() => {
    const root = stage.current;
    const card = root.querySelector(".studio-overlay");
    const anchor = selectedRef.current;
    if (!card) return;
    const current = card.querySelector("pre .current");
    if (current) {
      const snippet = current.closest("pre");
      const offset = current.getBoundingClientRect().top-snippet.getBoundingClientRect().top;
      if (offset<0 || offset+current.offsetHeight>snippet.clientHeight)
        snippet.scrollTop += offset-snippet.clientHeight/2;
    }
    if (!anchor) { card.style.visibility = "hidden"; return; }
    function place() {
      const box = root.getBoundingClientRect(), node = anchor.getBoundingClientRect();
      const dock = root.querySelector(".studio-minimap");
      const left = Math.max(8,Math.min(box.width - card.offsetWidth - 8,(node.left + node.right)/2 - box.left - card.offsetWidth/2));
      const mapBox = dock.getBoundingClientRect();
      const floor = Math.min(root.querySelector(".studio-dock")?.getBoundingClientRect().top??box.bottom,
        left+card.offsetWidth+8>mapBox.left ? mapBox.top:box.bottom)-box.top-6;
      const roof = root.querySelector(".studio-controls").getBoundingClientRect().bottom - box.top + 6;
      const top = node.top - box.top;
      let bottom = node.bottom - box.top;
      // During the tour keep downstream nodes readable beneath the active row.
      if (root.querySelector(".tour-banner")) {
        for (const other of pos.values()) {
          const x=other.x*scale-view.current.scrollLeft;
          const y=(other.y+cardHeight)*scale-view.current.scrollTop+view.current.offsetTop;
          if (x<left+card.offsetWidth && x+cardWidth*scale>left && y>bottom && floor-y>166) bottom=y;
        }
      }
      const viewport = view.current.getBoundingClientRect();
      card.style.visibility = node.bottom <= viewport.top || node.top >= viewport.bottom || node.right <= box.left || node.left >= box.right ? "hidden" : "visible";
      const below = floor - bottom - 8, above = top - roof - 8;
      const placeAbove = below < Math.min(220,card.scrollHeight) && above > below;
      card.style.maxHeight = Math.max(64, placeAbove ? above : below) + "px";
      card.style.left = left + "px";
      card.style.top = (placeAbove ? Math.max(roof,top - card.offsetHeight - 8) : Math.max(roof,bottom + 8)) + "px";
    }
    place();
    const scroll = view.current, observer = new ResizeObserver(place);
    observer.observe(root); observer.observe(card); observer.observe(anchor);
    scroll.addEventListener("scroll", place, {passive:true});
    return () => {observer.disconnect();scroll.removeEventListener("scroll", place)};
  });
  useLayoutEffect(() => {
    const target = selectedRef.current,
      container = view.current;
    if (!target || !container) return;
    function reveal() {
    const rect = target.getBoundingClientRect(),
      viewport = container.getBoundingClientRect();
    if (
      rect.left < viewport.left ||
      rect.right > viewport.right ||
      rect.top < viewport.top ||
      rect.bottom > viewport.bottom
    )
      container.scrollBy({
        left: rect.left - viewport.left - container.clientWidth / 3,
        top: rect.top - viewport.top - container.clientHeight / 3,
      });
    }
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(container);
    return () => observer.disconnect();
  }, [selected, scale, fullscreen, replaying, modules, expanded]);
  return (
    <div ref={stage} className="studio-stage">
      <div className="studio-controls">
        <button
          aria-label="Zoom out"
          onClick={() => zoom(Math.max(0.05, scale - 0.15))}
        >
          −
        </button>
        <button onClick={() => zoom(1)}>{Math.round(scale * 100)}%</button>
        <button
          aria-label="Zoom in"
          onClick={() => zoom(Math.min(3, scale + 0.15))}
        >
          +
        </button>
        <button onClick={fit}>Fit</button>
      </div>
      <div className="studio-live-pill">
        <button
          className={liveFlow ? "is-live" : ""}
          aria-pressed={liveFlow}
          title={liveFlow ? "Pause live edge pulses" : "Resume live edge pulses"}
          onClick={() => setLiveFlow((v) => !v)}
        >
          <span className="live-indicator" />
          {replaying ? "TRACING FLOW" : liveFlow ? "LIVE FLOW" : "PAUSED"}
        </button>
        <span>{nodes.length} nodes · {edges.filter((e) => !e.uncertain).length} calls</span>
      </div>
      {document.fullscreenEnabled && (
        <button
          className="studio-fullscreen"
          aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
          title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
          aria-pressed={fullscreen}
          onClick={toggleFullscreen}
        >
          {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      )}
      <div className="studio-scroll" ref={view} onPointerDown={pointerDown} onPointerMove={pointerMove}
        onLostPointerCapture={()=>{drag.current=null}} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}>
        <div style={{width:width*scale,height:height*scale,overflow:"clip"}}>
          <div className="studio-plane" style={{ width,height,transform:"scale("+scale+")" }}>
            {layout.labels.map(({x,y,title},i)=><div key={i} className="tier-label" style={{left:x,top:y}}>
              {title}
            </div>)}
            <svg className="flow-lines" width={width} height={height} aria-hidden="true">
              <defs>
                <marker id="studio-tip" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                  <path d="M0 0L6 3L0 6" fill="context-stroke"/>
                </marker>
              </defs>
              {edges.map((e,i)=>{
                const a=pos.get(e.source),b=pos.get(e.target);
                if(!a||!b)return null;
                const pulse=!e.uncertain && (traversedEdges ? traversedEdges.has(e.id) :
                  decorations[e.source]?.pulse && decorations[e.target]?.pulse);
                const adjacent=hover && !e.uncertain && (e.source===hoverId||e.target===hoverId);
                const color=pulse?"#d99a9e":adjacent?(e.source===hoverId?"#c99a5b":"#62a3c7"):"#3b4150";
                const d=edgePath(a,b);
                const edgeDomId="edge-path-"+i;
                const sx=a.x+cardWidth+4,sy=a.y+cardHeight/2,tx=b.x-5,ty=b.y+cardHeight/2;
                const mx=(sx+tx)/2,my=(sy+ty)/2;
                return <g key={e.id||i} opacity={hover && !adjacent ? .16 : 1}>
                  {!e.uncertain && <path d={d} stroke={color} opacity=".28" fill="none"/>}
                  <path id={edgeDomId} className={e.uncertain?"uncertain-edge":"flow-edge"+(pulse?" studio-pulse":"")+(adjacent?" adjacent":"")}
                    d={d} stroke={color} strokeWidth={pulse||adjacent?2.2:1.4} fill="none" markerEnd="url(#studio-tip)" />
                  {!e.uncertain && liveFlow && (!hover || adjacent || pulse) && (
                    <circle className="flow-packet" r={pulse||adjacent?3.1:2} fill={pulse||adjacent?color:"#8fa0bd"}>
                      <animateMotion
                        dur={pulse||adjacent?"1.05s":"3.1s"}
                        begin={"-"+((a.rank*0.42)+(i%5)*0.22).toFixed(2)+"s"}
                        repeatCount="indefinite"
                      >
                        <mpath href={"#"+edgeDomId} />
                      </animateMotion>
                    </circle>
                  )}
                  {(adjacent||pulse) && e.line && (
                    <g transform={`translate(${mx},${my})`}>
                      <rect x="-18" y="-9" width="36" height="16" rx="4" fill="#14161be6" stroke={color} strokeWidth=".8"/>
                      <text textAnchor="middle" y="2" fill="#e4e7ef" fontSize="9" fontFamily="var(--mono)">:{e.line}</text>
                    </g>
                  )}
                </g>
              })}
            </svg>
            {nodes.map((n,index)=>{
              const p=pos.get(n.id), style=roles[p.role]||roles.function;
              const Icon=style.icon;
              const caller=hover?.incoming.has(n.id),callee=hover?.outgoing.has(n.id);
              const dim=decorations[n.id]?.dim || (hover && n.id!==hoverId && !caller && !callee);
              const badge=decorations[n.id]?.badge;
              const complexity=n.metrics?.complexity??n.complexity;
              return <button key={n.id} ref={n.id===selected?selectedRef:null}
                data-index={index} data-id={n.id} data-role={p.role}
                className={"studio-node"+(selected===n.id?" chosen":"")+(dim?" dim":"")+(decorations[n.id]?.pulse?" studio-pulse":"")+(caller||callee?" neighbor":"")}
                style={{left:p.x,top:p.y,width:cardWidth,height:cardHeight,"--role":style.color,
                  "--glow":caller?"#62a3c7":callee?"#c99a5b":style.color}}
                aria-expanded={n.group?expanded.has(n.file):undefined}
                title={n.label+" · "+n.file+(n.start_line?":"+n.start_line:"")}
                onPointerEnter={()=>setHoverId(n.id)} onPointerLeave={()=>setHoverId(null)}
                onClick={e=>{if(!e.detail||!skipClick.current)choose(n);skipClick.current=false}}>
                <span className="node-meta"><b><Icon size={12}/>{n.group?(expanded.has(n.file)?"− Module":"+ Module"):p.role}</b>
                  <span>{n.file?.split("/").pop()}{n.start_line?":"+n.start_line:""}</span></span>
                <strong>{n.label}</strong>
                <span className="node-stats">
                  <span>{n.metrics?.loc??n.loc??"—"}L · CC {complexity??"—"}</span>
                  <span>{p.incoming.size} → {p.outgoing.size}</span>
                </span>
                {badge&&<em>{badge}</em>}
              </button>
            })}
          </div>
        </div>
      </div>
      <button className="studio-minimap" aria-label="Graph minimap" onClick={e=>{
        const box=e.currentTarget.getBoundingClientRect();
        const x=e.detail?(e.clientX-box.left)/box.width:.5;
        const y=e.detail?(e.clientY-box.top)/box.height:.5;
        view.current.scrollTo(x*width*scale-viewport.w/2,y*height*scale-viewport.h/2);
      }}>
        <svg viewBox="0 0 150 96" preserveAspectRatio="none" aria-hidden="true">
          {edges.map((e,i)=>{
            const a=pos.get(e.source),b=pos.get(e.target);
            return a&&b&&<line key={i} x1={150*(a.x+cardWidth/2)/width} y1={96*(a.y+cardHeight/2)/height}
              x2={150*(b.x+cardWidth/2)/width} y2={96*(b.y+cardHeight/2)/height} stroke="#495369"/>
          })}
          {[...pos].map(([id,p])=><circle key={id} cx={150*(p.x+cardWidth/2)/width} cy={96*(p.y+cardHeight/2)/height}
            r={selected===id?3.6:2.4} fill={(roles[p.role]||roles.function).color}/>)}
          <rect x={150*viewport.x/(width*scale)} y={96*viewport.y/(height*scale)}
            width={Math.min(150,150*viewport.w/(width*scale))} height={Math.min(96,96*viewport.h/(height*scale))}
            fill="#d99a9e14" stroke="#d99a9e88" strokeWidth="1.5"/>
        </svg>
      </button>
      {children}
    </div>
  );
}
