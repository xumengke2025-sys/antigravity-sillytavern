import { openLocalSession,origin } from './service.mjs';
export async function library() {
    const post = await openLocalSession();
    const [characters,worlds]=await Promise.all([post('/api/characters/all',{}),post('/api/worldinfo/list',{})]);
    return {characters:characters.map(c=>({id:c.avatar,name:c.name})),worlds:worlds.map(w=>({id:w.file_id,name:w.name}))};
}
function safeName(id) {
    if (typeof id !== 'string' || !id || /[\\/:\x00-\x1f]/u.test(id) || id==='.' || id==='..') throw new Error('无效的资料名称。');
    return id;
}
export async function character(id) {
    const post=await openLocalSession();
    const c=await post('/api/characters/get',{avatar_url:safeName(id)});
    const d=c.data??c;
    const fields={名称:d.name,描述:d.description,性格:d.personality,场景:d.scenario,开场白:d.first_mes,对话示例:d.mes_example,角色提示:d.system_prompt,末尾提示:d.post_history_instructions};
    const lore=entries(d.character_book?.entries);
    let portrait='';
    const res=await fetch(origin+'/thumbnail?type=avatar&file='+encodeURIComponent(id),{redirect:'error',signal:AbortSignal.timeout(5000)});
    if(res.ok && res.headers.get('content-type')?.startsWith('image/')) {
        const bytes=Buffer.from(await res.arrayBuffer());
        if(bytes.length<=300000) portrait='data:'+res.headers.get('content-type').split(';')[0]+';base64,'+bytes.toString('base64');
    }
    return {name:c.name,spec:c.spec_version??'',fields,lore,world:d.extensions?.world??'',portrait};
}
function entries(raw) {
    return Object.entries(raw??{}).filter(([,v])=>v && typeof v==='object').map(([key,v])=>({
        id:String(v.uid??v.id??key),name:String(v.comment||v.name||(v.key??v.keys??[]).join('、')||('条目 '+key)),
        secondary:v.keysecondary??v.secondary_keys??[],selective:v.selective??false,logic:v.selectiveLogic??v.extensions?.selectiveLogic??0,caseSensitive:v.caseSensitive??v.case_sensitive??false,wholeWords:v.matchWholeWords??v.extensions?.match_whole_words??false,order:Number(v.order??v.insertion_order??100),keys:v.key??v.keys??[],text:String(v.content??''),enabled:v.disable!==true && v.enabled!==false,constant:!!v.constant
    }));
}
export async function world(id) {
    const post=await openLocalSession();
    const data=await post('/api/worldinfo/get',{name:safeName(id)});
    return {entries:entries(data.entries)};
}