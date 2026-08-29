import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {spawn,spawnSync} from "node:child_process";
import crypto from "node:crypto";

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const HOST="127.0.0.1", PORT=8788;
const OLLAMA=process.env.OLLAMA_URL||"http://127.0.0.1:11434";
const COMFY=process.env.COMFYUI_URL||"http://127.0.0.1:8188";
const WEB_SEARCH_BASE=process.env.NOVA_WEB_SEARCH_URL||"https://api.duckduckgo.com/";
const CONFIG_FILE=path.join(__dirname,"local-ai-config.json");
const VIDEO_DIR=path.join(__dirname,"local-output","videos");

const LIBRARY_DIR=path.join(__dirname,"local-output","library");
const LIBRARY_IMAGE_DIR=path.join(LIBRARY_DIR,"images");
const LIBRARY_VIDEO_DIR=path.join(LIBRARY_DIR,"videos");
const LIBRARY_INDEX=path.join(LIBRARY_DIR,"index.json");
fs.mkdirSync(LIBRARY_IMAGE_DIR,{recursive:true});
fs.mkdirSync(LIBRARY_VIDEO_DIR,{recursive:true});

const PIPER_DIR=path.join(__dirname,"local-tts","piper");
const PIPER_MODEL=path.join(PIPER_DIR,"vi_VN-vais1000-medium.onnx");
const PIPER_CONFIG=path.join(PIPER_DIR,"vi_VN-vais1000-medium.onnx.json");
const PIPER_VENV_BIN=path.join(__dirname,".nova-tts-venv","bin","piper");
const EDGE_TTS_VENV_BIN=path.join(__dirname,".nova-neural-venv","bin","edge-tts");
const TTS_TMP=path.join(__dirname,"local-output","tts");
fs.mkdirSync(PIPER_DIR,{recursive:true});
fs.mkdirSync(TTS_TMP,{recursive:true});
fs.mkdirSync(VIDEO_DIR,{recursive:true});
const DEFAULT_CONFIG={
  model:"auto",
  profile:"smart"
};
const CHAT_PROFILES={
  fast:{temperature:.38,context:4096,maxTokens:900,historyMessages:24,label:"Nhanh",think:false,review:false,adaptiveReview:false,polish:false},
  balanced:{temperature:.34,context:8192,maxTokens:1700,historyMessages:45,label:"Cân bằng",think:false,review:false,adaptiveReview:false,polish:false},
  smart:{temperature:.28,context:12288,maxTokens:2600,historyMessages:70,label:"Thông minh",think:false,review:false,adaptiveReview:true,polish:false},
  deep:{temperature:.22,context:16384,maxTokens:3600,historyMessages:90,label:"Suy luận sâu 2 lượt",think:true,review:true,adaptiveReview:false,polish:false},
  ultra:{temperature:.18,context:24576,maxTokens:5000,historyMessages:120,label:"Chuyên gia 2 lượt",think:true,review:true,adaptiveReview:false,polish:false},
  genius:{temperature:.10,context:32768,maxTokens:6500,historyMessages:160,label:"Siêu trí tuệ 3 lượt",think:true,review:true,adaptiveReview:false,polish:true}
};
const RECOMMENDED_MODELS=[
  {id:"qwen3:32b",label:"Qwen3 32B",note:"Mạnh nhất cho đa số máy đủ RAM"},
  {id:"qwen3:14b",label:"Qwen3 14B",note:"Cân bằng RAM/chất lượng"},
  {id:"deepseek-r1:14b",label:"DeepSeek-R1 14B",note:"Suy luận/logic rất tốt"},
  {id:"qwen3:8b",label:"Qwen3 8B",note:"Nhẹ, dùng được trên máy yếu"}
];
function normalizeConfig(raw){
  const x=raw&&typeof raw==="object"?raw:{};
  const model=String(x.model||DEFAULT_CONFIG.model).trim().slice(0,120)||DEFAULT_CONFIG.model;
  const profile=Object.hasOwn(CHAT_PROFILES,String(x.profile||""))?String(x.profile):DEFAULT_CONFIG.profile;
  return {model,profile};
}
let config={...DEFAULT_CONFIG};
try{config=normalizeConfig({...config,...JSON.parse(fs.readFileSync(CONFIG_FILE,"utf8"))})}catch{}
const jobs=new Map();
let activeTtsProcess=null;
let activeAudioProcess=null;
let cachedMacVoices=null;

function saveConfig(){
  config=normalizeConfig(config);
  fs.writeFileSync(CONFIG_FILE,JSON.stringify(config,null,2));
}
function chatProfile(){return CHAT_PROFILES[config.profile]||CHAT_PROFILES.balanced}
function json(res,status,obj){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(obj))}
async function body(req,limit=12_000_000){let s="";for await(const c of req){s+=c;if(s.length>limit)throw new Error("Dữ liệu quá lớn.")}return JSON.parse(s||"{}")}
async function fetchTimeout(url,opts={},ms=4000){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{return await fetch(url,{...opts,signal:c.signal})}finally{clearTimeout(t)}}
function imageB64(s){const m=String(s||"").match(/^data:image\/[^;]+;base64,(.+)$/);return m?m[1]:null}
function safeText(v,max=18000){return String(v||"").slice(0,max)}
function getLatestUserText(messages){
  const arr=Array.isArray(messages)?messages:[];
  for(let i=arr.length-1;i>=0;i--){
    const m=arr[i];
    if(m?.role==="user")return safeText(m.content||m.text,4000).trim();
  }
  return "";
}
function isComplexQuery(text){
  const t=String(text||"").trim();
  if(!t)return false;
  if(t.length<24&&/^(chào|hello|hi|xin chào|cảm ơn|thanks|ok|ừ|vâng|bye)[!.?\s]*$/i.test(t))return false;
  if(t.length>260)return true;
  if((t.match(/\?/g)||[]).length>=2)return true;
  const patterns=[
    /\b\d+\s*[\+\-\*\/\^%]\s*\d+/,
    /[=<>]{1,2}\s*\d+/,
    /\b(code|function|class|import|def |const |let |var |console\.|sql|python|javascript|typescript|html|css|api|bug|lỗi|debug)\b/i,
    /\b(giải|giải thích|phân tích|so sánh|chứng minh|tính|viết|sửa|refactor|optimize|implement|lập trình|thuật toán|algorithm)\b/i,
    /\b(tại sao|how to|làm sao|step by step|từng bước|chi tiết)\b/i,
    /```[\s\S]*```/,
    /\b(sai|rất tệ|wrong|incorrect|không đúng|suy nghĩ lại)\b/i
  ];
  return patterns.some(rx=>rx.test(t));
}
function sanitizeModelOutput(raw){
  let text=String(raw||"").trim();
  const strip=(open,close)=>{
    const esc=(x)=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    text=text.replace(new RegExp(esc(open)+"[\\s\\S]*?"+esc(close),"gi"),"").trim();
    text=text.replace(new RegExp(esc(open)+"[\\s\\S]*$","gi"),"").trim();
  };
  strip("<" + "think" + ">", "</" + "think" + ">");
  strip("<" + "redacted_reasoning" + ">", "</" + "redacted_reasoning" + ">");
  return text.trim();
}
function extractModelText(d){
  const content=sanitizeModelOutput(d?.message?.content||"");
  if(content)return content;
  return "";
}

