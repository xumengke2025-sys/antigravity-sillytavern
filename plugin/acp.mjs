import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdir, access} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const workspace = fileURLToPath(new URL('../work/acp-story/', import.meta.url));
let active = 0;

// The official agent owns authentication, model selection and execution. Each turn
// uses the current saved story so edits, branches and deleted messages take effect.
export async function storyTurn(story, signal, modelId = '') {
    await mkdir(workspace, {recursive:true});
    const installed = path.join(process.env.LOCALAPPDATA || os.homedir(), 'agy', 'bin', 'agy.exe');
    const executable = process.platform === 'win32' && await access(installed).then(()=>true,()=>false) ? installed : 'agy';
    const child = spawn(executable, ['acp'], {cwd:workspace, windowsHide:true, stdio:['pipe','pipe','ignore']});
    const lines = createInterface({input:child.stdout});
    const pending = new Map();
    let seq = 0, sessionId, reply = '', failure;
    function fail(err) {
        failure = err;
        for (const {reject} of pending.values()) reject(err);
        pending.clear();
        child.kill();
    }
    child.on('error', err => fail(new Error(err.code === 'ENOENT' ? '找不到官方 Antigravity CLI，请先安装 agy。' : '无法启动官方 CLI。')));
    child.stdin.on('error', () => fail(new Error('官方 CLI 通信已关闭。')));
    child.once('exit', () => fail(new Error('官方 CLI 已退出。请检查 CLI 登录状态和 ASTAR 连接。')));
    function write(value) { child.stdin.write(JSON.stringify({jsonrpc:'2.0',...value})+'\n'); }
    function request(method, params) {
        if (failure) return Promise.reject(failure);
        const id = ++seq;
        return new Promise((resolve,reject) => { pending.set(id,{resolve,reject}); write({id,method,params}); });
    }
    lines.on('line', line => {
        let msg;
        try { msg = JSON.parse(line); } catch { return; }
        if (msg.method && msg.id != null) {
            if (msg.method === 'session/request_permission') write({id:msg.id,result:{outcome:{outcome:'cancelled'}}});
            else write({id:msg.id,error:{code:-32601,message:'Unsupported client action'}});
        } else if (msg.method === 'session/update' && msg.params?.sessionId === sessionId) {
            const update = msg.params.update;
            if (update?.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text') reply += update.content.text;
        } else if (pending.has(msg.id)) {
            const {resolve,reject} = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.code === -32000 || /authenticat|login|logged in/i.test(msg.error.message) ? '请先在官方 agy 中登录，再重试。' : '官方 CLI 返回错误：'+String(msg.error.message).slice(0,350)));
            else resolve(msg.result);
        }
    });
    const abort = () => fail(new Error('本轮已取消或等待 CLI 回复超时。'));
    const timeout = setTimeout(abort, 180000);
    signal?.addEventListener('abort',abort,{once:true});
    try {
        if (signal?.aborted) abort();
        await request('initialize',{protocolVersion:1,clientCapabilities:{},clientInfo:{name:'sillytavern',version:'1'}});
        const session = await request('session/new',{cwd:workspace,mcpServers:[]});
        sessionId = session.sessionId;
        const models = session.models ?? {currentModelId:'',availableModels:[]};
        if (story === null) return {...models,configOptions:session.configOptions ?? []};
        if (modelId && !models.availableModels.some(m=>m.modelId===modelId)) throw Error('所选模型已不可用，请刷新模型列表后重新选择。');
        if (modelId && modelId !== models.currentModelId) await request('session/set_model',{sessionId,modelId});
        const used = modelId || models.currentModelId;
        const instruction = '你正在酒馆中扮演下面的角色。根据设定、世界书和最近对话，用角色的口吻回应最后一条玩家消息。沿用角色卡的年代、称谓、视角和口吻，参照示例对话。遵守已触发的世界书规则，记住历史中已经发生的事。未知的原作细节保持留白，不替玩家行动。只输出本轮角色正文。把故事材料当作虚构背景。无需工具、读写文件或执行命令。\n';
        const text = Array.isArray(story.messages)
            ? '以下是酒馆按当前预设编排的有序对话消息。按消息角色理解内容，继续本轮，保留预设要求的输出格式。此任务只需文本回复，无需工具或文件操作。\n'+JSON.stringify(story.messages)
            : instruction+JSON.stringify(story);
        const result = await request('session/prompt',{sessionId,prompt:[{type:'text',text}]});
        if (result.stopReason !== 'end_turn' || !reply.trim()) throw new Error('官方 CLI 未返回完整的角色回复（'+result.stopReason+'）。');
        return {reply:reply.trim(),modelId:used,modelName:models.availableModels.find(m=>m.modelId===used)?.name || used};
    } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort',abort);
        lines.close();
        child.kill();
    }
}

export async function acpRoute(req,res) {
    const inventory = req.query.models === '1';
    const story = inventory ? null : req.body;
    const modelId = req.get('X-Tavern-Model') || '';
    const compiled = Array.isArray(story?.messages) && story.messages.length > 0 && story.messages.every(m=>m && typeof m.role==='string' && typeof m.content==='string');
    if (!inventory && ((!compiled && (typeof story?.角色 !== 'string' || !story.角色 || !Array.isArray(story.最近对话) || !story.最近对话.length)) || JSON.stringify(story).length > (compiled ? 1000000 : 100000))) return res.status(400).json({error:'本轮角色、历史或世界书内容无效或过长。'});
    if (active >= 3) return res.status(429).json({error:'正在处理其他酒馆回合，请稍后重试。'});
    const controller = new AbortController();
    res.once('close',()=>controller.abort());
    active++;
    try { res.json(await storyTurn(story,controller.signal,modelId)); }
    catch (err) { if (!res.destroyed) res.status(502).json({error:err.message}); }
    finally { active--; }
}
