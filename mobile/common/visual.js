import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
const COLORS=[[0,0x155ddd],[.28,0x00a9ef],[.55,0x00dec9],[.8,0xa6ee55],[1,0xf4f17b]];
function colorAt(t){
 t=Math.max(0,Math.min(1,t));
 for(let i=1;i<COLORS.length;i++)if(t<=COLORS[i][0])return new THREE.Color(COLORS[i-1][1]).lerp(new THREE.Color(COLORS[i][1]),(t-COLORS[i-1][0])/(COLORS[i][0]-COLORS[i-1][0]));
 return new THREE.Color(COLORS[COLORS.length-1][1]);
}
export function mountVisual(root){
 const host=root.querySelector('.fp-surface'),chartHost=root.querySelector('.fp-chart');
 const chart=document.createElement('canvas');chart.setAttribute('aria-label','实时接收曲线');chart.style.cssText='width:100%;height:100%;display:block';chartHost.appendChild(chart);
 let state={active:true,points:[],amplitude:0,valid:false,metric:'resistance',windowSeconds:15},width=0,height=0,current=0,lastFrame=0,dead=false;
 let renderer,scene,camera,controls,geometry,mesh,grid,frameId,observer,fallback;
 try{
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setClearColor(0x0d202b,0);
  renderer.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none';renderer.domElement.setAttribute('aria-label','可旋转的单点响应三维示意');host.appendChild(renderer.domElement);
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(38,1,.1,100);camera.position.set(6.3,5.6,7.0);
  controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,.55,0);controls.enablePan=false;controls.enableDamping=true;controls.dampingFactor=.08;controls.minDistance=6;controls.maxDistance=14;controls.maxPolarAngle=Math.PI*.47;controls.minPolarAngle=.18;controls.update();
  scene.add(new THREE.HemisphereLight(0xd5f9ff,0x143149,2.0));const light=new THREE.DirectionalLight(0xffffff,2.2);light.position.set(3,7,4);scene.add(light);
  geometry=new THREE.PlaneGeometry(5.6,5.6,48,48);geometry.rotateX(-Math.PI/2);geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count*3),3));
  mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.05,side:THREE.DoubleSide}));scene.add(mesh);
  const wire=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0xa7f5ef,wireframe:true,transparent:true,opacity:.11,depthWrite:false}));scene.add(wire);
  grid=new THREE.GridHelper(7,14,0x345967,0x183b49);grid.position.y=-.025;scene.add(grid);
 }catch(e){
  if(renderer){renderer.dispose();renderer.domElement.remove();}
  fallback=document.createElement('canvas');fallback.style.cssText='width:100%;height:100%;display:block';fallback.setAttribute('aria-label','单点响应三维网格示意');host.appendChild(fallback);
 }
 function resize(){
  const box=host.getBoundingClientRect();width=Math.max(10,box.width);height=Math.max(10,box.height);
  if(renderer&&!fallback){renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();}
  if(fallback){fallback.width=width*2;fallback.height=height*2;}
  const c=chartHost.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);chart.width=Math.max(20,c.width)*dpr;chart.height=Math.max(20,c.height)*dpr;drawChart();
 }
 function surface(){
  if(fallback){drawSoftwareSurface();return;}
  const pos=geometry.attributes.position,col=geometry.attributes.color;
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),z=pos.getZ(i),gaussian=Math.exp(-.5*(x*x+z*z)/.64),y=.025+current*2.5*gaussian;
   pos.setY(i,y);const c=colorAt(current*gaussian);col.setXYZ(i,c.r,c.g,c.b);
  }
  pos.needsUpdate=true;col.needsUpdate=true;geometry.computeVertexNormals();
 }
 function drawSoftwareSurface(){
  const ctx=fallback.getContext('2d'),w=fallback.width,h=fallback.height;ctx.clearRect(0,0,w,h);
  const project=(x,z,y)=>[w*.5+(x-z)*w*.078,h*.65+(x+z)*h*.045-y*h*.20];
  for(let j=0;j<27;j++)for(let i=0;i<27;i++){
   const x=-2.8+i*5.6/27,z=-2.8+j*5.6/27,step=5.6/27;
   const verts=[[x,z],[x+step,z],[x+step,z+step],[x,z+step]],g=Math.exp(-.5*(x*x+z*z)/.64);
   ctx.beginPath();verts.forEach(([a,b],k)=>{const p=project(a,b,current*2.5*Math.exp(-.5*(a*a+b*b)/.64));if(!k)ctx.moveTo(...p);else ctx.lineTo(...p);});ctx.closePath();ctx.fillStyle='#'+colorAt(current*g).getHexString();ctx.fill();ctx.strokeStyle='rgba(100,200,220,.15)';ctx.lineWidth=.5;ctx.stroke();
  }
 }
 function drawChart(){
  const ctx=chart.getContext('2d'),dpr=Math.min(window.devicePixelRatio||1,2),w=chart.width/dpr,h=chart.height/dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const left=46,right=w-12,top=16,bottom=h-25,metric=state.metric;
  const unit=metric==='pressure'?'kPa':metric==='response'?'%':metric==='voltage'?'V':metric==='position'?'%':'kΩ';ctx.font='10px sans-serif';ctx.fillStyle='#7b98a7';ctx.fillText(unit,4,11);
  const pts=state.points||[],value=p=>metric==='pressure'?p.pressure:metric==='response'&&Number.isFinite(p.response)?Math.abs(p.response)*100:metric==='voltage'?p.voltage:metric==='position'?p.position:p.resistance===null?null:p.resistance/1000;
  const valid=pts.map(value).filter(v=>v!==null&&Number.isFinite(v));
  let low=valid.length?Math.min(...valid):0,high=valid.length?Math.max(...valid):1;
  const pad=Math.max((high-low)*.15,metric==='pressure'?.1:.1);low=Math.max(0,low-pad);high+=pad;
  for(let i=0;i<4;i++){
   const y=bottom-(bottom-top)*i/3;ctx.strokeStyle='#1d3541';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();
   ctx.fillStyle='#7b98a7';ctx.textAlign='right';ctx.fillText((low+(high-low)*i/3).toFixed(1),left-7,y+3);
  }
  const now=state.now||Date.now(),seconds=state.windowSeconds||15;ctx.textAlign='center';
  for(let i=0;i<4;i++)ctx.fillText('-'+Math.round(seconds*(3-i)/3)+'s',left+(right-left)*i/3,h-6);
  ctx.strokeStyle=state.source==='demo'?'#eab86a':'#52e1c8';ctx.lineWidth=1.8;ctx.lineJoin='round';ctx.beginPath();let previous=null;
  for(const p of pts){
   const v=value(p),x=left+(1-(now-p.time)/(seconds*1000))*(right-left),y=bottom-(v-low)/(high-low)*(bottom-top);
   if(v===null||!Number.isFinite(v)||x<left){previous=null;continue;}
   if(!previous||p.segment!==previous.segment||p.time-previous.time>500)ctx.moveTo(x,y);else ctx.lineTo(x,y);previous=p;
  }
  ctx.stroke();
  if(!valid.length){ctx.fillStyle='#688594';ctx.textAlign='center';ctx.fillText('等待有效数据',w/2,(top+bottom)/2);}
 }
 function animate(time){
  if(dead)return;frameId=requestAnimationFrame(animate);
  if(!state.active||time-lastFrame<32)return;lastFrame=time;
  const target=state.valid?Math.max(0,Math.min(1,state.amplitude||0)):0;
  const next=current+(target-current)*.18;
  if(Math.abs(next-current)>.0001||lastFrame<100){current=next;surface();}
  if(renderer&&!fallback){controls.update();renderer.render(scene,camera);}
 }
 resize();surface();window.addEventListener('resize',resize);
 if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(resize);observer.observe(host);observer.observe(chartHost);}
 frameId=requestAnimationFrame(animate);
 return {
  setData(data){state={...state,...data};drawChart();},
  dispose(){dead=true;cancelAnimationFrame(frameId);observer?.disconnect();window.removeEventListener('resize',resize);controls?.dispose();geometry?.dispose();scene?.traverse(o=>{if(o.material)o.material.dispose();if(o.geometry&&o.geometry!==geometry)o.geometry.dispose();});renderer?.dispose();renderer?.forceContextLoss();renderer?.domElement.remove();fallback?.remove();chart.remove();}
 };
}