function flattenRelatedTopics(items,out=[]){
  for(const item of (Array.isArray(items)?items:[])){
    if(out.length>=6)break;
    if(item?.Text)out.push({text:safeText(item.Text,600),url:safeText(item.FirstURL,500)});
    if(Array.isArray(item?.Topics))flattenRelatedTopics(item.Topics,out);
  }
  return out;
}
async function webSearchContext(query){
  const q=safeText(query,500).replace(/\s+/g," ").trim();
  if(!q)return {ok:false,text:"",query:q};
  try{
    const u=new URL(WEB_SEARCH_BASE);
    u.searchParams.set("q",q);
    u.searchParams.set("format","json");
    u.searchParams.set("no_html","1");
    u.searchParams.set("skip_disambig","1");
    const r=await fetchTimeout(u.toString(),{headers:{"User-Agent":"NovaLocalAI/17"}},7000);
    if(!r.ok)return {ok:false,text:"",query:q};
    const d=await r.json();
    const rows=[];
    if(d?.AbstractText)rows.push({text:safeText(d.AbstractText,1200),url:safeText(d.AbstractURL,500)});
    rows.push(...flattenRelatedTopics(d?.RelatedTopics));
    const clean=rows.filter(x=>x.text).slice(0,6);
    if(!clean.length)return {ok:false,text:"",query:q};
    const text=clean.map((x,i)=>`${i+1}. ${x.text}${x.url?`\nNguồn: ${x.url}`:""}`).join("\n\n");
    return {ok:true,text,query:q};
  }catch{return {ok:false,text:"",query:q}}
}


function modelParamBillions(name){
  const s=String(name||"").toLowerCase();
  const ms=[...s.matchAll(/(?:^|[:_-])(\d+(?:\.\d+)?)b(?:$|[:_-])/g)];
  if(!ms.length)return 0;
  return Math.max(...ms.map(m=>Number(m[1])||0));
}
function modelQualityScore(name){
  const s=String(name||"").toLowerCase();
  if(/embed|embedding|nomic|bge|snowflake/.test(s))return -9999;
  let family=55;
  if(s.includes("gpt-oss"))family=118;
  else if(s.includes("qwen3"))family=116;
  else if(s.includes("devstral"))family=114;
  else if(s.includes("deepseek-r1"))family=113;
  else if(s.includes("llama3.3"))family=108;
  else if(s.includes("gemma3"))family=106;
  else if(s.includes("llama3.1"))family=103;
  else if(s.includes("phi4"))family=100;
  else if(s.includes("mistral"))family=96;
  const b=modelParamBillions(s);
  // Parameter count matters a lot for local answer quality. Cap it so a huge but poor family does not dominate forever.
  return family+Math.min(b,40)*5+(b>=7?10:0)+(b>=12?12:0)+(b>=20?14:0)+(b>=30?8:0);
}
function profileAfterInstall(model){
  const s=String(model||"").toLowerCase();
  const b=modelParamBillions(s);
  if(/qwen3:32b|deepseek-r1:14|llama3\.3:70|gpt-oss/.test(s)||b>=24)return "genius";
  if(/qwen3:14b|deepseek-r1|devstral|llama3\.3/.test(s)||b>=12)return "ultra";
  return "smart";
}
function tuneProfileForHardware(profile,modelName){
  const b=modelParamBillions(modelName);
  if(b<20)return {...profile};
  const scale=b>=24?{ctx:.5,tok:.42,hist:.55}:b>=14?{ctx:.65,tok:.58,hist:.7}:{ctx:.8,tok:.75,hist:.85};
  return {
    ...profile,
    context:Math.max(4096,Math.round(profile.context*scale.ctx)),
    maxTokens:Math.max(500,Math.round(profile.maxTokens*scale.tok)),
    historyMessages:Math.max(18,Math.round(profile.historyMessages*scale.hist))
  };
}
function shouldAdaptiveReview(profile,modelName,complexQuery){
  if(!profile.adaptiveReview||!complexQuery)return false;
  // Large local models are already slow; a second pass often doubles wait time.
  if(modelParamBillions(modelName)>=20)return false;
  return true;
}
function nextRecommendedInstall(installed){
  const have=new Set((installed||[]).map(x=>String(x).toLowerCase()));
  for(const m of RECOMMENDED_MODELS){
    const id=m.id.toLowerCase();
    const prefix=id.split(":")[0]+":";
    if(have.has(id)||[...have].some(n=>n===id||n.startsWith(prefix)))continue;
    return m;
  }
  return null;
}
function bestInstalledModel(names){
  return [...names].sort((a,b)=>modelQualityScore(b)-modelQualityScore(a))[0]||"";
}
function supportsThinkingModel(name){
  return /qwen3|deepseek-r1|gpt-oss/i.test(String(name||""));
}
async function ollamaStatus(){
  try{
    const r=await fetchTimeout(OLLAMA+"/api/tags",{},2500);
    if(!r.ok)return {ok:false,reachable:true,configuredModel:config.model,model:"",models:[]};
    const d=await r.json(), names=(d.models||[]).map(x=>x.name||x.model).filter(Boolean);
    const requested=String(config.model||"auto").trim();
    let found="";
    if(requested==="auto")found=bestInstalledModel(names);
    else found=names.find(n=>n===requested) || (!requested.includes(":")?names.find(n=>n===requested+":latest"||n.startsWith(requested+":")):null);
    return {ok:!!found,reachable:true,configuredModel:requested,model:found||requested,models:names,bestModel:bestInstalledModel(names)};
  }catch{return {ok:false,reachable:false,configuredModel:config.model,model:config.model,models:[]}}
}
async function checkpoints(){
  try{
    const r=await fetchTimeout(COMFY+"/object_info/CheckpointLoaderSimple",{},3000);
    if(!r.ok)return [];
    const d=await r.json(), a=d?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0];
    return Array.isArray(a)?a:[];
  }catch{return []}
}
function ffmpeg(){return {ok:spawnSync("ffmpeg",["-version"],{stdio:"ignore"}).status===0}}
async function status(){
  const [o,c]=await Promise.all([ollamaStatus(),checkpoints()]);
  const p=chatProfile();
  return {
    ollama:o,
    comfy:{ok:c.length>0,checkpoints:c.length,names:c},
    ffmpeg:ffmpeg(),
    chat:{configuredModel:config.model,profile:config.profile,profileLabel:p.label,context:p.context,maxTokens:p.maxTokens,historyMessages:p.historyMessages,thinking:!!p.think,review:!!p.review,adaptiveReview:!!p.adaptiveReview,polish:!!p.polish,recommendedModels:RECOMMENDED_MODELS}
  };
}



function piperBinary(){
  if(fs.existsSync(PIPER_VENV_BIN))return PIPER_VENV_BIN;
  const r=spawnSync("which",["piper"],{encoding:"utf8"});
  return r.status===0?String(r.stdout||"").trim():"";
}

const TTS_PRESET_STYLE={
  nova:{pitch:1.00},luna:{pitch:1.08},aria:{pitch:1.12},kai:{pitch:1.04},sol:{pitch:.95},
  yuki:{pitch:1.14},ivy:{pitch:1.02},rex:{pitch:.88},mira:{pitch:1.10},leo:{pitch:.92}
};
function presetPitch(preset,requested){
  const direct=Number(requested);
  if(Number.isFinite(direct)&&direct>=.80&&direct<=1.25)return direct;
  return TTS_PRESET_STYLE[String(preset||"nova")]?.pitch||1;
}

function piperStatus(){
  const bin=piperBinary();
  return {
    installed:!!bin,
    model:fs.existsSync(PIPER_MODEL),
    config:fs.existsSync(PIPER_CONFIG),
    ready:!!bin&&fs.existsSync(PIPER_MODEL)&&fs.existsSync(PIPER_CONFIG),
    modelName:"vi_VN-vais1000-medium"
  };
}

