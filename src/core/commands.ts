import type { Faction, OrderKind, Point, World } from './types';
import { findPath } from '../systems/map';
import { strength } from './world';
export function issueOrder(w:World,faction:Faction,ids:string[],kind:OrderKind,target?:Point,append=false):{ok:boolean;message:string}{
 if(w.result)return {ok:false,message:'战役已经结束'};
 const armies=ids.map(id=>w.armies.find(a=>a.id===id));
 if(!armies.length||armies.some(a=>!a||a.factionId!==faction||strength(a)===0))return {ok:false,message:'请选择可指挥的我方军团'};
 for(const a of armies){if(a!.status==='routed')return {ok:false,message:'溃散军团须重新集结'};if(a!.status==='fighting'&&kind==='rest')return {ok:false,message:'交战中无法休整，请先撤退'};}
 const orders=[];
 for(const a of armies){const army=a!,pos=target??army.position;const from=append&&army.orders.length?army.orders.at(-1)!.target:army.position;const path=['move','attack','retreat'].includes(kind)?findPath(w.map,from,pos):[];if(['move','attack','retreat'].includes(kind)&&!path.length)return {ok:false,message:'目标不可达：河流须经桥渡，山峰无法通行'};orders.push({army,pos,path});}
 for(const {army,pos,path} of orders){const order={id:`order-${++w.nextOrder}`,kind,target:{...pos},issuedAt:w.tick,path,state:'active' as const};if(append)army.orders.push({...order,state:'queued'});else army.orders=[order];army.status=kind==='rest'?'resting':kind==='defend'?'defending':kind==='retreat'?'retreating':'marching';}
 return {ok:true,message:`${armies.length}支军团已接令`};
}
