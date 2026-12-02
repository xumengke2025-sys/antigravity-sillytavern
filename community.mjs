import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {read} from './SillyTavern/src/character-card-parser.js';

const root=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(path.join(root,'SillyTavern/package.json'));
const {default:fetch}=await import(pathToFileURL(require.resolve('node-fetch')).href);
const {HttpsProxyAgent}=require('https-proxy-agent');
const catalog=JSON.parse(await fs.readFile(path.join(root,'community-catalog.json'),'utf8'));
const user=path.join(root,'state/data/default-user');
let proxy=process.env.HTTPS_PROXY || process.env.https_proxy;
if(!proxy && process.platform==='win32'){
    try {
        const address=execFileSync('powershell.exe',['-NoProfile','-Command',"(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' | Where-Object ProxyEnable -eq 1).ProxyServer"],{encoding:'utf8',windowsHide:true}).trim();
        if(/^(127\.0\.0\.1|localhost):\d+$/.test(address)) proxy='http://'+address;
    }catch{}
}
const agent=proxy?new HttpsProxyAgent(proxy):undefined;
async function download(url){
    const res=await fetch(url,{agent,signal:AbortSignal.timeout(25000),size:16*1024*1024});
    if(!res.ok)throw Error('HTTP '+res.status);
    return Buffer.from(await res.arrayBuffer());
}
async function install(item,folderName){
    const card=folderName==='characters';
    const name=folderName==='sysprompt'?'Chub · '+item.name:item.name;
    const folder=path.join(user,folderName);
    await fs.mkdir(folder,{recursive:true});
    const dest=path.join(folder,name+(card?'.png':'.json'));
    try {await fs.access(dest);return;}catch(e){if(e.code!=='ENOENT')throw e;}
    let bytes;
    if(card){
        bytes=await download('https://avatars.charhub.io/avatars/'+item.source+'/chara_card_v2.png');
        const data=JSON.parse(read(bytes)).data;
        if(data?.name!==name || !(data.description || data.first_mes))throw Error('原卡校验失败');
    }else if(folderName==='worlds'){
        bytes=await download('https://api.chub.ai/api/v4/projects/'+item.id+'/repository/files/raw%252Fsillytavern_raw.json/raw');
        const entries=JSON.parse(bytes).entries;
        if(!entries || Array.isArray(entries) || !Object.values(entries).some(e=>typeof e?.content==='string' && e.content.trim()))throw Error('世界书缺少有效条目');
    }else{
        const raw=await download('https://api.chub.ai/api/'+item.source+'?full=true');
        const config=JSON.parse(raw).node?.definition?.definition?.config;
        const content=config?.jailbreak_prompt?.value || '';
        const post_history=config?.post_history_instructions?.value || '';
        if(typeof content!=='string' || typeof post_history!=='string' || !(content || post_history))throw Error('未找到可用的原提示词');
        bytes=Buffer.from(JSON.stringify({name,content,post_history},null,2));
    }
    const tmp=path.join(folder,randomUUID()+'.part');
    try{
        await fs.writeFile(tmp,bytes,{flag:'wx'});
        try{await fs.link(tmp,dest);}catch(e){if(e.code!=='EEXIST')throw e;}
    }finally{await fs.rm(tmp,{force:true});}
    console.log('已安装 '+name);
}
const jobs=[...catalog.characters.map(x=>[x,'characters']),...catalog.lorebooks.map(x=>[x,'worlds']),...catalog.presets.map(x=>[x,'sysprompt'])];
let failures=0;
for(let offset=0;offset<jobs.length;offset+=4){
    await Promise.all(jobs.slice(offset,offset+4).map(async ([item,folderName])=>{
        try{await install(item,folderName);}catch(error){failures++;console.error(item.name+'：'+error.message);}
    }));
}
if(failures){console.error('有资料未能下载，可再次运行 npm.cmd run community。');process.exitCode=1;}