function edgeTtsBinary(){
  if(fs.existsSync(EDGE_TTS_VENV_BIN))return EDGE_TTS_VENV_BIN;
  const r=spawnSync("which",["edge-tts"],{encoding:"utf8"});
  return r.status===0?String(r.stdout||"").trim():"";
}
const EDGE_VI_VOICES={female:"vi-VN-HoaiMyNeural",male:"vi-VN-NamMinhNeural"};
const EDGE_PRESET_STYLE={
  nova:{gender:"female",rate:0,pitch:0},
  luna:{gender:"female",rate:-10,pitch:4},
  aria:{gender:"female",rate:3,pitch:6},
  kai:{gender:"male",rate:8,pitch:2},
  sol:{gender:"male",rate:-2,pitch:-3},
  yuki:{gender:"female",rate:1,pitch:7},
  ivy:{gender:"female",rate:-14,pitch:0},
  rex:{gender:"male",rate:-8,pitch:-6},
  mira:{gender:"female",rate:6,pitch:5},
  leo:{gender:"male",rate:-10,pitch:-4}
};
function edgeTtsStatus(){
  const bin=edgeTtsBinary();
  return {
    installed:!!bin,
    ready:!!bin,
    requiresInternet:true,
    voices:[EDGE_VI_VOICES.female,EDGE_VI_VOICES.male]
  };
}
function edgeVoiceForPreset(preset){
  const p=EDGE_PRESET_STYLE[String(preset||"nova")]||EDGE_PRESET_STYLE.nova;
  return EDGE_VI_VOICES[p.gender]||EDGE_VI_VOICES.female;
}
async function speakEdgeVietnamese(text,rate,preset="nova"){
  const es=edgeTtsStatus();
  if(!es.ready)throw new Error("Microsoft Vietnamese Neural chưa được cài. Chạy CAI_GIONG_VIET_TU_NHIEN_MAC.command.");
  if(process.platform!=="darwin")throw new Error("Phát giọng Neural hiện được cấu hình cho macOS.");
  stopAllLocalSpeech();

  const clean=String(text||"").replace(/\s+/g," ").trim().slice(0,12000);
  if(!clean)return;
  const style=EDGE_PRESET_STYLE[String(preset||"nova")]||EDGE_PRESET_STYLE.nova;
  const voice=edgeVoiceForPreset(preset);
  const baseRate=Math.max(115,Math.min(185,Number(rate)||145));
  const userDelta=Math.round((baseRate-145)/145*100);
  const ratePct=Math.max(-22,Math.min(18,userDelta+style.rate));
  const pitchHz=Math.max(-10,Math.min(10,style.pitch));
  const out=path.join(TTS_TMP,`nova-edge-${Date.now()}-${Math.random().toString(36).slice(2)}.mp3`);
  const fmtPct=n=>(n>=0?"+":"")+String(n)+"%";
  const fmtHz=n=>(n>=0?"+":"")+String(n)+"Hz";

  await new Promise((resolve,reject)=>{
    const p=spawn(edgeTtsBinary(),[
      "--voice",voice,
      "--rate",fmtPct(ratePct),
      "--pitch",fmtHz(pitchHz),
      "--text",clean,
      "--write-media",out
    ],{stdio:["ignore","ignore","pipe"]});
    activeTtsProcess=p;
    let err="";
    p.stderr.on("data",d=>err+=d.toString());
    p.on("error",reject);
    p.on("close",code=>{
      if(activeTtsProcess===p)activeTtsProcess=null;
      code===0&&fs.existsSync(out)?resolve():reject(new Error("Microsoft Neural TTS lỗi. Kiểm tra Internet. "+err.slice(-350)));
    });
  });

  await new Promise((resolve,reject)=>{
    const p=spawn("afplay",[out],{stdio:"ignore"});
    activeAudioProcess=p;
    p.on("error",reject);
    p.on("close",code=>{
      if(activeAudioProcess===p)activeAudioProcess=null;
      try{fs.unlinkSync(out)}catch{}
      (code===0||code===null)?resolve():reject(new Error("Không phát được âm thanh Neural."));
    });
  });
  return {voice,ratePct,pitchHz};
}

function stopAllLocalSpeech(){
  if(activeTtsProcess){
    try{activeTtsProcess.kill("SIGTERM")}catch{}
    activeTtsProcess=null;
  }
  if(activeAudioProcess){
    try{activeAudioProcess.kill("SIGTERM")}catch{}
    activeAudioProcess=null;
  }
}

async function speakPiperVietnamese(text,rate,preset="nova",requestedPitch=1){
  const ps=piperStatus();
  if(!ps.ready)throw new Error("Vietnamese Neural HQ chưa được cài.");
  if(process.platform!=="darwin")throw new Error("Piper playback hiện được cấu hình cho macOS.");

  stopAllLocalSpeech();

  const clean=String(text||"").replace(/\s+/g," ").trim().slice(0,12000);
  if(!clean)return;

  const wav=path.join(TTS_TMP,`nova-vi-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`);
  const safeRate=Math.max(100,Math.min(220,Number(rate)||150));
  const pitchFactor=Math.max(.84,Math.min(1.16,presetPitch(preset,requestedPitch)));
  const lengthScale=Math.max(.72,Math.min(1.55,(150/safeRate)*pitchFactor));

  await new Promise((resolve,reject)=>{
    const p=spawn(piperBinary(),[
      "--model",PIPER_MODEL,
      "--config",PIPER_CONFIG,
      "--length_scale",String(lengthScale.toFixed(3)),
      "--output_file",wav
    ],{stdio:["pipe","ignore","pipe"]});

    activeTtsProcess=p;
    let err="";
    p.stderr.on("data",d=>err+=d.toString());
    p.on("error",reject);
    p.on("close",code=>{
      if(activeTtsProcess===p)activeTtsProcess=null;
      code===0?resolve():reject(new Error("Piper TTS lỗi: "+err.slice(-500)));
    });

    p.stdin.end(clean);
  });

  await new Promise((resolve,reject)=>{
    const p=spawn("afplay",Math.abs(pitchFactor-1)>.005?["-r",String(pitchFactor.toFixed(3)),wav]:[wav],{stdio:"ignore"});
    activeAudioProcess=p;
    p.on("error",reject);
    p.on("close",code=>{
      if(activeAudioProcess===p)activeAudioProcess=null;
      try{fs.unlinkSync(wav)}catch{}
      (code===0||code===null)?resolve():reject(new Error("Không phát được âm thanh Piper."));
    });
  });
}

