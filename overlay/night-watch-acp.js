// Loaded only in the Antigravity plugin's 
const context = () => window.SillyTavern.getContext();
const form = document.querySelector('#send_form');
const input = document.querySelector('#send_textarea');
const toolbar = document.createElement('div');
toolbar.id = 'acp-controls';
toolbar.innerHTML = '<select aria-label="聊天方式"><option value="acp">反重力 ACP</option><option value="native">酒馆原有连接</option></select><button type="button">发送</button><span role="status" aria-live="polite"></span>';
form.before(toolbar);
const [mode,button,status] = toolbar.children;
const models=document.createElement('select');
models.setAttribute('aria-label','ACP 模型');
mode.after(models);
const reload=document.createElement('button');
reload.type='button';reload.textContent='刷新酒馆';
toolbar.append(reload);
reload.onclick=()=>{
    if(busy || input.value.trim()){status.textContent='请先发送或清空草稿，待本轮回复后刷新。';return;}
    const ctx=context();
    const avatar=ctx.groupId ? '' : ctx.characters[ctx.characterId]?.avatar;
    if(avatar && ctx.chatId)sessionStorage.setItem('night-watch-resume',JSON.stringify({avatar,id:ctx.chatId,time:Date.now()}));
    parent.postMessage({type:'night-watch-frame',state:'reload',avatar},'*');
};
const depth=document.createElement('select');
depth.setAttribute('aria-label','思考深度');
models.after(depth);
const inventoryStatus=document.createElement('small');
depth.after(inventoryStatus);
const retry=document.createElement('button');
retry.type='button';retry.textContent='重试模型列表';retry.hidden=true;
inventoryStatus.after(retry);
let groups=[], listing=false;
const depthNames={low:'低',medium:'中',high:'高',xhigh:'超高',max:'最高'};
function selectedId(){
    return models.value ? depth.value : '';
}
function showDepth(preferred){
    const variants=groups.find(g=>g.name===models.value)?.variants || [];
    depth.replaceChildren();
    for(const v of variants)depth.add(new Option(v.level?'思考深度 · '+(depthNames[v.level.toLowerCase()]||v.level):'模型默认深度',v.modelId));
    if(!variants.length)depth.add(new Option('跟随 ACP 深度',''));
    if(variants.some(v=>v.modelId===preferred))depth.value=preferred;
    depth.disabled=variants.length<2;
}
async function listModels(){
    if(listing)return;
    listing=true;retry.disabled=models.disabled=depth.disabled=true;inventoryStatus.textContent='正在读取 ACP 模型…';
    try{
        const api=context();
        const r=await fetch('/api/night-watch/story-turn?models=1',{method:'POST',headers:api.getRequestHeaders(),body:'{}',signal:AbortSignal.timeout(45000)});
        if(r.status===403)throw Error('酒馆会话尚未就绪，请重试');
        const data=await r.json();
        if(!r.ok||!data.availableModels?.length)throw Error(data.error||'ACP 没有返回模型');
        groups=[];
        const families=data.configOptions?.find(o=>o.category==='model')?.options||[];
        for(const variant of data.availableModels){
            const match=variant.name.match(/^(.+) \((Low|Medium|High|XHigh|Max)\)$/i);
            const family=families.find(o=>o.value===variant.modelId || (match && variant.modelId===o.value+'-'+match[2].toLowerCase()));
            const name=family?.name||match?.[1]||variant.name;
            let group=groups.find(g=>g.name===name);
            if(!group){group={name,variants:[]};groups.push(group);}
            group.variants.push({...variant,level:match?.[2]||''});
        }
        models.replaceChildren(new Option('跟随 ACP 默认',''));
        for(const g of groups)models.add(new Option(g.name,g.name));
        const saved=localStorage.getItem('night-watch-model');
        const group=groups.find(g=>g.variants.some(v=>v.modelId===saved));
        models.value=group?.name||'';showDepth(saved);
        inventoryStatus.textContent=saved&&!group?'原模型已不可用，请重新选择。':'';
        if(saved&&!group){
            models.add(new Option('请重新选择模型','__missing__',false,true));
            models.selectedOptions[0].disabled=true;
        }
        retry.textContent='刷新模型';
        models.disabled=false;
    }catch(e){
        inventoryStatus.textContent=e.message;retry.textContent='重试模型列表';
        models.disabled=!groups.length;showDepth(localStorage.getItem('night-watch-model'));
    }
    finally{listing=false;refresh();}
}
models.add(new Option('跟随 ACP 默认',''));models.disabled=true;showDepth('');
models.onchange=()=>{
    models.querySelector('option[value="__missing__"]')?.remove();
    inventoryStatus.textContent=status.textContent='';
    showDepth();localStorage.setItem('night-watch-model',selectedId());
};
depth.onchange=()=>localStorage.setItem('night-watch-model',selectedId());
retry.onclick=listModels;
const loadTimer=setInterval(()=>{if(window.SillyTavern?.getContext?.()?.getRequestHeaders?.()?.['X-CSRF-Token']){clearInterval(loadTimer);void listModels();}},250);
mode.value = localStorage.getItem('night-watch-mode') === 'native' ? 'native' : 'acp';
let busy = false;
function refresh() {
    form.classList.toggle('acp-chat',mode.value === 'acp');
    models.hidden = mode.value !== 'acp';depth.hidden=inventoryStatus.hidden=models.hidden;reload.disabled=busy;
    button.hidden = mode.value !== 'acp';
    retry.hidden=models.hidden || !groups.length && !inventoryStatus.textContent;
    retry.disabled=busy || listing;
    button.disabled = mode.disabled = busy;
    input.placeholder = mode.value === 'acp' ? '给角色发消息…' : input.getAttribute('no_connection_text');
}
mode.onchange = () => {localStorage.setItem('night-watch-mode',mode.value);status.textContent='';refresh();};
refresh();

