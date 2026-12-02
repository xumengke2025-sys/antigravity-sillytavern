// Gate ordering follows Tavern Fusion v3.0.3-preview and SillyTavern's world_info_logic.
// Full generation uses SillyTavern itself. The native index performs keyword lookup only.
import { Worker, parentPort, workerData } from 'node:worker_threads';
function matches(key, input, e){
    const needle=String(key).trim();
    if(!needle)return false;
    const parts=needle.match(/^\/(.+)\/([dgimsuvy]*)$/s);
    if(parts){try{return new RegExp(parts[1],parts[2]).test(input);}catch{return false;}}
    const word=e.caseSensitive?needle:needle.toLowerCase();
    const text=e.caseSensitive?input:input.toLowerCase();
    if(!e.wholeWords || /\s/u.test(word))return text.includes(word);
    const escaped=Array.from(word,x=>'\\^$.*+?()[]{}|'.includes(x)?'\\'+x:x).join('');
    return new RegExp('(?:^|\\W)'+escaped+'(?:$|\\W)').test(text);
}
export function selectMatches(entries,text){
    return entries.filter(e=>{
        if(!e.enabled)return false;
        if(e.constant)return true;
        if(!e.keys.some(key=>matches(key,text,e)))return false;
        if(!e.selective || !e.secondary?.length)return true;
        const hits=e.secondary.map(key=>matches(key,text,e));
        switch(Number(e.logic)){
            case 1:return !hits.every(Boolean);
            case 2:return !hits.some(Boolean);
            case 3:return hits.every(Boolean);
            default:return hits.some(Boolean);
        }
    }).sort((a,b)=>b.order-a.order);
}
if(parentPort && workerData?.job==='lore') {
    parentPort.postMessage(selectMatches(workerData.entries,workerData.text).map(e=>e.id));
}
export async function lookup(entries,text){
    // Imported regexes run in a disposable worker so an expensive pattern cannot block the host.
    const worker=new Worker(new URL(import.meta.url),{workerData:{job:'lore',entries,text},execArgv:[]});
    return new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>{worker.terminate();reject(new Error('条目匹配超时，请检查世界书正则或改为手动勾选。'));},1800);
        worker.once('message',result=>{clearTimeout(timeout);resolve(result);});
        worker.once('error',error=>{clearTimeout(timeout);reject(error);});
        worker.once('exit',code=>{clearTimeout(timeout);if(code)reject(new Error('匹配已中止。'));});
    });
}