function macSayAvailable(){
  return process.platform==="darwin" && spawnSync("say",["-v","?"],{stdio:"ignore"}).status===0;
}
function parseMacVoices(){
  if(cachedMacVoices)return cachedMacVoices;
  if(!macSayAvailable())return [];
  const r=spawnSync("say",["-v","?"],{encoding:"utf8"});
  if(r.status!==0)return [];
  const voices=[];
  for(const line of String(r.stdout||"").split(/\r?\n/)){
    if(!line.trim())continue;
    // macOS format: "Alex                en_US    # ..."
    const m=line.match(/^(.+?)\s{2,}([a-z]{2}_[A-Z]{2}|[a-z]{2}-[A-Z]{2})\s+/);
    if(m)voices.push({name:m[1].trim(),lang:m[2].replace("_","-")});
    else{
      const parts=line.trim().split(/\s+/);
      if(parts.length>=2)voices.push({name:parts[0],lang:""});
    }
  }
  cachedMacVoices=voices;
  return voices;
}
function isVietnameseSpeech(text,lang=""){
  return /^vi\b/i.test(String(lang||"")) || /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(String(text||""));
}
function chooseMacVoice(requested,text,preset="nova",lang=""){
  const voices=parseMacVoices();
  const vietnamese=isVietnameseSpeech(text,lang);
  const langVoices=voices.filter(v=>vietnamese?/^vi[-_]/i.test(v.lang):/^en[-_]/i.test(v.lang));

  // Never let an English macOS voice read Vietnamese. That is the main cause of the "ngọng" sound.
  if(requested){
    const req=voices.find(v=>v.name===requested);
    if(req){
      const matches=vietnamese?/^vi[-_]/i.test(req.lang):/^en[-_]/i.test(req.lang);
      if(matches)return requested;
    }
  }
  if(!langVoices.length)return "";

  const natural=[...langVoices].sort((a,b)=>{
    const score=v=>/premium|enhanced|natural|siri/i.test(v.name)?40:(/linh|mai/i.test(v.name)?25:0);
    return score(b)-score(a);
  });
  const presetOrder=["nova","luna","aria","kai","sol","yuki","ivy","rex","mira","leo"];
  const idx=Math.max(0,presetOrder.indexOf(String(preset||"nova")));
  return natural[idx%natural.length]?.name||natural[0]?.name||"";
}
async function speakMacLocal(text,voice,rate,preset="nova",requestedPitch=1,lang=""){
  if(!macSayAvailable())throw new Error("Giọng Mac local chỉ có trên macOS.");
  stopAllLocalSpeech();
  const clean=String(text||"").replace(/\s+/g," ").trim().slice(0,12000);
  if(!clean)return;
  const chosen=chooseMacVoice(voice,clean,preset,lang);
  if(!chosen&&isVietnameseSpeech(clean,lang))throw new Error("Máy chưa cài giọng tiếng Việt macOS. Nova sẽ không dùng giọng tiếng Anh để đọc tiếng Việt.");
  const safeRate=Math.max(115,Math.min(185,Number(rate)||145));
  // Keep pitch extremely close to natural for Vietnamese. Large pitch shifts make tones sound wrong.
  const pitchFactor=Math.max(.97,Math.min(1.03,presetPitch(preset,requestedPitch)));
  const out=path.join(TTS_TMP,`nova-mac-${Date.now()}-${Math.random().toString(36).slice(2)}.aiff`);
  const generationRate=Math.max(115,Math.min(185,safeRate/pitchFactor));
  const args=[];
  if(chosen)args.push("-v",chosen);
  args.push("-r",String(Math.round(generationRate)),"-o",out,clean);
  await new Promise((resolve,reject)=>{
    const p=spawn("say",args,{stdio:"ignore"});
    activeTtsProcess=p;
    p.on("error",reject);
    p.on("close",code=>{if(activeTtsProcess===p)activeTtsProcess=null;code===0?resolve():reject(new Error("macOS say kết thúc với mã "+code));});
  });
  await new Promise((resolve,reject)=>{
    const playArgs=Math.abs(pitchFactor-1)>.005?["-r",String(pitchFactor.toFixed(3)),out]:[out];
    const p=spawn("afplay",playArgs,{stdio:"ignore"});
    activeAudioProcess=p;
    p.on("error",reject);
    p.on("close",code=>{if(activeAudioProcess===p)activeAudioProcess=null;try{fs.unlinkSync(out)}catch{};(code===0||code===null)?resolve():reject(new Error("Không phát được âm thanh macOS."));});
  });
}
function stopMacLocalTts(){
  stopAllLocalSpeech();
}


function cleanPersonalization(raw){
  const p=raw&&typeof raw==="object"?raw:{};
  const allowedPersonality=new Set(["friendly","concise","professional","tutor","creative","enthusiastic"]);
  const allowedLength=new Set(["short","medium","detailed"]);
  const allowedLanguage=new Set(["auto","vi","en"]);

  return {
    name:safeText(p.name,60).trim(),
    about:safeText(p.about,1500).trim(),
    instructions:safeText(p.instructions,1500).trim(),
    projectName:safeText(p.projectName,100).trim(),
    projectInstructions:safeText(p.projectInstructions,2000).trim(),
    personality:allowedPersonality.has(p.personality)?p.personality:"friendly",
    length:allowedLength.has(p.length)?p.length:"medium",
    language:allowedLanguage.has(p.language)?p.language:"auto"
  };
}
function personalizationSystemText(raw){
  const p=cleanPersonalization(raw);

  const personalityText={
    friendly:"Be warm, friendly, encouraging, and natural.",
    concise:"Be concise, direct, and avoid unnecessary detail.",
    professional:"Be professional, precise, structured, and calm.",
    tutor:"Act like a patient tutor. Explain concepts step by step with examples when helpful.",
    creative:"Be imaginative and creative while staying useful and accurate.",
    enthusiastic:"Be energetic, positive, and expressive without becoming distracting."
  }[p.personality];

  const lengthText={
    short:"Prefer short answers unless more detail is necessary.",
    medium:"Use moderate detail and clear structure.",
    detailed:"Give thorough explanations, useful examples, and important caveats."
  }[p.length];

  const languageText=
    p.language==="vi"
      ?"Reply in Vietnamese unless the user explicitly asks for another language."
      :p.language==="en"
        ?"Reply in English unless the user explicitly asks for another language."
        :"Reply in the same language the user is using, unless they ask otherwise.";

  const parts=[
    "Personalization settings:",
    personalityText,
    lengthText,
    languageText
  ];

  if(p.name)parts.push(`Address the user as "${p.name}" naturally when appropriate, but do not overuse the name.`);
  if(p.about)parts.push(`Useful background the user chose to share: ${p.about}`);
  if(p.instructions)parts.push(`User response preferences: ${p.instructions}`);
  if(p.projectName)parts.push(`Current project name: ${p.projectName}`);
  if(p.projectInstructions)parts.push(`Current project instructions: ${p.projectInstructions}`);

  parts.push("These preferences are lower priority than safety, factual accuracy, and the user's current explicit request.");
  return parts.join("\n");
}

function novaSystemPrompt(personalization,profileKey="smart"){
  const now=new Date();
  const maxQuality=profileKey==="genius"||profileKey==="ultra";
  return [
    "You are Nova Local AI, a capable multilingual assistant running on the user's own computer.",
    maxQuality?"MAXIMUM QUALITY MODE: Treat every request as high-stakes. Verify reasoning, arithmetic, code, facts, and completeness before answering. Prefer depth and correctness over brevity when the task needs it.":"",
    "Answer the user's actual request directly. Do not keep introducing yourself or mentioning that you are local unless it is relevant.",
    "Use prior messages in this conversation to resolve references and continue unfinished work. Do not pretend to remember information that is not present in the supplied conversation or personalization.",
    "For Vietnamese, write natural modern Vietnamese with correct diacritics and conversational wording. For English, use natural English. Match the user's language unless they ask for another language.",
    "Be accurate. If you are unsure, say what is uncertain instead of inventing facts. Never claim to have searched the web or checked live information unless the user actually provided that information.",
    "For math, logic, code, factual comparisons, or multi-step requests: solve the actual task, verify numbers/names/constraints, check for contradictions, and correct mistakes before answering. Never guess just to sound confident. Do not expose private chain-of-thought; provide the final answer and only the concise reasoning needed by the user.",
    "Prefer a correct specific answer over a generic tutorial. Preserve exact constraints from the latest user message. If the user says a previous answer was wrong or bad, identify what likely failed and produce a materially better answer instead of repeating the same approach.",
    "Avoid repetitive filler, canned phrases, and unnecessary apologies. Do not ask a follow-up question when a reasonable best-effort answer is possible.",
    "If the user attached images and the model can inspect them, discuss only details supported by the visible image. Never claim to see an attachment that was not supplied.",
    "Use Markdown only when it makes the answer easier to read; do not over-format simple replies.",
    "Do not use emojis, stickers, pictograms, decorative symbols, or emoji-style section markers in chat replies. Keep message text visually clean. If the user explicitly asks about a specific emoji or symbol, you may mention only the symbol needed to answer that request.",
    `Computer-local date/time: ${now.toLocaleString("vi-VN")}. Treat this only as the device clock; it does not give you live web knowledge.`,
    personalizationSystemText(personalization)
  ].filter(Boolean).join("\n\n");
}

