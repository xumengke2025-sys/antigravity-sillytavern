import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {root} from './service.mjs';
const file=path.join(root,'state','last-choice.json');
export async function loadChoice(){
    try{return JSON.parse(await fs.readFile(file,'utf8'));}catch(error){if(error.code==='ENOENT')return {};throw error;}
}
export async function saveChoice(choice){
    const tmp=file+'.'+randomUUID()+'.tmp';
    await fs.writeFile(tmp,JSON.stringify(choice),'utf8');
    try{await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true});}
    return {saved:true};
}