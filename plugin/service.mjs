import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

export const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = path.join(root, 'SillyTavern');
export const origin = 'http://127.0.0.1:18771';
const marker = fs.readFileSync(path.join(src,'public','antigravity-installation.txt'),'utf8').trim();
let startup;

async function healthy() {
    try {
        const res = await fetch(origin + '/antigravity-installation.txt', { signal: AbortSignal.timeout(1400), redirect: 'error' });
        if (!res.ok || (await res.text()).trim() !== marker) throw new Error('本机 18771 端口已被其他服务占用。');
        return true;
    } catch (error) {
        if (error.cause?.code === 'ECONNREFUSED' || error.name === 'TimeoutError') return false;
        throw error;
    }
}
async function boot() {
    if (await healthy()) return;
    // This loopback lock also coordinates separate MCP processes starting simultaneously.
    const lock = createServer(socket => socket.end());
    const ownsLock = await new Promise((resolve, reject) => {
        lock.once('error', e => e.code === 'EADDRINUSE' ? resolve(false) : reject(e));
        lock.listen(18772, '127.0.0.1', () => resolve(true));
    });
    try {
        if (ownsLock && !(await healthy())) {
            const tmp = path.join(root, 'work', 'tmp');
            const logDir = path.join(root, 'state', 'logs');
            for (const dir of [tmp, logDir]) fs.mkdirSync(dir,{recursive:true});
            const log = fs.openSync(path.join(logDir, 'sillytavern.log'), 'a');
            const env = { TEMP:tmp, TMP:tmp, TMPDIR:tmp, NODE_ENV:'production' };
            for (const key of ['SystemRoot','WINDIR','COMSPEC','PATH','PATHEXT','USERPROFILE','APPDATA','LOCALAPPDATA','ProgramFiles','ProgramFiles(x86)','PROCESSOR_ARCHITECTURE','NUMBER_OF_PROCESSORS','HTTP_PROXY','HTTPS_PROXY','NO_PROXY','ALL_PROXY']) {
                if (process.env[key]) env[key] = process.env[key];
            }
            let child;
            try {
                child = spawn(process.execPath, ['server.js','--port','18771','--listen=false','--enableIPv6=false','--browserLaunchEnabled=false','--whitelist=true','--disableCsrf=false','--dataRoot',path.join(root,'state','data')], {cwd:src,env,windowsHide:true,detached:true,stdio:['ignore',log,log]});
                await new Promise((ok,fail)=>{ child.once('spawn',ok); child.once('error',fail); });
                child.unref();
            } finally { fs.closeSync(log); }
        }
        for (let i=0; i<75; i++) { if (await healthy()) return; await sleep(500); }
        throw new Error('酒馆启动超时。请检查 D 盘工程 state/logs/sillytavern.log。');
    } finally { if (ownsLock) lock.close(); }
}
export async function ensureService() {
    if (!startup) startup = boot().finally(()=>{startup=undefined;});
    return startup;
}
export async function openLocalSession() {
    await ensureService();
    const res = await fetch(origin+'/csrf-token',{redirect:'error',signal:AbortSignal.timeout(5000)});
    if (!res.ok) throw new Error('酒馆会话初始化失败。');
    const cookie = res.headers.getSetCookie().map(value=>value.split(';',1)[0]).join('; ');
    const {token} = await res.json();
    return async (url, body) => {
        const response = await fetch(origin + url,{method:'POST',headers:{cookie,'x-csrf-token':token,...(body instanceof FormData?{}:{'content-type':'application/json'})},body:body instanceof FormData?body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(30000)});
        if (!response.ok) throw new Error('酒馆返回 ' + response.status + '。请刷新资料库后重试。');
        return response.json();
    };
}