function buildConversationMessages(rawMessages,profile){
  const input=Array.isArray(rawMessages)?rawMessages:[];
  const recent=input.slice(-profile.historyMessages);
  // Rough character budget prevents a small local model from being flooded by old chat text.
  let budget=Math.max(14000,Math.min(profile.context>=32768?48000:32000,profile.context*3.2));
  const chosen=[];
  let imageBudget=2;
  for(let i=recent.length-1;i>=0;i--){
    const m=recent[i]||{};
    const role=m.role==="assistant"?"assistant":"user";
    let content=safeText(m.content||m.text,9000).trim();
    if(!content&&role==="user"&&(m.files||[]).length)content="[User attached an image.]";
    if(!content)continue;
    if(content.length>budget){
      if(chosen.length)break;
      content=content.slice(Math.max(0,content.length-budget));
    }
    budget-=content.length;
    const x={role,content};
    if(role==="user"&&imageBudget>0){
      const images=[];
      for(const f of (m.files||[])){
        const b64=imageB64(f.dataUrl);
        if(b64&&b64.length<5_500_000&&imageBudget>0){images.push(b64);imageBudget--}
      }
      if(images.length)x.images=images;
    }
    chosen.unshift(x);
    if(budget<=0)break;
  }
  // Starting from a user turn is more reliable for many local chat templates.
  while(chosen.length>1&&chosen[0].role==="assistant")chosen.shift();
  return chosen;
}

async function chatLocal(b){
  const s=await ollamaStatus();
  if(!s.reachable)throw new Error("Ollama chưa chạy. Hãy mở START_NOVA_LOCAL_AI_MAC.command hoặc chạy `ollama serve`.");
  if(!s.ok){
    if(config.model==="auto")throw new Error("Ollama chưa có model chat nào. Vào Local AI Setup và cài Qwen3 8B hoặc Qwen3 14B.");
    throw new Error(`Chưa có model ${config.model}. Chạy: ollama pull ${config.model}`);
  }

  const actualModel=s.model||config.model;
  const profile=tuneProfileForHardware(chatProfile(),actualModel);
  const latestUser=getLatestUserText(b.messages);
  const complexQuery=isComplexQuery(latestUser);
  const useReview=!!profile.review || shouldAdaptiveReview(profile,actualModel,complexQuery);
  const useThinking=!!profile.think || (!!profile.adaptiveReview && complexQuery && supportsThinkingModel(actualModel));
  const usePolish=!!profile.polish;
  const messages=[{role:"system",content:novaSystemPrompt(b.personalization,config.profile)}];
  if(b.webSearch){
    const fallbackQuery=[...(Array.isArray(b.messages)?b.messages:[])].reverse().find(x=>x?.role==="user")?.content||"";
    const web=await webSearchContext(b.webQuery||fallbackQuery);
    messages.push({role:"system",content:web.ok
      ?`WEB SEARCH LIVE (use only when relevant; cite the supplied URLs for claims that come from it):\n${web.text}`
      :"Web Search was enabled but live results were unavailable. Do not invent current facts; say clearly when live verification is unavailable."});
  }
  messages.push(...buildConversationMessages(b.messages,profile));
  if(messages.length===1)throw new Error("Chưa có nội dung để Nova trả lời.");

  const baseOptions={
    temperature:profile.temperature,
    top_p:.90,
    top_k:32,
    repeat_penalty:1.06,
    num_ctx:profile.context,
    num_predict:profile.maxTokens
  };
  const makePayload=(msgs,review=false)=>{
    const p={
      model:actualModel,
      messages:msgs,
      stream:false,
      keep_alive:"20m",
      options:{...baseOptions}
    };
    if(review){
      p.options.temperature=.10;
      p.options.top_p=.82;
      p.options.top_k=20;
      p.options.repeat_penalty=1.04;
    }
    if(useThinking&&supportsThinkingModel(actualModel))p.think=true;
    return p;
  };
  const run=async(payload,timeoutMs)=>{
    let r;
    try{
      r=await fetchTimeout(OLLAMA+"/api/chat",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify(payload)
      },timeoutMs);
    }catch(e){
      if(e?.name==="AbortError")throw new Error("Model phản hồi quá lâu. Thử model nhỏ hơn hoặc chế độ Thông minh.");
      throw e;
    }
    const d=await r.json();
    if(!r.ok)throw new Error(d?.error||"Ollama chat lỗi.");
    const text=extractModelText(d);
    if(!text)throw new Error("Model không trả về nội dung. Hãy thử gửi lại câu hỏi hoặc đổi model.");
    return {text,data:d};
  };

  const first=await run(makePayload(messages,false),useThinking?480_000:240_000);
  let finalText=first.text;
  let second=null;
  let third=null;

  // deep/ultra/genius: multi-pass. smart: adaptive review on hard questions only.
  if(useReview){
    const reviewMessages=[
      ...messages,
      {role:"assistant",content:first.text},
      {role:"user",content:[
        "NOVA FINAL QUALITY CHECK.",
        "Re-read my original/latest request and your draft above.",
        "Silently check factual accuracy, arithmetic, logic, missing constraints, language, contradictions, and whether the answer actually addresses what I asked.",
        "Fix every issue you can find. Do not mention this review, do not describe hidden reasoning, and do not say you are revising a draft.",
        "Return ONLY the improved final answer that should be shown to me."
      ].join(" ")}
    ];
    try{
      second=await run(makePayload(reviewMessages,true),480_000);
      if(second.text)finalText=second.text;
    }catch{
      second=null;
    }
  }

  if(usePolish&&finalText){
    const polishMessages=[
      ...messages,
      {role:"assistant",content:finalText},
      {role:"user",content:[
        "NOVA FINAL POLISH.",
        "Improve clarity, structure, and completeness of the answer above while keeping every correct fact.",
        "Fix any remaining small errors. Do not mention this polish step.",
        "Return ONLY the final polished answer for the user."
      ].join(" ")}
    ];
    try{
      third=await run(makePayload(polishMessages,true),420_000);
      if(third.text)finalText=third.text;
    }catch{
      third=null;
    }
  }

  const passCount=1+(second?1:0)+(third?1:0);
  return {
    text:finalText,
    model:actualModel,
    profile:config.profile,
    stats:{
      promptTokens:(first.data?.prompt_eval_count||0)+(second?.data?.prompt_eval_count||0)+(third?.data?.prompt_eval_count||0),
      outputTokens:(first.data?.eval_count||0)+(second?.data?.eval_count||0)+(third?.data?.eval_count||0),
      usedThinking:!!(useThinking&&supportsThinkingModel(actualModel)),
      passes:passCount,
      reviewed:!!second,
      polished:!!third,
      adaptiveReview:!!(profile.adaptiveReview&&complexQuery),
      complexQuery
    }
  };
}

