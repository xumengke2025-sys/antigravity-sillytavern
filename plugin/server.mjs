import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { readFile } from 'node:fs/promises';
import {issueTicket} from './embed-ticket.mjs';
import {findLore} from './native-lore.mjs';
import {loadChoice,saveChoice} from './choice.mjs';
import { importFile } from './imports.mjs';
import { library,character,world } from './library.mjs';
import { ensureService,origin } from './service.mjs';

const uri='ui://sillytavern-local/library.html';
const server=new McpServer({name:'sillytavern-local',version:'1.0.0'});
const appOnly={ui:{visibility:['app']}};
const meta={ui:{resourceUri:uri},'ui/resourceUri':uri,'com.google.antigravity/ui':{entrypoints:[{type:'aux_pane',title:'反重力酒馆'},{type:'global',title:'反重力酒馆'}]}};
const framePolicy={ui:{prefersBorder:false,csp:{frameDomains:[origin]}}};
const mimeType='text/html;profile=mcp-app';
server.registerResource('酒馆角色大厅',uri,{mimeType,_meta:framePolicy},async()=>({contents:[{uri,mimeType,_meta:framePolicy,text:await readFile(new URL('./panel.html',import.meta.url),'utf8')}]}));
server.registerTool('open_tavern',{title:'打开反重力酒馆',description:'在用户要求打开酒馆或挑选角色时打开本机酒馆面板。',inputSchema:{},_meta:meta},async()=>{
    await ensureService();
    return {content:[{type:'text',text:'酒馆已就绪。[完整 SillyTavern]('+origin+')。在反重力酒馆侧栏中选择要用于当前对话的角色和世界书。'}],structuredContent:{url:origin}};
});
function privateTool(name,title,inputSchema,read){
    server.registerTool(name,{title,inputSchema,_meta:appOnly},async(args)=>{
        const data=await read(args);
        return {content:[{type:'text',text:title}],structuredContent:data};
    });
}
privateTool('frame_url','载入本机聊天页',{},async()=>{await ensureService();return {url:origin+'/night-watch-frame?ticket='+issueTicket()};});
privateTool('library','读取酒馆目录',{},library);
privateTool('character','查看所选角色',{id:z.string().min(1).max(255)},({id})=>character(id));
privateTool('world','查看所选世界书',{id:z.string().min(1).max(255)},({id})=>world(id));
privateTool('import_file','导入酒馆资料',{kind:z.enum(['character','world']),name:z.string().min(1).max(255),base64:z.string().min(1).max(5592408)},importFile);
privateTool('get_choice','恢复上一次选角',{},loadChoice);
privateTool('save_choice','记住所选设定',{card:z.string().max(255),book:z.string().max(255),ids:z.array(z.string().max(255)).max(10000)},saveChoice);
const query={source:z.enum(['card','world']),id:z.string().min(1).max(255),scene:z.string().max(16000)};
server.registerTool('find_lore',{title:'匹配指定世界书',description:'用户已选定世界书或内嵌角色书后，根据最近剧情查询相关设定；source=world 传书名，source=card 传角色卡文件名。',inputSchema:query,annotations:{readOnlyHint:true}},async(args)=>{
    const data=await findLore(args);return {content:[{type:'text',text:JSON.stringify(data.entries)}],structuredContent:data};
});
await server.connect(new StdioServerTransport());