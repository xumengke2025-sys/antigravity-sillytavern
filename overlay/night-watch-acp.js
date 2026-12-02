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
    parent.postMessage({type:'night-watch-frame',state:'reload'},'*');
};
let listing=false, listed=false;
async function listModels(){
    if(listing)return;
    listing=true;
    try {
        const api=window.SillyTavern?.getContext?.();
        if(!api) return;
        const r=await fetch('/api/night-watch/story-turn?models=1',{method:'POST',headers:api.getRequestHeaders(),body:'{}'});
        const data=await r.json();
        if(!r.ok)throw Error(data.error || '无法读取模型');
        const saved=localStorage.getItem('night-watch-model') || '';
        models.replaceChildren(new Option('跟随 ACP 默认',''));
        for(const m of data.availableModels) models.add(new Option(m.name,m.modelId));
        if(saved && !data.availableModels.some(m=>m.modelId===saved)) {
            models.add(new Option('已失效 · 请重新选择',saved)); status.textContent='原模型已不可用。';
        }
        models.value=saved; listed=true;
    }catch(e){status.textContent=e.message+'，点模型框重试。';}
    finally{listing=false;}
}
models.add(new Option('跟随 ACP 默认',''));
models.onfocus=()=>{if(!listed)void listModels();};
models.onchange=()=>localStorage.setItem('night-watch-model',models.value);
const loadTimer=setInterval(()=>{if(window.SillyTavern?.getContext?.() && !document.querySelector('#preloader')){clearInterval(loadTimer);void listModels();}},500);

mode.value = localStorage.getItem('night-watch-mode') === 'native' ? 'native' : 'acp';
let busy = false;
function refresh() {
    form.classList.toggle('acp-chat',mode.value === 'acp');
    models.hidden = mode.value !== 'acp';models.disabled=reload.disabled=busy;
    button.hidden = mode.value !== 'acp';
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
    busy = true;refresh();status.textContent='等待反重力回复…';
    try {
        const {sendMessageAsUser}=await import('/script.js');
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
        const response = await fetch('/api/night-watch/story-turn',{method:'POST',headers:{...ctx.getRequestHeaders(),'X-Tavern-Model':localStorage.getItem('night-watch-model')||''},body:JSON.stringify(story)});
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
