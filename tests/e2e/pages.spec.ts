import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
let server: Server; let url: string;
test.beforeAll(async()=>{
  const root=resolve('dist');
  server=createServer(async(req,res)=>{try { const path=decodeURIComponent(new URL(req.url!, 'http://localhost').pathname); if(!path.startsWith('/nested/')) {res.writeHead(404).end();return;} const relative=path.slice('/nested/'.length)||'index.html'; const file=resolve(root,relative); if(!file.startsWith(root+'/')) {res.writeHead(403).end();return;} const data=await readFile(file); const type:Record<string,string>={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}; res.writeHead(200,{'Content-Type':type[extname(file)]||'application/octet-stream'}).end(data); } catch {res.writeHead(404).end();}});
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve)); url=`http://127.0.0.1:${(server.address() as {port:number}).port}/nested/`;
});
test.afterAll(async()=>{await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));});
test('built app loads under a nested Pages path',async({page})=>{const failures:string[]=[];page.on('response',r=>{if(r.status()>=400)failures.push(r.url());}); await page.goto(url); await expect(page.getByRole('button',{name:'New project',exact:false}).first()).toBeVisible(); expect(failures).toEqual([]);});