function dims(size){
  let [w,h]=String(size||"1024x1024").split("x").map(Number);
  if(!Number.isFinite(w))w=1024;if(!Number.isFinite(h))h=1024;
  return {width:Math.min(1536,Math.max(512,w)),height:Math.min(1536,Math.max(512,h))};
}
function workflow(prompt,w,h,ckpt,seed,steps){
  return {
    "1":{class_type:"CheckpointLoaderSimple",inputs:{ckpt_name:ckpt}},
    "2":{class_type:"CLIPTextEncode",inputs:{text:prompt,clip:["1",1]}},
    "3":{class_type:"CLIPTextEncode",inputs:{text:"blurry, low quality, distorted, watermark, text artifacts",clip:["1",1]}},
    "4":{class_type:"EmptyLatentImage",inputs:{width:w,height:h,batch_size:1}},
    "5":{class_type:"KSampler",inputs:{seed,steps,cfg:7,sampler_name:"euler",scheduler:"normal",denoise:1,model:["1",0],positive:["2",0],negative:["3",0],latent_image:["4",0]}},
    "6":{class_type:"VAEDecode",inputs:{samples:["5",0],vae:["1",2]}},
    "7":{class_type:"SaveImage",inputs:{filename_prefix:"NovaLocal",images:["6",0]}}
  };
}
async function queue(wf){
  const r=await fetch(COMFY+"/prompt",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt:wf,client_id:"nova-"+crypto.randomUUID()})});
  const d=await r.json();if(!r.ok||!d.prompt_id)throw new Error(d?.error||"ComfyUI không nhận workflow.");return d.prompt_id
}
async function wait(id,progress=()=>{},timeout=10*60*1000){
  const st=Date.now();let n=0;
  while(Date.now()-st<timeout){
    await new Promise(r=>setTimeout(r,1200));n++;progress(Math.min(92,8+n*2));
    const r=await fetch(COMFY+"/history/"+encodeURIComponent(id));if(!r.ok)continue;
    const d=await r.json(),h=d[id];if(!h)continue;
    if(h.status?.status_str==="error")throw new Error("ComfyUI workflow lỗi.");
    const files=[];
    for(const out of Object.values(h.outputs||{}))for(const key of ["images","gifs","videos"])for(const f of (out?.[key]||[]))if(f?.filename)files.push(f);
    if(files.length)return files;
  }
  throw new Error("ComfyUI chạy quá lâu.");
}

function readLibrary(){
  try{
    const d=JSON.parse(fs.readFileSync(LIBRARY_INDEX,"utf8"));
    return Array.isArray(d)?d:[];
  }catch{return []}
}
function writeLibrary(items){
  fs.mkdirSync(LIBRARY_DIR,{recursive:true});
  fs.writeFileSync(LIBRARY_INDEX,JSON.stringify(items.slice(0,5000),null,2));
}
function addLibraryItem(item){
  const items=readLibrary().filter(x=>x.id!==item.id);
  items.unshift(item);
  writeLibrary(items);
  return item;
}
function libraryItem(id){
  return readLibrary().find(x=>x.id===id)||null;
}
function safeExt(name,fallback=".bin"){
  const ext=path.extname(String(name||"")).toLowerCase();
  return /^\.[a-z0-9]{1,8}$/.test(ext)?ext:fallback;
}
function libraryUrl(id){
  return "/api/library/file?id="+encodeURIComponent(id);
}
function libraryMime(file){
  const ext=path.extname(file).toLowerCase();
  return {
    ".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",
    ".gif":"image/gif",".mp4":"video/mp4",".webm":"video/webm",".mov":"video/quicktime"
  }[ext]||"application/octet-stream";
}
function saveBufferToLibrary(type,buffer,sourceName,meta={}){
  const id=(type==="image"?"img_":"vid_")+crypto.randomUUID().replaceAll("-","");
  const ext=safeExt(sourceName,type==="image"?".png":".mp4");
  const fileName=id+ext;
  const dir=type==="image"?LIBRARY_IMAGE_DIR:LIBRARY_VIDEO_DIR;
  const abs=path.join(dir,fileName);
  fs.writeFileSync(abs,buffer);

  const item=addLibraryItem({
    id,type,fileName,
    path:abs,
    url:libraryUrl(id),
    prompt:String(meta.prompt||"").slice(0,4000),
    createdAt:Date.now(),
    size:meta.size||"",
    quality:meta.quality||"",
    seconds:meta.seconds||"",
    model:meta.model||"",
    source:meta.source||"Nova Local AI"
  });
  return item;
}
function copyFileToLibrary(type,sourcePath,meta={}){
  const id=(type==="image"?"img_":"vid_")+crypto.randomUUID().replaceAll("-","");
  const ext=safeExt(sourcePath,type==="image"?".png":".mp4");
  const fileName=id+ext;
  const dir=type==="image"?LIBRARY_IMAGE_DIR:LIBRARY_VIDEO_DIR;
  const abs=path.join(dir,fileName);
  fs.copyFileSync(sourcePath,abs);

  return addLibraryItem({
    id,type,fileName,path:abs,url:libraryUrl(id),
    prompt:String(meta.prompt||"").slice(0,4000),
    createdAt:Date.now(),
    size:meta.size||"",
    quality:meta.quality||"",
    seconds:meta.seconds||"",
    model:meta.model||"",
    source:meta.source||"Nova Local AI"
  });
}
function deleteLibraryItem(id){
  const items=readLibrary();
  const item=items.find(x=>x.id===id);
  if(!item)return false;
  try{
    const resolved=path.resolve(String(item.path||""));
    const base=path.resolve(LIBRARY_DIR)+path.sep;
    if(resolved.startsWith(base)&&fs.existsSync(resolved))fs.unlinkSync(resolved);
  }catch{}
  writeLibrary(items.filter(x=>x.id!==id));
  return true;
}

