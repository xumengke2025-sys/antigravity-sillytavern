// Local, single-use frame tickets. Never use an account credential in a URL.
import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const folder=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../state/frame-tickets');
fs.mkdirSync(folder,{recursive:true});
const cookiePath=path.join(folder,'session-marker');
try{fs.writeFileSync(cookiePath,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});}catch(error){if(error.code!=='EEXIST')throw error;}
export const marker=fs.readFileSync(cookiePath,'utf8');
const digest=s=>createHash('sha256').update(s).digest('hex');
export function issueTicket(){
    for(const f of fs.readdirSync(folder)) if(f.endsWith('.ticket')){const p=path.join(folder,f);try{if(Date.now()-fs.statSync(p).mtimeMs>120000)fs.unlinkSync(p);}catch(e){if(e.code!=='ENOENT')throw e;}}
    const ticket=randomBytes(32).toString('hex');
    fs.writeFileSync(path.join(folder,digest(ticket)+'.ticket'),'',{flag:'wx'});return ticket;
}
export function consumeTicket(ticket){
    if(typeof ticket!=='string'||!/^[a-f\d]{64}$/.test(ticket))return false;
    const file=path.join(folder,digest(ticket)+'.ticket');
    try{const age=Date.now()-fs.statSync(file).mtimeMs;fs.unlinkSync(file);return age<120000;}catch(e){if(e.code==='ENOENT')return false;throw e;}
}