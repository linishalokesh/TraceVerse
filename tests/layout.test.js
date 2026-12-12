import {expect,it} from "vitest";
import {layerGraph} from "../src/utils/layerGraph";
const nodes=["a","b","c","d","e","sink"].map(id=>({id,kind:"method",file:id,nodeType:id==="sink"?"database":undefined}));
const edge=(source,target)=>({source,target});
it("uses longest resolved path, ignores uncertain calls and puts sinks last",()=>{
 const {positions:p}=layerGraph(nodes,[edge("a","b"),edge("a","c"),edge("c","b"),edge("a","sink"),{...edge("b","a"),uncertain:true}]);
 expect(["a","c","b","sink"].map(id=>p.get(id).rank)).toEqual([0,1,2,3]);
 expect(p.get("a").incoming.size).toBe(0);
});
it("keeps cycles together and advances after a recursive group",()=>{
 const {positions:p}=layerGraph(nodes,[edge("a","b"),edge("b","c"),edge("c","b"),edge("c","d"),edge("d","d")]);
 expect(["a","b","c","d"].map(id=>p.get(id).rank)).toEqual([0,1,1,2]);
 expect(p.get("b").y).not.toBe(p.get("c").y);
 expect(layerGraph([],[]).positions.size).toBe(0);
});

it("opens large graphs on connected symbols instead of a column of isolated functions",()=>{
  const isolated=Array.from({length:80},(_,i)=>({id:String(i),file:"a.js",kind:"function"}));
  const {positions:p}=layerGraph([...isolated,...nodes],[edge("a","sink")]);
  expect(p.get("a").y).toBeLessThan(p.get("0").y);
  expect(p.get("sink").y).toBeLessThan(300);
  expect(p.get("0").x).not.toBe(p.get("1").x);
});
