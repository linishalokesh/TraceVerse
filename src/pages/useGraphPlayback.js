import {useEffect,useMemo,useState,useRef} from "react";
import {generateReplay} from "../utils/replayEngine";
import {askCodeAssistant} from "../utils/ragEngine";

export function useGraphPlayback(g,enabled,navigate){
 const entries=g.nodes.filter(n=>!n.nodeType&&["procedure","function"].includes(n.kind));
 const [entry,setEntry]=useState(""),[choices,choose]=useState({}),[index,seek]=useState(0),[running,run]=useState(false),[speed,setSpeed]=useState(1);
 const steps=useMemo(()=>enabled?generateReplay(g,entry,choices):[],[enabled,g,entry,choices]);
 const step=steps[index],playing=running&&enabled&&index<steps.length-1;
 useEffect(()=>{if(step)navigate(step.file,step.line,step.node)},[step,navigate]);
 useEffect(()=>{if(!playing)return;const timer=setTimeout(()=>seek(index+1),1300/speed);return ()=>clearTimeout(timer)},[playing,index,speed,step]);
 function start(id){setEntry(entries.find(n=>n.id===id)?.id||entries[0]?.id);choose({});seek(0);run(true)}
 function move(i){run(false);seek(Math.max(0,Math.min(i,steps.length-1)))}
 function toggle(){if(index===steps.length-1)seek(0);run(!playing)}
 const visited=new Set(),edges=new Set();
 for(const s of steps.slice(0,index+1)){visited.add(s.node);if(s.edgeId)edges.add(s.edgeId)}
 const cache=useRef(new Map()),[summaries,setSummaries]=useState(new Map());
 const node=g.nodes.find(n=>n.id===step?.node);
 useEffect(()=>{if(!node)return;let table=cache.current.get(g);if(!table){table=new Map();cache.current.set(g,table)}
 if(table.has(node.id))return;table.set(node.id,"");
 void askCodeAssistant({graphData:g,query:"Explain "+node.label+" in "+node.file+" in one short sentence using only retrieved source."}).then(r=>{
 if(r.mode==="gemini"&&r.citations.some(c=>c.nodeId===node.id)){table.set(node.id,(r.answer.match(/[^.!?]+[.!?]?/g)||[]).slice(0,2).join("").trim());setSummaries(previous=>new Map(previous).set(g,new Map(table)))}
 }).catch(()=>{})
 },[g,node]);
 const diff=step?.diff||{};
 const explanation=summaries.get(g)?.get(node?.id)||({
 Branch:"Checks "+(diff.condition||"the condition")+" and follows the "+diff.result+" branch.",
 Call:"Calls "+diff.callee+" from "+node?.label+".",
 "Unresolved call":"The target of "+diff.callee+" could not be resolved statically.",
 Return:"Returns "+diff.expression+" to the caller.",
 Assign:"Updates "+diff.variable+" to "+diff.next+".",
 Enter:"Enters "+node?.label+" in "+node?.file+" with "+Object.keys(diff.inputs||{}).length+" simulated inputs.",
 Exit:"Finishes "+node?.label+" and returns control to "+diff.active+"."
 }[step?.event]);
 return {entries,entry,start,playing,toggle,speed,setSpeed,index,step,total:steps.length,move,visited,edges,explanation,branch:value=>{run(false);choose({...choices,[step.branch]:value})}}
}

