import path from 'node:path';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {root,origin,openLocalSession} from '../plugin/service.mjs';
import {read as readCard} from '../SillyTavern/src/character-card-parser.js';
import {selectMatches} from '../plugin/match.mjs';
const require=createRequire(new URL('../plugin/package.json',import.meta.url));
const {Client}=require('@modelcontextprotocol/sdk/client/index.js'), {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js');
const client=new Client({name:'night-watch-integration-test',version:'1'});
const manifest=JSON.parse(await fs.readFile(path.join(process.env.USERPROFILE,'.gemini/config/plugins/sillytavern-local/mcp_config.json'),'utf8'));
await client.connect(new StdioClientTransport(manifest.mcpServers.tavern));
const report=[];
async function tool(name,args={}){const r=await client.callTool({name,arguments:args});assert(!r.isError,r.content?.[0]?.text);return r.structuredContent;}
try{
 const all=(await client.listTools()).tools;
 assert.deepEqual(all.find(t=>t.name==='open_tavern')._meta['com.google.antigravity/ui'].entrypoints.map(x=>x.type),['aux_pane','global']);
 const view=await client.readResource({uri:'ui://sillytavern-local/library.html'});assert.match(view.contents[0].text,/夜航酒馆/);
 report.push('MCP stdio discovery, both host views and HTML resource');
 assert.equal((await tool('open_tavern')).url,origin);
 const ids=await tool('library'),demo=ids.characters.find(c=>c.name==='雾港值夜台');assert(demo);assert(ids.worlds.some(w=>w.id==='雾港航务志'));
 const details=await tool('character',{id:demo.id});assert(details.portrait.startsWith('data:image/'));assert(details.lore.some(e=>e.name==='三号浮标'));
 report.push('Real PNG V3 import, portrait and embedded lorebook');
 const source=JSON.parse(await fs.readFile(path.join(root,'示例','雾港值夜台.json'),'utf8'));
 const actual=JSON.parse(readCard(await fs.readFile(path.join(root,'state','data','default-user','characters',demo.id))));
 assert.equal(actual.data.first_mes,source.data.first_mes);assert.deepEqual(actual.data.alternate_greetings,source.data.alternate_greetings);assert.deepEqual(actual.data.character_book.entries.map(e=>e.content),source.data.character_book.entries.map(e=>e.content));
 const book=await tool('world',{id:'雾港航务志'});assert.equal(book.entries.length,4);
 for(const [type,id] of [['world','雾港航务志'],['card',demo.id]]){
   const result=await tool('find_lore',{source:type,id,scene:'我看见三号浮标'});assert.deepEqual(result.entries.map(x=>x.name),['值夜台','三号浮标']);
 }report.push('Chinese lorebook, PNG round trip, alternate greeting, external and embedded lookup');
 const base={id:'x',name:'x',keys:['码头'],secondary:['雾','风'],selective:true,enabled:true,order:10};
 for(const [logic,expected] of [[0,true],[1,true],[2,false],[3,false]])assert.equal(selectMatches([{...base,logic}],'码头有雾').length>0,expected);
 assert.equal(selectMatches([{...base,keys:['/DOCK/i'],selective:false}],'dock').length,1);
 assert.equal(selectMatches([{...base,enabled:false,constant:true}],'码头').length,0);
 report.push('Four secondary-key conditions, regex, disabled entries');
 const q='STQA-'+Date.now(), post=await openLocalSession();let fixture,group;
 try{
   const d=structuredClone(source);d.spec='chara_card_v2';d.spec_version='2.0';d.data.name=q;
   fixture=(await tool('import_file',{kind:'character',name:q+'.json',base64:Buffer.from(JSON.stringify(d)).toString('base64')})).id;
   assert.equal((await tool('character',{id:fixture})).name,q);const exp=await post('/api/characters/export',{avatar_url:fixture,format:'json'});
   assert.equal(exp.data.first_mes,d.data.first_mes);assert.equal(exp.data.character_book.name,d.data.character_book.name);report.push('V2 JSON through native import and original export');
   const header={chat_metadata:{integrity:q},user_name:'Player',character_name:q}, lines=[header,{name:'Player',is_user:true,mes:'灯亮了吗？'},{name:q,is_user:false,mes:'琥珀色，闪了两次。'}];
   await post('/api/chats/get',{avatar_url:fixture,file_name:'saved'});assert((await post('/api/chats/save',{avatar_url:fixture,file_name:'saved',chat:lines})).ok);
   const again=await openLocalSession();const reloaded=await again('/api/chats/get',{avatar_url:fixture,file_name:'saved'});assert.equal(reloaded.at(-1).mes,lines.at(-1).mes);
   group=await post('/api/groups/create',{name:q,members:[demo.id,fixture]});assert((await again('/api/groups/all',{})).some(x=>x.id===group.id&&x.members.length===2));
   report.push('JSONL save and reopen in fresh session, two-character group');
 }finally{if(group?.id)await post('/api/groups/delete',{id:group.id}).catch(()=>{});if(fixture?.startsWith(q))await post('/api/characters/delete',{avatar_url:fixture,delete_chats:true}).catch(()=>{});}
 assert.equal((await fetch(origin+'/api/worldinfo/list',{method:'POST'})).status,403);report.push('Local service CSRF enforcement');
 console.log(JSON.stringify(report,null,2));
}finally{await client.close();}