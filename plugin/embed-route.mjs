import {marker,consumeTicket} from './embed-ticket.mjs';
import fs from 'node:fs';
import path from 'node:path';
import onHeaders from '../SillyTavern/node_modules/on-headers/index.js';
const cookieName='night_watch_frame';
export function frameCookies(req,res,next){
    if(req.headers.cookie?.split(/;\s*/).includes(cookieName+'='+marker)){
        onHeaders(res,function(){
            const cookies=this.getHeader('Set-Cookie');
            if(!cookies)return;
            const list=Array.isArray(cookies)?cookies:[cookies];
            this.setHeader('Set-Cookie',list.map(s=>
                // Only SillyTavern's own signed session cookies in this embed partition.
                /^session[-_].*?=/i.test(s) ? s.replace(/;\s*samesite=lax/ig,'')+'; SameSite=None; Secure; Partitioned' : s
            ));
        });
    }
    next();
}
export function mountFrame(req,res){
    const partition=req.headers.cookie?.split(/;\s*/).includes(cookieName+'='+marker);
    if(!consumeTicket(req.query.ticket) && !(partition && req.headers['sec-fetch-dest']==='iframe'))return res.status(403).type('text').send('请从反重力插件重新打开酒馆。');
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"frame-ancestors 'self' https://127.0.0.1:* https://localhost:* https://*.scf.usercontent.goog https://antigravity.google.com");
    res.removeHeader('X-Frame-Options');
    res.append('Set-Cookie',cookieName+'='+marker+'; Path=/; HttpOnly; Secure; SameSite=None; Partitioned');
    const version = file => fs.statSync(path.join(process.cwd(),'public',file)).mtimeMs.toString(36);
    const html=fs.readFileSync(path.join(process.cwd(),'public','index.html'),'utf8')
      .replace('</head>',`<link rel="stylesheet" href="/night-watch-frame.css?v=${version("night-watch-frame.css")}"><script src="/night-watch-frame.js?v=${version("night-watch-frame.js")}" defer></script><script type="module" src="/night-watch-acp.js?v=${version("night-watch-acp.js")}"></script></head>`);
    res.type('html').send(html);
}