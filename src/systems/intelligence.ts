import type { Faction,Observation,World } from '../core/types';
import { strength } from '../core/world';
import { distance,terrainAt } from './map';
import balance from '../../data/balance.json';
export function updateIntelligence(w:World){for(const faction of ['sheng','shuo'] as const){const contacts=w.intelligence[faction];for(const c of Object.values(contacts))c.current=false;
 const friends=w.armies.filter(a=>a.factionId===faction&&strength(a)>0);for(const enemy of w.armies.filter(a=>a.factionId!==faction&&strength(a)>0)){
  const d=Math.min(...friends.map(a=>distance(a.position,enemy.position)/(terrainAt(w.map,enemy.position)==='forest'?0.75:1)));if(d>balance.vision.radius)continue;
  const level=d<=balance.vision.detailRadius?'detailed':d<=balance.vision.basicRadius?'basic':'vague';
  contacts[enemy.id]={id:enemy.id,name:level==='vague'?'不明军团':enemy.name,position:{...enemy.position},facing:enemy.facing,count:level==='detailed'?strength(enemy):level==='basic'?Math.round(strength(enemy)/500)*500:null,type:level==='vague'?null:enemy.cohorts[0].troopType,seenAt:w.tick,level,current:true,factionId:enemy.factionId};
 }} }
export function observe(w:World,faction:Faction):Observation {
 return structuredClone({tick:w.tick,scenarioId:w.scenarioId,map:{...w.map,facilities:w.map.facilities.map(f=>({...f,food:f.owner===faction?f.food:0}))},armies:w.armies.filter(a=>a.factionId===faction),contacts:Object.values(w.intelligence[faction]),events:w.events.filter(e=>!e.factionId||e.factionId===faction),resources:w.resources[faction],phase:w.phase,result:w.result,difficulty:w.difficulty});
}
