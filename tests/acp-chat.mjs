// Real CLI and model check with a separate SillyTavern data directory.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {createServer} from 'node:net';
import {root} from '../plugin/service.mjs';
import {issueTicket} from '../plugin/embed-ticket.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.TAVERN_PLAYWRIGHT);
const data=await fs.mkdtemp(path.join(os.tmpdir(),'tavern-acp-test-'));
const src=path.join(root,'SillyTavern');
const user=path.join(data,'default-user');
const card='雾港值夜台.png', book='雾港航务志.json';
for(const [dir,name] of [['characters',card],['worlds',book]]) {
    await fs.mkdir(path.join(user,dir),{recursive:true});
    await fs.copyFile(path.join(root,'示例',name),path.join(user,dir,name));
}
const settings=JSON.parse(await fs.readFile(path.join(src,'default/content/settings.json'),'utf8'));
Object.assign(settings,{active_character:card,firstRun:false,background:{name:'tavern day.jpg',url:'url("backgrounds/tavern%20day.jpg")'}});
await fs.writeFile(path.join(user,'settings.json'),JSON.stringify(settings));
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
const port=probe.address().port;await new Promise(ok=>probe.close(ok));
const origin='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server.js','--port',String(port),'--listen=false','--browserLaunchEnabled=false','--dataRoot',data],{cwd:src,windowsHide:true,stdio:'ignore'});
let browser;
try {
    for(let i=0;i<120;i++) {
        if(server.exitCode!==null) throw Error('Test service exited');
        if(await fetch(origin).then(r=>r.ok,()=>false)) break;
        await delay(500);
    }
    browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
    const page=await browser.newPage();
    page.on('pageerror',e=>console.error('Browser error:',e.message));
    await page.route(origin+'/test-parent',route=>route.fulfill({contentType:'text/html',body:'<iframe style="width:96vw;height:94vh"></iframe>'}));
    await page.goto(origin+'/test-parent');
    await page.locator('iframe').evaluate((el,url)=>el.src=url,origin+'/night-watch-frame?ticket='+issueTicket());
    const chat=page.frameLocator('iframe');
    await chat.getByRole('combobox',{name:'聊天方式'}).waitFor();
    await chat.locator('#preloader').waitFor({state:'detached',timeout:60000});
    const frame=page.frames().find(frame=>frame.url().includes('/night-watch-frame'));
    await frame.evaluate(async card=>{
        const api=await import('/script.js');
        await api.getCharacters();
        const id=api.characters.findIndex(c=>c.avatar===card);
        if(id<0) throw Error('Test character missing');
        await api.selectCharacterById(id,{switchMenu:false});
    },card);
    await chat.locator('#chat .mes_text').filter({hasText:'三号浮标'}).first().waitFor();
    const input=chat.locator('#send_textarea');
    assert.equal(await chat.getByRole('combobox',{name:'聊天方式'}).inputValue(),'acp');
    const picker=chat.getByRole('combobox',{name:'ACP 模型'});
    await picker.locator('option').nth(2).waitFor({state:'attached',timeout:90000});
    const chosen=await picker.locator('option').nth(2).getAttribute('value');
    await picker.selectOption(chosen);
    const sample='你好，我看见了三号浮标。请告诉我你是谁。';
    const sent=page.waitForRequest(r=>r.url().endsWith('/api/night-watch/story-turn'),{timeout:20000});
    await chat.locator('#preloader').waitFor({state:'detached'});await input.fill(sample);await input.press('Enter');
    const body=(await sent).postDataJSON();
    assert.equal((await sent).headers()['x-tavern-model'],chosen);
    assert.equal(body.角色,'雾港值夜台');assert.equal(body.最近对话.at(-1).text,sample);
    assert(body.世界书.some(e=>e.名称==='三号浮标'));
    await frame.waitForFunction(()=>!document.querySelector('#acp-controls button').disabled,null,{timeout:200000});
    assert.equal(await chat.locator('#acp-controls [role=status]').innerText(),'');
    assert.equal(await frame.evaluate(()=>window.SillyTavern.getContext().chat.at(-1).extra.acpModelId),chosen);
    const reply=await chat.locator('#chat .mes_text').last().innerText();
    assert(reply.trim() && reply!==sample);
    await Promise.all([
        frame.waitForNavigation({waitUntil:'load'}),
        page.locator('iframe').evaluate((el,url)=>el.src=url,origin+'/night-watch-frame?ticket='+issueTicket()),
    ]);
    await chat.locator('#chat .mes_text').filter({hasText:reply.trim().slice(0,12)}).first().waitFor({timeout:30000});
    if(process.env.TAVERN_SCREENSHOT)await page.screenshot({path:process.env.TAVERN_SCREENSHOT});
    console.log(JSON.stringify({modelId:chosen,character:body.角色,world:body.世界书.map(e=>e.名称),replyChars:reply.length,reload:true}));
} finally {
    await browser?.close();
    if(server.exitCode===null){const ended=once(server,'exit');server.kill();await ended;}
    await fs.rm(data,{recursive:true,force:true,maxRetries:3});
}