async function send() {
    if (busy) return;
    const ctx = context(), chatId = ctx.chatId, avatar = ctx.characters[ctx.characterId]?.avatar;
    if (!chatId || !avatar || ctx.groupId) {status.textContent='请选择一个角色开始单人聊天。';return;}
    const current = () => {const now=context();return now.chatId===chatId && now.characters[now.characterId]?.avatar===avatar && !now.groupId;};
    const draft = input.value.trim();
    if (!draft && !ctx.chat.at(-1)?.is_user) {input.focus();return;}
    if(models.value==='__missing__' || (models.disabled && localStorage.getItem('night-watch-model'))){
        status.textContent='请先刷新模型或重新选择。';return;
    }
    const turnModel=selectedId();
    busy = true;refresh();status.textContent='等待反重力回复…';
    try {
        const {sendMessageAsUser,Generate}=await import('/script.js');
        if(ctx.mainApi==='openai'){
            let result, last;
            const presetName=ctx.chatCompletionSettings.preset_settings_openai;
            await Generate('normal',{acpTransport:async(messages,signal)=>{
                if(!current())throw Error('会话已切换，本轮已中止。');
                last=ctx.chat.at(-1);
                if(!Array.isArray(messages)||!messages.length)throw Error('酒馆没有生成本轮预设消息。');
                const response=await fetch('/api/night-watch/story-turn',{method:'POST',signal,
                    headers:{...ctx.getRequestHeaders(),'X-Tavern-Model':turnModel},body:JSON.stringify({messages})});
                result=await response.json();
                if(!response.ok)throw Error(result.error||'ACP 请求失败。');
                if(!current()||context().chat.at(-1)!==last)throw Error('聊天记录已改变，本轮回复已取消。');
                return {choices:[{message:{role:'assistant',content:result.reply}}]};
            }});
            const message=current() && context().chat.at(-1);
            if(result?.reply && message && message!==last && !message.is_user){
                Object.assign(message.extra,{api:'antigravity-acp',model:result.modelName,acpModelId:result.modelId,acpPreset:presetName});
                await ctx.saveChat();
            }
            status.textContent='';
            return;
        }
        const wi=await import('/scripts/world-info.js');
        if (draft) {
            input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));
            await sendMessageAsUser(draft);
        }
        if (!current()) throw Error('会话已切换，本轮已中止。');
        const last = ctx.chat.at(-1);
        const fields = ctx.getCharacterCardFields();
        const history = ctx.chat.filter(m=>!m.is_system).slice(-40).map(m=>({name:m.name,text:String(m.mes??'')}));
        const scanHistory=ctx.chat.filter(m=>!m.is_system).map(m=>({name:m.name,text:String(m.mes??'')}));
        const scan = await wi.checkWorldInfo(scanHistory.reverse().map(m=>wi.world_info_include_names?m.name+': '+m.text:m.text),ctx.maxContext||8192,false,{
            trigger:'normal',personaDescription:fields.persona||'',characterDescription:fields.description||'',characterPersonality:fields.personality||'',characterDepthPrompt:fields.charDepthPrompt||'',scenario:fields.scenario||'',creatorNotes:fields.creatorNotes||''
        });
        if(scan.allActivatedEntries.size)await ctx.eventSource.emit(ctx.eventTypes.WORLD_INFO_ACTIVATED,[...scan.allActivatedEntries]);
        const story = {角色系统设定:fields.system,角色后置指引:fields.jailbreak,深度提示:fields.charDepthPrompt,角色:ctx.name2,玩家:ctx.name1,设定:fields.description,性格:fields.personality,场景:fields.scenario,玩家设定:fields.persona,示例对话:fields.mesExamples,世界书:[...scan.allActivatedEntries].map(e=>({名称:e.comment||e.uid,内容:ctx.substituteParams(e.content||'')})),最近对话:history};
        const preset = ctx.powerUserSettings.sysprompt;
        if (preset?.enabled && (preset.content || preset.post_history)) {
            story.本轮叙事预设 = {
                名称: preset.name,
                行文要求: ctx.substituteParams(preset.content || ''),
                收尾要求: ctx.substituteParams(preset.post_history || ''),
            };
        }
        const response = await fetch('/api/night-watch/story-turn',{method:'POST',headers:{...ctx.getRequestHeaders(),'X-Tavern-Model':turnModel},body:JSON.stringify(story)});
        const result = await response.json();
        if (!response.ok) throw Error(result.error||'本轮发送失败。');
        if (!current() || context().chat.at(-1)!==last) throw Error('聊天记录已改变，本轮回复已取消。');
        await ctx.saveReply({type:'normal',getMessage:result.reply,title:'Antigravity ACP'});
        if (current()) {
            const message=context().chat.at(-1);
            message.extra.api='antigravity-acp';message.extra.model=result.modelName || 'Antigravity CLI';message.extra.acpModelId=result.modelId;
            await ctx.saveChat();
        }
        status.textContent='';
    } catch (e) {status.textContent=e.message+' 回到原聊天，可留空重试。';}
    finally {busy=false;refresh();}
}
button.onclick=send;
window.addEventListener('click',e=>{
    if (mode.value==='acp' && e.target.closest?.('#send_but')) {e.preventDefault();e.stopImmediatePropagation();void send();}
},true);
window.addEventListener('keydown',e=>{
    if (mode.value==='acp' && e.target===input && e.key==='Enter' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.isComposing && e.keyCode!==229) {
        e.preventDefault();e.stopImmediatePropagation();void send();
    }
},true);
