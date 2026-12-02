import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const root = path.dirname(fileURLToPath(import.meta.url));
const upstream = path.join(root, 'SillyTavern');
const plugin = path.join(root, 'plugin');
const overlay = path.join(root, 'overlay');
const samples = path.join(root, '示例');
const commit = '82b64a45c34facbc98ff4b9f33c067d3ccab6a17';
const npm = process.env.npm_execpath;
if (!npm || Number(process.versions.node.split('.')[0]) < 22) throw Error('请使用 Node.js 22 或更高版本，运行 npm run setup。');
function run(command, args, cwd) {
    execFileSync(command, args, {cwd, stdio:'inherit'});
}
function git(args) {
    return execFileSync('git', args, {cwd:upstream, encoding:'utf8'}).trim();
}
function seed(source, destination) {
    fs.mkdirSync(path.dirname(destination), {recursive:true});
    if (!fs.existsSync(destination)) fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
}
fs.mkdirSync(upstream, {recursive:true});
if (!fs.existsSync(path.join(upstream,'.git'))) {
    if (fs.readdirSync(upstream).length) throw Error('SillyTavern 目录已被占用，请从新的检出目录运行。');
    git(['init']);
    git(['remote','add','origin','https://github.com/SillyTavern/SillyTavern.git']);
}
if (spawnSync('git',['rev-parse','--verify','HEAD'],{cwd:upstream,stdio:'ignore'}).status !== 0) {
    run('git',['fetch','--depth=1','origin',commit],upstream);
    git(['checkout','--detach',commit]);
}
if (git(['rev-parse','HEAD']) !== commit) throw Error('上游版本与本插件不匹配。');
for (const patchName of ['embed.patch','acp.patch','acp-preset.patch']) {
    const patch = path.join(overlay,patchName);
    if (spawnSync('git',['apply','--reverse','--check',patch],{cwd:upstream,stdio:'ignore'}).status !== 0) {
        git(['apply','--check',patch]);
        git(['apply',patch]);
    }
}
for (const file of ['night-watch-frame.css','night-watch-frame.js','night-watch-acp.js','canal-night.jpg']) {
    fs.copyFileSync(path.join(overlay,file),path.join(upstream,'public',file));
}
const marker = path.join(upstream,'public','antigravity-installation.txt');
if (!fs.existsSync(marker)) fs.writeFileSync(marker,randomUUID(),{flag:'wx'});
if (!process.argv.includes('--refresh')) for (const dir of [upstream,plugin]) run(process.execPath,[npm,'ci','--omit=dev','--no-fund','--no-audit'],dir);
run(process.execPath,['build.mjs'],plugin);

const state = path.join(root,'state');
const user = path.join(state,'data','default-user');
if (process.argv.includes('--examples')) for (const dir of ['characters','worlds','sysprompt']) {
    const folder = path.join(samples,'书架',dir);
    for (const name of fs.readdirSync(folder)) seed(path.join(folder,name),path.join(user,dir,name));
}
seed(path.join(overlay,'canal-night.jpg'),path.join(user,'backgrounds','夜渡茶楼.jpg'));
const card = '雾港值夜台.png';
const book = '雾港航务志';
const themeFile = '夜航 · 灯下手记.json';
seed(path.join(samples,card),path.join(user,'characters',card));
seed(path.join(samples,book+'.json'),path.join(user,'worlds',book+'.json'));
seed(path.join(samples,themeFile),path.join(user,'themes',themeFile));
if (!process.argv.includes('--refresh')) {
    const result=spawnSync(process.execPath,[path.join(root,'community.mjs')],{cwd:root,stdio:'inherit'});
    if(result.status!==0) console.warn('部分社区资料尚未就绪，运行 npm.cmd run community 可重试。');
}
const catalog=JSON.parse(fs.readFileSync(path.join(root,'community-catalog.json'),'utf8'));
const popularCard=catalog.characters.map(item=>item.name+'.png').find(file=>fs.existsSync(path.join(user,'characters',file)));
const settingsFile = path.join(user,'settings.json');
if (!fs.existsSync(settingsFile)) {
    const settings = JSON.parse(fs.readFileSync(path.join(upstream,'default','content','settings.json'),'utf8'));
    const theme = JSON.parse(fs.readFileSync(path.join(samples,themeFile),'utf8'));
    for (const [key,value] of Object.entries(theme)) {
        if (Object.hasOwn(settings.power_user,key)) settings.power_user[key]=value;
    }
    settings.power_user.theme=theme.name;
    settings.active_character=popularCard || card;
    settings.firstRun=false;
    settings.background={...settings.background,name:'夜渡茶楼.jpg',url:'url("backgrounds/'+encodeURIComponent('夜渡茶楼.jpg')+'")'};
    fs.writeFileSync(settingsFile,JSON.stringify(settings,null,2),{flag:'wx'});
}
const choice = path.join(state,'last-choice.json');
if (!fs.existsSync(choice)) fs.writeFileSync(choice,JSON.stringify(popularCard?{card:popularCard,book:'',ids:[]}:{card,book,ids:['0']}),{flag:'wx'});
if (!process.argv.includes('--prepare-only')) {
    const dest = path.join(os.homedir(),'.gemini','config','plugins','sillytavern-local');
    fs.mkdirSync(path.join(dest,'assets'),{recursive:true});
    fs.copyFileSync(path.join(plugin,'assets','logo.png'),path.join(dest,'assets','logo.png'));
    fs.copyFileSync(path.join(plugin,'plugin.json'),path.join(dest,'plugin.json'));
    const config={mcpServers:{tavern:{command:process.execPath,args:[path.join(plugin,'server.mjs')],env:{NODE_ENV:'production'}}}};
    fs.writeFileSync(path.join(dest,'mcp_config.json'),JSON.stringify(config,null,2));
    console.log('插件已注册。重新打开 Antigravity，在 Plugins 中选择「反重力酒馆」。');
}
