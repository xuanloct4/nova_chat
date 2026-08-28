import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const envFile=path.join(__dirname,".env.local");
if(fs.existsSync(envFile)){
  for(const line of fs.readFileSync(envFile,"utf8").split(/\r?\n/)){
    const s=line.trim();if(!s||s.startsWith("#"))continue;
    const i=s.indexOf("=");if(i<1)continue;
    const k=s.slice(0,i).trim(),v=s.slice(i+1).trim();
    if(!process.env[k])process.env[k]=v;
  }
}
const KEY=process.env.OPENAI_API_KEY||"";
const PORT=8788;
function json(res,status,obj){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(obj))}
async function body(req){let s="";for await(const c of req){s+=c;if(s.length>1000000)throw new Error("Yêu cầu quá lớn")}return JSON.parse(s||"{}")}
function imgSize(v){return ["1024x1024","1536x1024","1024x1536"].includes(v)?v:"1024x1024"}
function imgQuality(v){return ["low","medium","high"].includes(v)?v:"medium"}
function videoSeconds(v){return ["4","8","12"].includes(String(v))?String(v):"8"}
function videoSize(v){return ["1280x720","720x1280"].includes(v)?v:"1280x720"}
function videoModel(v){return ["sora-2","sora-2-pro"].includes(v)?v:"sora-2"}
async function openai(url,opts={}){
  if(!KEY)throw new Error("Chưa có OPENAI_API_KEY");
  return fetch("https://api.openai.com/v1"+url,{...opts,headers:{"Authorization":"Bearer "+KEY,...(opts.headers||{})}});
}

function responseText(data){
  if(typeof data.output_text==="string"&&data.output_text.trim())return data.output_text.trim();
  const out=[];
  for(const item of data.output||[])for(const c of item.content||[])if(typeof c.text==="string")out.push(c.text);
  return out.join("\n").trim();
}
async function chatAI(b){
  if(!KEY)throw new Error("Chưa có OPENAI_API_KEY");
  const input=[
    {role:"developer",content:[{type:"input_text",text:"You are Nova, a helpful multilingual AI. Reply in the user's language. You can analyze images and screenshots sent by the user. Describe only what is visible and be careful with uncertain details."}]}
  ];
  for(const m of (b.messages||[]).slice(-20)){
    const role=m.role==="assistant"?"assistant":"user";
    const content=[];
    const text=String(m.content||m.text||"").trim();
    if(text)content.push({type:"input_text",text:text.slice(0,12000)});
    if(role==="user"){
      for(const f of (m.files||[])){
        const du=String(f.dataUrl||"");
        if(du.startsWith("data:image/")&&du.length<2_900_000){
          content.push({type:"input_image",image_url:du});
        }
      }
    }
    if(content.length)input.push({role,content});
  }
  const payload={model:process.env.NOVA_MODEL||"gpt-5",input,store:false};
  if(b.webSearch)payload.tools=[{type:"web_search"}];
  const r=await openai("/responses",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
  const d=await r.json();if(!r.ok)throw new Error(d?.error?.message||"Chat AI lỗi");
  const text=responseText(d);if(!text)throw new Error("AI không trả về nội dung");
  return {text};
}

async function createImage(b){
  const r=await openai("/images/generations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"gpt-image-2",prompt:String(b.prompt||"").slice(0,32000),size:imgSize(b.size),quality:imgQuality(b.quality)})});
  const d=await r.json();if(!r.ok)throw new Error(d?.error?.message||"Image API lỗi");
  const x=d?.data?.[0]||{};if(x.b64_json)return {dataUrl:"data:image/png;base64,"+x.b64_json};if(x.url)return {url:x.url};throw new Error("Không có ảnh");
}
async function startVideo(b){
  const r=await openai("/videos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:videoModel(b.model),prompt:String(b.prompt||"").slice(0,32000),seconds:videoSeconds(b.seconds),size:videoSize(b.size)})});
  const d=await r.json();if(!r.ok)throw new Error(d?.error?.message||"Video API lỗi");return d;
}
async function statusVideo(id){
  const r=await openai("/videos/"+encodeURIComponent(id));const d=await r.json();if(!r.ok)throw new Error(d?.error?.message||"Video status lỗi");return d;
}
async function contentVideo(id,res){
  const r=await openai("/videos/"+encodeURIComponent(id)+"/content");
  if(!r.ok){let msg="Không tải được video";try{const d=await r.json();msg=d?.error?.message||msg}catch{}return json(res,r.status,{error:msg})}
  const ab=await r.arrayBuffer();res.writeHead(200,{"Content-Type":r.headers.get("content-type")||"video/mp4","Cache-Control":"private,max-age=300"});res.end(Buffer.from(ab));
}
function serve(req,res,u){
  let rel=decodeURIComponent(u.pathname);
  if(rel==="/")rel="/OWNER_DEMO_GIA_MOI.html";
  const p=path.normalize(path.join(__dirname,rel));
  if(!p.startsWith(__dirname))return json(res,403,{error:"Forbidden"});
  fs.readFile(p,(e,d)=>{if(e){res.writeHead(404);return res.end("Not found")}const ext=path.extname(p);const ct=ext===".html"?"text/html; charset=utf-8":ext===".js"?"text/javascript":ext===".css"?"text/css":"application/octet-stream";res.writeHead(200,{"Content-Type":ct,"Cache-Control":"no-cache"});res.end(d)})
}
http.createServer(async(req,res)=>{
  const u=new URL(req.url,"http://localhost");
  try{
    if(u.pathname==="/api/health")return json(res,200,{ok:true,ai:!!KEY,model:process.env.NOVA_MODEL||"gpt-5"});
    if(u.pathname==="/api/chat"&&req.method==="POST")return json(res,200,await chatAI(await body(req)));

    if(u.pathname==="/api/media/health")return json(res,200,{ok:true,apiKey:!!KEY});
    if(u.pathname==="/api/media/image"&&req.method==="POST")return json(res,200,await createImage(await body(req)));
    if(u.pathname==="/api/media/video"&&req.method==="POST"){const d=await startVideo(await body(req));return json(res,200,{id:d.id,status:d.status,progress:d.progress||0})}
    if(u.pathname==="/api/media/video-status"){const d=await statusVideo(u.searchParams.get("id")||"");return json(res,200,{id:d.id,status:d.status,progress:d.progress||0,error:d.error||null})}
    if(u.pathname==="/api/media/video-content")return contentVideo(u.searchParams.get("id")||"",res);
    return serve(req,res,u);
  }catch(e){return json(res,500,{error:e.message||"Server lỗi"})}
}).listen(PORT,"127.0.0.1",()=>console.log(`Nova Media: http://localhost:${PORT} | ${KEY?"API READY":"NO API KEY"}`));