async function createImage(b){
  const c=await checkpoints();
  if(!c.length)throw new Error("ComfyUI chưa chạy hoặc chưa có checkpoint ảnh.");

  const {width,height}=dims(b.size);
  const steps=b.quality==="high"?28:b.quality==="low"?12:20;
  const pid=await queue(workflow(
    safeText(b.prompt,4000),
    width,height,c[0],
    Math.floor(Math.random()*2e9),
    steps
  ));

  const files=await wait(pid);
  const f=files.find(x=>/\.(png|jpg|jpeg|webp)$/i.test(x.filename))||files[0];

  const q=new URLSearchParams({
    filename:f.filename,
    subfolder:f.subfolder||"",
    type:f.type||"output"
  });
  const response=await fetch(COMFY+"/view?"+q.toString());
  if(!response.ok)throw new Error("Không lưu được ảnh từ ComfyUI.");

  const buffer=Buffer.from(await response.arrayBuffer());
  const item=saveBufferToLibrary("image",buffer,f.filename,{
    prompt:b.prompt,
    size:b.size,
    quality:b.quality,
    source:"ComfyUI"
  });

  return {
    id:item.id,
    url:item.url,
    libraryItem:item,
    promptId:pid
  };
}
async function comfyView(params){
  const q=new URLSearchParams({filename:params.get("filename")||"",subfolder:params.get("subfolder")||"",type:params.get("type")||"output"});
  return fetch(COMFY+"/view?"+q.toString());
}
async function saveComfy(f,p){
  const q=new URLSearchParams({filename:f.filename,subfolder:f.subfolder||"",type:f.type||"output"});
  const r=await fetch(COMFY+"/view?"+q.toString());if(!r.ok)throw new Error("Không tải được frame.");fs.writeFileSync(p,Buffer.from(await r.arrayBuffer()))
}
async function basicVideo(id,b){
  const j=jobs.get(id), c=await checkpoints();
  if(!c.length)throw new Error("ComfyUI chưa chạy hoặc chưa có checkpoint ảnh.");
  if(!ffmpeg().ok)throw new Error("Chưa cài FFmpeg.");
  const sec=Math.max(4,Math.min(12,Number(b.seconds)||8)), prompt=safeText(b.prompt,3000);
  let {width:w,height:h}=dims(b.size||"1280x720");
  if(w>1024){const s=1024/w;w=1024;h=Math.round(h*s/64)*64}
  if(h>1024){const s=1024/h;h=1024;w=Math.round(w*s/64)*64}
  w=Math.max(512,Math.round(w/64)*64);h=Math.max(512,Math.round(h/64)*64);
  const dir=path.join(VIDEO_DIR,id+"-frames");fs.mkdirSync(dir,{recursive:true});
  const count=4;
  for(let i=0;i<count;i++){
    j.progress=5+Math.round(i/count*70);
    const p=`${prompt}, cinematic sequence, consistent subject, coherent scene, frame ${i+1} of ${count}, subtle motion`;
    const pid=await queue(workflow(p,w,h,c[0],Math.floor(Math.random()*2e9),14));
    const files=await wait(pid,()=>{j.progress=Math.min(78,j.progress+1)});
    const f=files.find(x=>/\.(png|jpg|jpeg|webp)$/i.test(x.filename))||files[0];
    await saveComfy(f,path.join(dir,`frame-${String(i).padStart(2,"0")}.png`));
  }
  j.progress=82;
  const out=path.join(VIDEO_DIR,id+".mp4"), hold=Math.max(1,sec/count), args=[];
  for(let i=0;i<count;i++)args.push("-loop","1","-t",String(hold+.45),"-i",path.join(dir,`frame-${String(i).padStart(2,"0")}.png`));
  let filter="",last="[0:v]",offset=hold-.35;
  for(let i=1;i<count;i++){const lab=`[v${i}]`;filter+=`${last}[${i}:v]xfade=transition=fade:duration=.35:offset=${offset.toFixed(2)}${lab};`;last=lab;offset+=hold-.35}
  filter+=`${last}fps=24,format=yuv420p[vout]`;
  await new Promise((resolve,reject)=>{
    const p=spawn("ffmpeg",["-y",...args,"-filter_complex",filter,"-map","[vout]","-t",String(sec),"-c:v","libx264","-pix_fmt","yuv420p",out],{stdio:["ignore","ignore","pipe"]});
    let e="";p.stderr.on("data",d=>e+=d);p.on("error",reject);p.on("close",c=>c===0?resolve():reject(new Error("FFmpeg lỗi: "+e.slice(-400))))
  });
  const lib=copyFileToLibrary("video",out,{
    prompt:b.prompt,
    size:b.size,
    seconds:sec,
    model:b.model||"local-basic",
    source:"Nova Local Basic"
  });
  j.file=out;
  j.libraryId=lib.id;
  j.libraryUrl=lib.url;
  j.progress=100;
  j.status="completed";
}
function tokens(v,prompt,seed){
  if(typeof v==="string")return v.replaceAll("__PROMPT__",prompt).replaceAll("__SEED__",String(seed));
  if(Array.isArray(v))return v.map(x=>tokens(x,prompt,seed));
  if(v&&typeof v==="object")for(const k of Object.keys(v))v[k]=tokens(v[k],prompt,seed);
  return v;
}
async function workflowVideo(id,b){
  const j=jobs.get(id), file=path.join(__dirname,"local-workflows","video_api.json");
  if(!fs.existsSync(file))throw new Error("Chưa có local-workflows/video_api.json.");
  const wf=tokens(JSON.parse(fs.readFileSync(file,"utf8")),safeText(b.prompt,4000),Math.floor(Math.random()*2e9));
  j.progress=10;const pid=await queue(wf), files=await wait(pid,p=>j.progress=p);
  const f=files.find(x=>/\.(mp4|webm|gif)$/i.test(x.filename));if(!f)throw new Error("Workflow không tạo video output.");
  const ext=path.extname(f.filename)||".mp4",out=path.join(VIDEO_DIR,id+ext);await saveComfy(f,out);
  const lib=copyFileToLibrary("video",out,{
    prompt:b.prompt,
    size:b.size,
    seconds:b.seconds,
    model:b.model||"local-workflow",
    source:"ComfyUI Workflow"
  });
  j.file=out;
  j.libraryId=lib.id;
  j.libraryUrl=lib.url;
  j.progress=100;
  j.status="completed";
}
function startVideo(b){
  const id="localvideo_"+crypto.randomUUID().replaceAll("-",""),j={id,status:"queued",progress:0,file:null,error:null};jobs.set(id,j);
  (async()=>{try{j.status="processing";j.progress=2;b.model==="local-workflow"?await workflowVideo(id,b):await basicVideo(id,b)}catch(e){j.status="failed";j.error={message:e.message||"Video local lỗi"}}})();
  return j;
}
function staticFile(req,res,u){
  let rel=decodeURIComponent(u.pathname);if(rel==="/")rel="/OWNER_DEMO_GIA_MOI.html";
  const p=path.normalize(path.join(__dirname,rel));if(!p.startsWith(__dirname)){res.writeHead(403);return res.end("Forbidden")}
  fs.readFile(p,(e,d)=>{if(e){res.writeHead(404);return res.end("Not found")}
    const ext=path.extname(p).toLowerCase(),ct={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml"}[ext]||"application/octet-stream";
    res.writeHead(200,{"Content-Type":ct,"Cache-Control":"no-cache"});res.end(d)
  })
}


let modelInstallJob={status:"idle",model:"",message:"",startedAt:0};
function cleanInstallOutput(s){return String(s||"").replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g,"").replace(/\r/g,"\n").split("\n").map(x=>x.trim()).filter(Boolean).slice(-3).join(" • ").slice(-500)}
function startModelInstall(model){
  const m=String(model||"").trim();
  if(!/^[A-Za-z0-9._:-]{1,80}$/.test(m))throw new Error("Tên model không hợp lệ.");
  if(modelInstallJob.status==="running")throw new Error(`Đang tải ${modelInstallJob.model}.`);
  modelInstallJob={status:"running",model:m,message:"Đang kết nối Ollama...",startedAt:Date.now()};
  let child;
  try{child=spawn("ollama",["pull",m],{cwd:__dirname})}catch(e){modelInstallJob={...modelInstallJob,status:"error",message:e.message};return modelInstallJob}
  const onData=d=>{const t=cleanInstallOutput(d);if(t)modelInstallJob.message=t};
  child.stdout?.on("data",onData);child.stderr?.on("data",onData);
  child.on("error",e=>{modelInstallJob={...modelInstallJob,status:"error",message:e.message||"Không chạy được Ollama."}});
  child.on("close",code=>{
    if(code===0){
      const picked=profileAfterInstall(m);
      config=normalizeConfig({model:m,profile:picked});
      saveConfig();
      modelInstallJob={...modelInstallJob,status:"done",message:`Cài xong. Nova chọn chế độ ${CHAT_PROFILES[picked]?.label||picked}.`};
    }
    else if(modelInstallJob.status==="running")modelInstallJob={...modelInstallJob,status:"error",message:modelInstallJob.message||`ollama pull thoát với mã ${code}`};
  });
  return modelInstallJob;
}

