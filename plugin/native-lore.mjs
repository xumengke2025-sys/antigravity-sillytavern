import {character,world} from './library.mjs';
import {lookup} from './match.mjs';

export async function findLore({source,id,scene}){
    const entries=source==='card'?(await character(id)).lore:(await world(id)).entries;
    const ids=await lookup(entries,scene);
    const byId=new Map(entries.map(e=>[e.id,e]));
    return {ids,entries:ids.map(key=>{const e=byId.get(key);return {name:e.name,text:e.text};})};
}