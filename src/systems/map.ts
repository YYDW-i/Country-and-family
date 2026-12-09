import type { Camera, GameMap, Point, Terrain } from '../core/types';
export const terrainSpeed:Record<Terrain,number>={plain:1,road:1.3,hill:.75,forest:.6,mountain:0,marsh:.4,river:0,bridge:1};
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
export const screenToWorld=(p:Point,c:Camera):Point=>({x:(p.x-c.x)/c.zoom,y:(p.y-c.y)/c.zoom});
export const worldToScreen=(p:Point,c:Camera):Point=>({x:p.x*c.zoom+c.x,y:p.y*c.zoom+c.y});
export function terrainAt(map:GameMap,p:Point):Terrain {return map.cells[Math.floor(p.y)*map.size+Math.floor(p.x)]??'mountain';}
export function passable(map:GameMap,p:Point){return p.x>=0&&p.y>=0&&p.x<map.size&&p.y<map.size&&terrainSpeed[terrainAt(map,p)]>0;}
export function findPath(map:GameMap,from:Point,to:Point):Point[]{
 if(!passable(map,from)||!passable(map,to))return [];
 const n=map.size,s=Math.floor(from.y)*n+Math.floor(from.x),goal=Math.floor(to.y)*n+Math.floor(to.x);
 if(s===goal)return [{...to}];
 const costs=new Float64Array(n*n).fill(Infinity),parent=new Int32Array(n*n).fill(-1),closed=new Uint8Array(n*n);
 const heap:{id:number;score:number}[]=[];
 const push=(id:number,score:number)=>{let i=heap.length;heap.push({id,score});while(i>0){const p=(i-1)>>1;if(heap[p].score<=score)break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p;}};
 const pop=()=>{const first=heap[0],last=heap.pop()!;if(heap.length){heap[0]=last;let i=0;while(true){let j=i*2+1;if(j>=heap.length)break;if(j+1<heap.length&&heap[j+1].score<heap[j].score)j++;if(heap[i].score<=heap[j].score)break;[heap[i],heap[j]]=[heap[j],heap[i]];i=j;}}return first.id;};
 costs[s]=0;push(s,0);
 while(heap.length){const id=pop();if(closed[id])continue;if(id===goal){const path:Point[]=[{...to}];let p=parent[id];while(p!==s&&p>=0){path.push({x:p%n+.5,y:Math.floor(p/n)+.5});p=parent[p];}return path.reverse();}closed[id]=1;const x=id%n,y=Math.floor(id/n);
 for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=n||ny>=n)continue;const next=ny*n+nx,sp=terrainSpeed[map.cells[next]];if(!sp||closed[next])continue;const g=costs[id]+1/sp;if(g<costs[next]){parent[next]=id;costs[next]=g;push(next,g+(Math.abs(nx-goal%n)+Math.abs(ny-Math.floor(goal/n)))/1.3);}}}
 return [];
}
export const riverX=(y:number)=>64+Math.sin(y*.075)*7+Math.sin(y*.16)*2;
export function makeMap(id='linchuan'):GameMap {
 const cells:Terrain[]=[],ridge=id==='cangling';
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  let t:Terrain='plain';const noise=Math.sin(x*.3+y*.15)+Math.cos(y*.29-x*.16);
  if(noise>1.05)t='forest';else if(noise< -1.1)t='hill';
  if((x<14&&y<34)||(x>110&&y>89)||(ridge&&x>22&&x<38&&y<48))t='mountain';
  if(Math.abs(x-riverX(y))<2.4)t='river';
  if((Math.abs(y-41)<1.6||Math.abs(y-83)<1.6)&&x>12&&x<116)t='road';
  if(Math.abs(x-riverX(y))<3&&(Math.abs(y-41)<2||Math.abs(y-83)<2))t='bridge';
  if(Math.abs(x-riverX(y))<2.4&&t==='road')t='river';
  if(x>75&&x<91&&y>100&&t==='plain')t='marsh';cells.push(t);
 }
 return {id,size:128,cells,facilities:[
 {id:'west',name:'靖安大营',type:'camp',position:{x:23,y:70},owner:'sheng',food:60000,capture:0},
 {id:'north',name:'青石渡',type:'bridge',position:{x:riverX(41),y:41},owner:null,food:0,capture:0},
 {id:'south',name:'落雁桥',type:'bridge',position:{x:riverX(83),y:83},owner:null,food:0,capture:0},
 {id:'city',name:id==='cangling'?'苍岭关':id==='dongan'?'东安城':'临川城',type:'city',position:{x:96,y:60},owner:'shuo',food:80000,capture:0},
 {id:'pass',name:'苍梧隘',type:'pass',position:{x:33,y:27},owner:null,food:10000,capture:0}]};
}
