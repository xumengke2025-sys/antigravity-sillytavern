// Only exchange explicit selection/hand-off requests with the owning panel.
// Generation, account credentials, uploads and chat persistence stay with their respective apps.
(()=>{
    if(parent===window)return;
    history.replaceState(null,'','/night-watch-frame');
    const send=(type,extra={})=>parent.postMessage({type:'night-watch-frame',state:type,...extra},'*');
    const ready=setInterval(()=>{
        if(document.querySelector('#send_textarea')&&!document.querySelector('#preloader')){clearInterval(ready);send('ready');}
    },250);
    setTimeout(()=>clearInterval(ready),90000);
    window.addEventListener('message',async e=>{
        if(e.source!==parent || e.data?.type!=='night-watch-action')return;
        try{
            const ctx=window.SillyTavern?.getContext?.();
            if(!ctx)throw Error('酒馆仍在加载。');
            if(e.data.action==='select'){
                const api=await import('/script.js');
                await api.getCharacters();
                const i=api.characters.findIndex(c=>c.avatar===e.data.id);
                if(i<0)throw Error('角色库中没有这张卡。');
                const resume=JSON.parse(sessionStorage.getItem('night-watch-resume')||'null');
                sessionStorage.removeItem('night-watch-resume');
                await api.selectCharacterById(i,{switchMenu:false});
                const now=window.SillyTavern.getContext();
                if(resume?.avatar===e.data.id && Date.now()-resume.time<90000 && !now.groupId &&
                    now.characters[now.characterId]?.avatar===resume.avatar && now.chatId!==resume.id){
                    await api.openCharacterChat(resume.id);
                }
                send('selected');return;
            }
            if(e.data.action!=='handoff')return;
            const fields=ctx.getCharacterCardFields();
            const history=ctx.chat.filter(m=>!m.is_system).slice(-12).map(m=>({name:m.name,text:String(m.mes??'')}));
            const wi=await import('/scripts/world-info.js');
            const scan=await wi.checkWorldInfo(history.slice().reverse().map(m=>wi.world_info_include_names?m.name+': '+m.text:m.text),ctx.maxContext??8192,true,{
                trigger:'normal',personaDescription:fields.persona??'',characterDescription:fields.description??'',characterPersonality:fields.personality??'',characterDepthPrompt:fields.charDepthPrompt??'',scenario:fields.scenario??'',creatorNotes:fields.creatorNotes??''
            });
            const info={角色:ctx.name2,玩家:ctx.name1,设定:fields.description,场景:fields.scenario,群组:ctx.groupId?ctx.groups.find(g=>String(g.id)===String(ctx.groupId))?.members:undefined,世界书:[...scan.allActivatedEntries].map(v=>({名称:v.comment||v.uid,内容:ctx.substituteParams(v.content??'')})),最近对话:history};
            const payload=JSON.stringify(info,null,2);
            if(payload.length>100000)throw Error('当前场景超出单次交接容量，请在角色档案中选择要带入的条目。');
            e.source.postMessage({type:'night-watch-frame',state:'handoff',payload},e.origin);
        }catch(err){e.source.postMessage({type:'night-watch-frame',state:'error',message:err.message},e.origin);}
    });
})();