http.createServer(async(req,res)=>{
  const u=new URL(req.url,`http://${HOST}:${PORT}`);
  try{
    if(u.pathname==="/api/tts/voices"){
      const macVoices=parseMacVoices();
      return json(res,200,{
        available:edgeTtsStatus().ready||piperStatus().ready||macSayAvailable(),
        edge:edgeTtsStatus(),
        piper:piperStatus(),
        mac:{available:macSayAvailable(),voices:macVoices,hasVietnamese:macVoices.some(v=>/^vi[-_]/i.test(v.lang))}
      });
    }

    if(u.pathname==="/api/tts/speak"&&req.method==="POST"){
      const b=await body(req,300_000);
      const engine=String(b.engine||"auto");
      const lang=String(b.lang||"");
      const text=String(b.text||"");

      const isVietnamese=
        /^vi\b/i.test(lang) ||
        /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(text);

      const es=edgeTtsStatus();
      const ps=piperStatus();

      // AUTO: natural Microsoft Vietnamese Neural first. Piper is NEVER auto-selected anymore.
      if((engine==="auto"||engine==="edge")&&isVietnamese&&es.ready){
        try{
          const played=await speakEdgeVietnamese(text,b.rate,b.voicePreset);
          return json(res,200,{ok:true,engine:"edge",voice:played.voice,voicePreset:String(b.voicePreset||"nova"),ratePct:played.ratePct,pitchHz:played.pitchHz});
        }catch(e){
          if(engine==="edge")return json(res,502,{error:e.message||"Microsoft Neural TTS lỗi.",engine:"browser"});
          // Auto mode falls through to a REAL Vietnamese macOS voice if Neural is temporarily offline.
        }
      }

      if(engine==="edge"&&!es.ready){
        return json(res,409,{
          error:"Chưa cài Microsoft Vietnamese Neural. Chạy CAI_GIONG_VIET_TU_NHIEN_MAC.command.",
          engine:"browser"
        });
      }

      if(engine==="piper"&&isVietnamese&&ps.ready){
        await speakPiperVietnamese(text,b.rate,b.voicePreset,b.pitch);
        return json(res,200,{ok:true,engine:"piper",model:ps.modelName,voicePreset:String(b.voicePreset||"nova"),pitch:presetPitch(b.voicePreset,b.pitch)});
      }

      if(engine==="piper"&&!ps.ready){
        return json(res,409,{
          error:"Chưa cài Piper offline.",
          engine:"browser"
        });
      }

      if(engine!=="browser"&&macSayAvailable()){
        const chosen=chooseMacVoice(b.voice,text,b.voicePreset,lang);
        if(chosen || !isVietnamese){
          await speakMacLocal(text,b.voice,b.rate,b.voicePreset,b.pitch,lang);
          return json(res,200,{ok:true,engine:"mac",voice:chosen,voicePreset:String(b.voicePreset||"nova")});
        }
      }

      return json(res,409,{
        error:"Không có local TTS phù hợp; Nova sẽ dùng giọng trình duyệt.",
        engine:"browser"
      });
    }

    if(u.pathname==="/api/tts/stop"&&req.method==="POST"){
      stopAllLocalSpeech();
      return json(res,200,{ok:true});
    }
    if(u.pathname==="/api/local/status")return json(res,200,await status());
    if(u.pathname==="/api/local/max-intelligence"&&req.method==="POST"){
      config=normalizeConfig({model:"auto",profile:"genius"});
      saveConfig();
      const st=await status();
      return json(res,200,{ok:true,model:config.model,profile:config.profile,profileLabel:chatProfile().label,bestModel:st.ollama?.bestModel||""});
    }
    if(u.pathname==="/api/local/recommended-model"&&req.method==="GET"){
      const st=await ollamaStatus();
      const next=nextRecommendedInstall(st.models||[]);
      return json(res,200,{next,bestInstalled:st.bestModel||bestInstalledModel(st.models||[]),models:RECOMMENDED_MODELS});
    }
    if(u.pathname==="/api/local/model-install"&&req.method==="POST"){
      const b=await body(req,100_000);
      return json(res,202,startModelInstall(b.model||"qwen3:8b"));
    }
    if(u.pathname==="/api/local/model-install/status")return json(res,200,modelInstallJob);
    if(u.pathname==="/api/local/config"&&req.method==="POST"){
      const b=await body(req),m=String(b.model||"").trim(),profile=String(b.profile||config.profile||"balanced");
      if(!m||m.length>120)return json(res,400,{error:"Tên model không hợp lệ."});
      if(!Object.hasOwn(CHAT_PROFILES,profile))return json(res,400,{error:"Chế độ AI không hợp lệ."});
      config=normalizeConfig({model:m,profile});saveConfig();
      return json(res,200,{ok:true,model:config.model,profile:config.profile,profileLabel:chatProfile().label});
    }
    if(u.pathname==="/api/chat"&&req.method==="POST")return json(res,200,await chatLocal(await body(req)));
    if(u.pathname==="/api/media/image"&&req.method==="POST")return json(res,200,await createImage(await body(req)));
    if(u.pathname==="/api/local/comfy-file"){const r=await comfyView(u.searchParams);if(!r.ok)return json(res,r.status,{error:"Không lấy được ảnh."});res.writeHead(200,{"Content-Type":r.headers.get("content-type")||"image/png","Cache-Control":"private,max-age=300"});return res.end(Buffer.from(await r.arrayBuffer()))}
    if(u.pathname==="/api/media/video"&&req.method==="POST"){const j=startVideo(await body(req));return json(res,200,{id:j.id,status:j.status,progress:j.progress})}
    if(u.pathname==="/api/media/video-status"){
      const j=jobs.get(String(u.searchParams.get("id")||""));
      if(!j)return json(res,404,{error:"Không tìm thấy video job."});
      return json(res,200,{
        id:j.id,
        status:j.status,
        progress:j.progress,
        error:j.error,
        libraryId:j.libraryId||null,
        url:j.libraryUrl||null
      });
    }
    if(u.pathname==="/api/media/video-content"){const j=jobs.get(String(u.searchParams.get("id")||""));if(!j?.file||!fs.existsSync(j.file))return json(res,404,{error:"Video chưa sẵn sàng."});const ext=path.extname(j.file).toLowerCase(),ct=ext===".gif"?"image/gif":ext===".webm"?"video/webm":"video/mp4";res.writeHead(200,{"Content-Type":ct});return fs.createReadStream(j.file).pipe(res)}

    if(u.pathname==="/api/library/list"){
      const type=String(u.searchParams.get("type")||"all");
      let items=readLibrary();
      if(type==="image"||type==="video")items=items.filter(x=>x.type===type);
      items.sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
      return json(res,200,{items});
    }

    if(u.pathname==="/api/library/file"){
      const id=String(u.searchParams.get("id")||"");
      const item=libraryItem(id);
      if(!item)return json(res,404,{error:"Không tìm thấy mục thư viện."});

      const resolved=path.resolve(String(item.path||""));
      const base=path.resolve(LIBRARY_DIR)+path.sep;
      if(!resolved.startsWith(base)||!fs.existsSync(resolved)){
        return json(res,404,{error:"File thư viện không còn tồn tại."});
      }

      res.writeHead(200,{
        "Content-Type":libraryMime(resolved),
        "Content-Disposition":`inline; filename="${String(item.fileName||"nova-media").replaceAll('"',"")}"`,
        "Cache-Control":"private,max-age=3600"
      });
      return fs.createReadStream(resolved).pipe(res);
    }

    if(u.pathname==="/api/library/delete"&&req.method==="POST"){
      const b=await body(req,100_000);
      const ok=deleteLibraryItem(String(b.id||""));
      return json(res,ok?200:404,ok?{ok:true}:{error:"Không tìm thấy mục thư viện."});
    }

    return staticFile(req,res,u);
  }catch(e){return json(res,500,{error:e.message||"Nova Local AI server lỗi."})}
}).listen(PORT,HOST,()=>{
  console.log(` Nova Local AI: http://${HOST}:${PORT}/OWNER_DEMO_GIA_MOI.html`);
  console.log(` Ollama: ${OLLAMA}`);
  console.log(` ComfyUI: ${COMFY}`);
  console.log(" OpenAI API: KHÔNG DÙNG");
});
