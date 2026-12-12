import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const palette = [0x00e5ff,0x9365ff,0xff48b6,0x46ffad,0xffc45c,0x4c8dff];
export default function CodeCity({ g, onSelect }) {
  const host = useRef(null), selectRef = useRef(onSelect), reset = useRef(null);
  useEffect(() => { selectRef.current = onSelect; }, [onSelect]);
  const [hover, tip] = useState(null), [links, setLinks] = useState(true);
  const linkLayer = useRef(null);
  useEffect(() => {
    const el=host.current;
    let renderer;
    try { renderer=new THREE.WebGLRenderer({antialias:true}); } catch { el.textContent="WebGL unavailable. Switch to the 2D map."; return; }
    const canvas=renderer.domElement, scene=new THREE.Scene();
    scene.background=new THREE.Color(0x050811);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.75));
    el.append(canvas);
    const camera=new THREE.PerspectiveCamera(45,1,.1,10000);
    const controls=new OrbitControls(camera,canvas);
    controls.enableDamping=true;
    controls.maxPolarAngle=Math.PI*.48;
    scene.add(new THREE.HemisphereLight(0xb5dfff,0x172044,1.8));
    const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(20,40,15);scene.add(light);
    const groups=new Map(Object.keys(g.files).sort().map(f=>[f,[]]));
    for(const n of g.nodes) if(groups.has(n.file)) groups.get(n.file).push(n);
    const files=[...groups.keys()], cols=Math.max(1,Math.ceil(Math.sqrt(files.length)));
    const stride=Math.max(8,3+Math.ceil(Math.sqrt(Math.max(1,...[...groups.values()].map(a=>a.length))))*2.2);
    const extent=Math.max(16,cols*stride);
    scene.fog=new THREE.FogExp2(0x050811,.12/extent);
    const grid=new THREE.GridHelper(extent*2,Math.min(160,Math.ceil(extent*2)),0x244a76,0x14243e);grid.position.y=-.16;scene.add(grid);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(extent*2,extent*2),new THREE.MeshBasicMaterial({color:0x080e1c}));ground.rotation.x=-Math.PI/2;ground.position.y=-.2;scene.add(ground);
    const buildings=[], positions=new Map(), degree=new Map(), districts=new Map(), labels=[];
    function label(text,x,y,z,color,detail){const c=document.createElement("canvas");c.width=768;c.height=96;const p=c.getContext("2d");p.font="32px monospace";p.textAlign="center";p.fillStyle="#080e1c";p.fillRect(0,12,768,72);p.fillStyle="#"+color.toString(16).padStart(6,"0");p.fillText(text,384,59,744);const map=new THREE.CanvasTexture(c);const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthWrite:false}));sprite.position.set(x,y,z);sprite.scale.set(detail?5:Math.min(stride,12),detail?.625:1.25,1);scene.add(sprite);labels.push({sprite,detail});}
    for(const e of g.edges) if(e.target&&!e.uncertain) for(const id of [e.source,e.target]) degree.set(id,(degree.get(id)||0)+1);
    const geometry=new THREE.BoxGeometry(1,1,1), outline=new THREE.EdgesGeometry(geometry);
    function tower(w,h,d,x,y,z,color,node){
      const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x101c32,emissive:color,emissiveIntensity:.27,metalness:.65,roughness:.35}));
      mesh.scale.set(w,h,d);mesh.position.set(x,y,z);scene.add(mesh);
      const wire=new THREE.LineSegments(outline,new THREE.LineBasicMaterial({color,transparent:true,opacity:.88}));mesh.add(wire);
      if(node){mesh.userData.node=node;buildings.push(mesh);}
      return mesh;
    }
    const glowCanvas=document.createElement("canvas");glowCanvas.width=glowCanvas.height=64;
    const pen=glowCanvas.getContext("2d"), gradient=pen.createRadialGradient(32,32,0,32,32,32);
    gradient.addColorStop(0,"rgba(255,255,255,0.9)");gradient.addColorStop(.2,"rgba(255,255,255,0.35)");gradient.addColorStop(1,"rgba(255,255,255,0)");pen.fillStyle=gradient;pen.fillRect(0,0,64,64);
    const glowTexture=new THREE.CanvasTexture(glowCanvas);
    files.forEach((f,i)=>{
      const dir=f.split("/").slice(0,-1).join("/")||"root";
      if(!districts.has(dir))districts.set(dir,palette[districts.size%palette.length]);
      const color=districts.get(dir), x=((i%cols)+.5-cols/2)*stride,z=(Math.floor(i/cols)+.5-cols/2)*stride;
      tower(stride-.8,.15,stride-.8,x,0,z,color);
      label(f,x,.7,z+stride/2-.5,color,false);
      const local=groups.get(f),side=Math.max(1,Math.ceil(Math.sqrt(local.length)));
      local.forEach((n,j)=>{
        const h=1.2+Math.log2(1+(n.metrics?.loc||1))*1.3, w=.65+Math.min(.8,(degree.get(n.id)||0)*.08);
        const px=x+((j%side)-(side-1)/2)*2.2,pz=z+(Math.floor(j/side)-(side-1)/2)*2.2;
        const c=n.nodeType?0xffc45c:color;
        const mesh=tower(w,h,w,px,h/2+.1,pz,c,n);
        positions.set(n.id,new THREE.Vector3(px,h+.15,pz));
        label(n.label,px,h+.85,pz,c,true);
        const bands=Math.min(10,Math.floor(h));
        for(let k=1;k<bands;k++){
          const band=new THREE.LineSegments(outline,new THREE.LineBasicMaterial({color:c,transparent:true,opacity:.24}));
          band.scale.set(1.01,.005,1.01);band.position.y=k/bands-.5;mesh.add(band);
        }
        const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture,color:c,transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false}));glow.position.set(px,h+.15,pz);glow.scale.set(2.2,2.2,1);scene.add(glow);
      });
    });
    const layer=new THREE.Group();scene.add(layer);linkLayer.current=layer;
    const points=[],colors=[],particles=[];
    for(const e of g.edges){
      const a=positions.get(e.source),b=positions.get(e.target);
      if(!a||!b||e.uncertain||e.source===e.target)continue;
      const mid=a.clone().lerp(b,.5);mid.y=Math.max(a.y,b.y)+2+Math.min(18,a.distanceTo(b)*.23);
      const curve=new THREE.QuadraticBezierCurve3(a,mid,b), samples=curve.getPoints(24), c=new THREE.Color(e.kind==="api"?0xffc45c:0x35cfff);
      for(let i=1;i<samples.length;i++){points.push(...samples[i-1].toArray(),...samples[i].toArray());colors.push(c.r,c.g,c.b,c.r,c.g,c.b);}
      if(particles.length<300)particles.push(curve);
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(points,3));geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    layer.add(new THREE.LineSegments(geo,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.45,blending:THREE.AdditiveBlending,depthWrite:false})));
    const pulseGeo=new THREE.BufferGeometry(), pulseData=new Float32Array(particles.length*3);pulseGeo.setAttribute("position",new THREE.BufferAttribute(pulseData,3));
    layer.add(new THREE.Points(pulseGeo,new THREE.PointsMaterial({color:0xb7faff,map:glowTexture,size:1.1,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false})));
    reset.current=()=>{camera.position.set(extent*.85,extent*.78,extent*.85);controls.target.set(0,0,0);controls.update();};reset.current();
    const resize=new ResizeObserver(()=>{const w=Math.max(1,el.clientWidth),h=Math.max(480,Math.min(720,window.innerHeight*.68));renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();});resize.observe(el);
    const ray=new THREE.Raycaster(), pointer=new THREE.Vector2();
    function hit(e){const r=canvas.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(pointer,camera);return ray.intersectObjects(buildings,false)[0]?.object.userData.node;}
    canvas.onpointermove=e=>{const n=hit(e);tip(n||null);canvas.style.cursor=n?"pointer":"grab";};canvas.onpointerleave=()=>tip(null);
    let down;canvas.onpointerdown=e=>{down=[e.clientX,e.clientY];};canvas.onclick=e=>{if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<5){const n=hit(e);if(n)selectRef.current(n);}};
    let frame;function animate(t){frame=requestAnimationFrame(animate);controls.update();for(const {sprite,detail} of labels) sprite.visible=!detail||camera.position.distanceTo(sprite.position)<Math.min(35,stride*2.5);if(layer.visible){particles.forEach((curve,i)=>curve.getPoint((t*.0003+i*.618)%1).toArray(pulseData,i*3));pulseGeo.attributes.position.needsUpdate=true;}renderer.render(scene,camera);}frame=requestAnimationFrame(animate);
    return()=>{cancelAnimationFrame(frame);resize.disconnect();controls.dispose();const disposed=new Set();scene.traverse(o=>{for(const resource of [o.geometry,o.material])if(resource&&!disposed.has(resource)){resource.map?.dispose();resource.dispose();disposed.add(resource);}});glowTexture.dispose();renderer.dispose();canvas.remove();linkLayer.current=null;reset.current=null;};
  },[g]);
  useEffect(() => { if (linkLayer.current) linkLayer.current.visible = links; }, [g, links]);
  return <div className="city-frame" style={{background:"#050811",border:"1px solid #26334b",borderRadius:8,overflow:"hidden"}}>
    <div style={{display:"flex",flexWrap:"wrap",gap:14,alignItems:"center",padding:"12px 16px",color:"#b6c9e4",fontSize:12}}>
      <strong style={{color:"#79eaff"}}>CODE CITY / 3D</strong><span>{Object.keys(g.files).length} districts · {g.nodes.length} symbols · {g.edges.filter(e=>e.target&&!e.uncertain).length} resolved links</span>
      <button aria-pressed={links} onClick={()=>setLinks(v=>!v)}>{links?"Hide":"Show"} links</button><button onClick={()=>reset.current?.()}>Reset camera</button>
    </div>
    <div style={{display:"flex",flexWrap:"wrap",gap:12,padding:"0 16px 10px",fontSize:11,color:"#b6c9e4"}}>{[...new Set(Object.keys(g.files).sort().map(f=>f.split("/").slice(0,-1).join("/")||"root"))].map((dir,i)=><span key={dir}><span style={{color:"#"+palette[i%palette.length].toString(16).padStart(6,"0")}}>● </span>{dir}</span>)}<span style={{color:"#ffc45c"}}>● System nodes</span></div>
    <div ref={host} style={{width:"100%",minHeight:480}}/>
    <output style={{display:"block",padding:"12px 16px",color:"#a9bfdc",fontSize:12}}>{hover?hover.label+" · "+hover.file+":"+hover.start_line+" · Complexity "+(hover.metrics?.complexity??"—"):"Tower height = source lines · Width = connectivity · Color = directory · Drag to orbit · Click to inspect"}</output>
  </div>;
}
