import type { Army, World, TroopType } from './types';
import { makeMap } from '../systems/map';
export const strength=(a:Army)=>a.cohorts.reduce((s,c)=>s+c.count,0);
export function average(a:Army,key:'training'|'experience'|'equipment'){const n=strength(a);return n?a.cohorts.reduce((s,c)=>s+c.count*c[key],0)/n:0;}
export const veterans=(a:Army)=>a.cohorts.filter(c=>c.experience>=40).reduce((s,c)=>s+c.count,0);
export const clamp=(v:number,min=0,max=100)=>Math.max(min,Math.min(max,v));
export function createWorld(scenarioId='linchuan',seed=1948):World {
 const types:TroopType[]=['heavyInfantry','spearmen','archers','lightCavalry','lightInfantry','heavyCavalry'];
 const armies:Army[]=[];
 for(const faction of ['sheng','shuo'] as const) for(let i=0;i<6;i++){
  const count=[4200,3600,2800,2400,3200,1800][i];
  armies.push({id:(faction==='sheng'?'s':'n')+i,name:(faction==='sheng'?['玄甲军','长风营','穿云营','骁骑营','武卫军','虎贲骑']:['铁浮屠','北府军','神臂营','逐风骑','朔方军','苍狼骑'])[i],factionId:faction,
   cohorts:[{id:`${faction}${i}v`,troopType:types[i],count:Math.floor(count*.3),training:78,experience:55,equipment:85,engagement:0},{id:`${faction}${i}r`,troopType:types[i],count:Math.ceil(count*.7),training:62,experience:18,equipment:72,engagement:0}],
   position:{x:faction==='sheng'?32+(i%2)*8:92+(i%2)*8,y:45+Math.floor(i/2)*14},facing:faction==='sheng'?0:Math.PI,morale:86,organization:92,stamina:100,food:100,equipmentReserve:80,status:'idle',orders:[],battlesParticipated:0,battlesWon:0,history:[],initialStrength:count,lossCarry:0,supplied:true,honors:[],founded:'景和元年'});
 }
 return {schemaVersion:1,scenarioId,seed,rng:seed,tick:0,accumulator:0,map:makeMap(scenarioId),armies,nextOrder:0,difficulty:'normal',phase:'battle',result:null,events:[{tick:0,text:'诸军已就位，静候将令。'}],resources:{sheng:{food:150000,equipment:12000,recruits:8000},shuo:{food:150000,equipment:12000,recruits:8000}},intelligence:{sheng:{},shuo:{}},aiLog:[],campaignIndex:0,settled:false};
}
