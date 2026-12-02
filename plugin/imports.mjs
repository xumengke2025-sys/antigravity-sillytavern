import {openLocalSession,root} from './service.mjs';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../SillyTavern/package.json',import.meta.url));
const sanitize=require('sanitize-filename');

// Stage through the original importer, then publish the validated file without replacing other books.
async function importWorld(post,name,bytes){
    const json=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
    if(!json.entries || typeof json.entries!=='object') throw new Error('请在完整酒馆中使用对应格式的世界书转换器。');
    const folder=path.join(root,'state','data','default-user','worlds');
    const staging='night-watch-upload-'+randomUUID();
    const form=new FormData();
    form.append('avatar',new Blob([JSON.stringify(json)]),staging+'.json');
    const res=await post('/api/worldinfo/import',form);
    if(res.name!==staging)throw new Error('酒馆未能读取世界书。');
    const staged=path.join(folder,staging+'.json');
    try{
        const base=path.parse(name).name;
        for(let n=1;n<10000;n++){
            const id=n===1?base:base+' ('+n+')';
            try{await fs.link(staged,path.join(folder,id+'.json'));return {id};}
            catch(error){if(error.code!=='EEXIST')throw error;}
        }
        throw new Error('世界书重名过多，请换一个文件名。');
    }finally{await fs.unlink(staged);}
}
export async function importFile({kind,name,base64}){
    if(!name || name!==sanitize(name) || path.basename(name)!==name || !path.parse(name).name)throw new Error('文件名无效。');
    const ext=path.extname(name).slice(1).toLowerCase();
    if(!(kind==='world'?['json']:['png','json','charx','yaml','yml','byaf']).includes(ext))throw new Error('请选择酒馆支持的格式。');
    const bytes=Buffer.from(base64,'base64');
    if(!bytes.length || bytes.length>4*1024*1024)throw new Error('超过 4 MiB 的文件请在完整酒馆中导入。');
    const post=await openLocalSession();
    if(kind==='world')return importWorld(post,name,bytes);
    const form=new FormData();
    form.append('file_type',ext);form.append('avatar',new Blob([bytes]),name);
    const result=await post('/api/characters/import',form);
    if(!result.file_name||result.error)throw new Error('原版酒馆无法解析这个文件。');
    return {id:result.file_name+'.png'};
}