

function publicCurrentConversation(){
  if(typeof state!=="undefined" && state.chats){
    if(state.currentChatId && state.chats[state.currentChatId])return state.chats[state.currentChatId];
    if(state.current && state.chats[state.current])return state.chats[state.current];
  }
  if(typeof chats!=="undefined" && typeof current!=="undefined")return chats[current]||null;
  return null;
}
function publicSafeFileName(name){
  return String(name||"Nova Chat").replace(/[\\/:*?"<>|]+/g,"-").replace(/\s+/g," ").trim().slice(0,80)||"Nova Chat";
}
function publicChatTitle(chat){
  return String(chat?.title||"Nova Chat").trim()||"Nova Chat";
}
function publicMessages(chat){
  const arr=chat?.messages||[];
  return Array.isArray(arr)?arr:[];
}
function publicMessageText(m){
  return String(m?.text ?? m?.content ?? "").trim();
}
function publicPlainText(chat=publicCurrentConversation()){
  const title=publicChatTitle(chat);
  const lines=[title,"=".repeat(Math.min(60,title.length||9)),""];
  for(const m of publicMessages(chat)){
    lines.push(`${m.role==="assistant"?"Nova":"Bạn"}: ${publicMessageText(m)}`,"");
  }
  return lines.join("\n").trim()+"\n";
}
function publicMarkdown(chat=publicCurrentConversation()){
  const lines=[`# ${publicChatTitle(chat)}`,""];
  for(const m of publicMessages(chat)){
    lines.push(`## ${m.role==="assistant"?"🤖 Nova":"👤 Bạn"}`,"",publicMessageText(m),"");
  }
  lines.push("---","","*Được xuất từ Nova Chat.*");
  return lines.join("\n");
}
function publicJson(chat=publicCurrentConversation()){
  return JSON.stringify({
    app:"Nova Chat",
    exportedAt:new Date().toISOString(),
    title:publicChatTitle(chat),
    messages:publicMessages(chat).map(m=>({role:m.role,text:publicMessageText(m)}))
  },null,2);
}
function publicEscapeHtml(v){
  return String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;");
}
function publicConversationHtml(chat=publicCurrentConversation()){
  const title=publicChatTitle(chat);
  const rows=publicMessages(chat).map(m=>{
    const a=m.role==="assistant";
    return `<article class="msg ${a?"assistant":"user"}"><div class="who">${a?"🤖 Nova":"👤 Bạn"}</div><div>${publicEscapeHtml(publicMessageText(m)).replaceAll("\n","<br>")}</div></article>`;
  }).join("");
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${publicEscapeHtml(title)}</title><style>body{margin:0;background:#f7f7f8;color:#111827;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}main{max-width:820px;margin:auto;padding:28px 18px}.head,.msg{background:#fff;border:1px solid #e5e7eb;border-radius:16px;padding:15px;margin:10px 0}.msg.user{margin-left:10%;background:#f3f4f6}.msg.assistant{margin-right:10%}.who{font-size:11px;font-weight:900;margin-bottom:8px}h1{margin:0;font-size:24px}.meta{font-size:11px;color:#6b7280;margin-top:6px}.msg{line-height:1.55}</style></head><body><main><div class="head"><h1>${publicEscapeHtml(title)}</h1><div class="meta">Bản chia sẻ từ Nova Chat • ${publicEscapeHtml(new Date().toLocaleString("vi-VN"))}</div></div>${rows}</main></body></html>`;
}
function publicDownload(content,name,type){
  const blob=new Blob([content],{type});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function publicExportConversation(format){
  const chat=publicCurrentConversation();
  const base=publicSafeFileName(publicChatTitle(chat));
  if(format==="txt")publicDownload(publicPlainText(chat),`${base}.txt`,"text/plain;charset=utf-8");
  else if(format==="md")publicDownload(publicMarkdown(chat),`${base}.md`,"text/markdown;charset=utf-8");
  else if(format==="json")publicDownload(publicJson(chat),`${base}.json`,"application/json;charset=utf-8");
  else publicDownload(publicConversationHtml(chat),`${base}.html`,"text/html;charset=utf-8");
}
function openPublicSaveConversation(){
  document.querySelectorAll("#backdrop > .modal").forEach(m=>m.classList.add("hidden"));
  $("#publicSaveConversationModal").classList.remove("hidden");
  $("#backdrop").classList.remove("hidden");
}
function closePublicSaveConversation(){
  $("#publicSaveConversationModal").classList.add("hidden");
  $("#backdrop").classList.add("hidden");
}
function openPublicShareConversation(){
  $("#publicSharePreview").textContent=publicPlainText().slice(0,5000);
  document.querySelectorAll("#backdrop > .modal").forEach(m=>m.classList.add("hidden"));
  $("#publicShareConversationModal").classList.remove("hidden");
  $("#backdrop").classList.remove("hidden");
}
function closePublicShareConversation(){
  $("#publicShareConversationModal").classList.add("hidden");
  $("#backdrop").classList.add("hidden");
}
async function publicCopyCurrentConversation(){
  const text=publicPlainText();
  try{await navigator.clipboard.writeText(text);}
  catch{
    const ta=document.createElement("textarea");ta.value=text;document.body.append(ta);ta.select();document.execCommand("copy");ta.remove();
  }
  showToast?.("📋 Đã sao chép cuộc trò chuyện.");
}
async function publicNativeShareConversation(){
  const chat=publicCurrentConversation();
  if(navigator.share){
    try{
      await navigator.share({title:`Nova Chat — ${publicChatTitle(chat)}`,text:publicPlainText(chat)});
      return;
    }catch(e){
      if(e?.name==="AbortError")return;
    }
  }
  await publicCopyCurrentConversation();
}


const PUBLIC_VOICE_PRESETS=[
  {id:"nova",name:"🤖 Nova",desc:"Cân bằng, rõ ràng",rate:.94,pitch:1.00,slot:0,names:["Linh","Mai","Siri","Samantha"]},
  {id:"luna",name:"🌙 Luna",desc:"Mềm mại, nhẹ nhàng",rate:.84,pitch:1.11,slot:1,names:["Mai","Linh","Siri","Victoria"]},
  {id:"aria",name:"🎵 Aria",desc:"Sáng, thân thiện",rate:.97,pitch:1.16,slot:2,names:["Linh","Mai","Samantha","Tessa"]},
  {id:"kai",name:"⚡ Kai",desc:"Nhanh, năng động",rate:1.09,pitch:1.03,slot:3,names:["Linh","Mai","Daniel","Alex"]},
  {id:"sol",name:"☀️ Sol",desc:"Ấm áp, tự tin",rate:.92,pitch:.93,slot:4,names:["Mai","Linh","Alex","Daniel"]},
  {id:"yuki",name:"❄️ Yuki",desc:"Nhẹ, trẻ trung",rate:.95,pitch:1.18,slot:5,names:["Linh","Mai","Kyoko","Samantha"]},
  {id:"ivy",name:"🌿 Ivy",desc:"Êm, chậm, dễ nghe",rate:.80,pitch:1.04,slot:6,names:["Mai","Linh","Fiona","Moira"]},
  {id:"rex",name:"🦖 Rex",desc:"Trầm, mạnh mẽ",rate:.87,pitch:.84,slot:7,names:["Linh","Mai","Daniel","Alex"]},
  {id:"mira",name:"✨ Mira",desc:"Trong trẻo, vui vẻ",rate:1.01,pitch:1.14,slot:8,names:["Mai","Linh","Samantha","Victoria"]},
  {id:"leo",name:"🦁 Leo",desc:"Bình tĩnh, chắc chắn",rate:.84,pitch:.89,slot:9,names:["Linh","Mai","Alex","Daniel"]}
];
let publicVoicePreset=localStorage.getItem("nova_public_voice_preset")||"nova";
let publicVoiceCache=[];
let publicVoicePromise=null;

function getPublicVoicePreset(){
  return PUBLIC_VOICE_PRESETS.find(v=>v.id===publicVoicePreset)||PUBLIC_VOICE_PRESETS[0];
}
function renderPublicVoicePresets(){
  document.querySelectorAll("[data-public-voice]").forEach(btn=>{
    btn.classList.toggle("active",btn.dataset.publicVoice===publicVoicePreset);
  });
}
function publicRefreshVoices(){
  if(!("speechSynthesis" in window))return [];
  publicVoiceCache=[...speechSynthesis.getVoices()];
  return publicVoiceCache;
}
function publicEnsureVoices(timeout=1400){
  if(!("speechSynthesis" in window))return Promise.resolve([]);
  if(publicRefreshVoices().length)return Promise.resolve(publicVoiceCache);
  if(publicVoicePromise)return publicVoicePromise;
  publicVoicePromise=new Promise(resolve=>{
    let done=false;
    const finish=()=>{if(done)return;done=true;publicRefreshVoices();publicVoicePromise=null;resolve(publicVoiceCache)};
    const changed=()=>{if(publicRefreshVoices().length){try{speechSynthesis.removeEventListener("voiceschanged",changed)}catch{};finish()}};
    try{speechSynthesis.addEventListener("voiceschanged",changed)}catch{}
    speechSynthesis.getVoices();
    setTimeout(finish,timeout);
  });
  return publicVoicePromise;
}
function publicVoiceScore(v,lang="vi-VN"){
  const n=String(v?.name||"").toLowerCase(),l=String(v?.lang||"").toLowerCase(),t=lang.toLowerCase();
  let s=l===t?120:(l.startsWith(t.slice(0,2))?95:0);
  if(v?.localService)s+=24;
  if(/premium|enhanced|natural|neural|siri/.test(n))s+=40;
  if(/linh|mai/.test(n))s+=32;
  if(/compact|novelty|zarvox|whisper/.test(n))s-=90;
  return s;
}
function publicVoiceCandidate(p,text="Xin chào"){
  if(!("speechSynthesis" in window))return null;
  const lang=detectLang(text)==="vi"?"vi-VN":"en-US";
  const all=(publicVoiceCache.length?publicVoiceCache:publicRefreshVoices());
  let compatible=all.filter(v=>String(v.lang||"").toLowerCase()===lang.toLowerCase());
  if(!compatible.length)compatible=all.filter(v=>String(v.lang||"").toLowerCase().startsWith(lang.slice(0,2).toLowerCase()));
  compatible.sort((x,y)=>publicVoiceScore(y,lang)-publicVoiceScore(x,lang));
  if(compatible.length>1)return compatible[(p.slot||0)%compatible.length];
  for(const candidate of (p.names||[])){
    const v=compatible.find(x=>String(x.name||"").toLowerCase().includes(candidate.toLowerCase()));
    if(v)return v;
  }
  return compatible[(p.slot||0)%Math.max(1,compatible.length)] || all[(p.slot||0)%Math.max(1,all.length)] || null;
}
async function publicSpeakPreset(text){
  if(!("speechSynthesis" in window))return;
  await publicEnsureVoices();
  speechSynthesis.cancel();
  const p=getPublicVoicePreset();
  const u=new SpeechSynthesisUtterance(text);
  const v=publicVoiceCandidate(p,text);
  if(v){u.voice=v;u.lang=v.lang||"vi-VN"}else u.lang=detectLang(text)==="vi"?"vi-VN":"en-US";
  u.rate=Math.max(.78,Math.min(1.10,p.rate));
  u.pitch=Math.max(.84,Math.min(1.18,p.pitch));
  speechSynthesis.speak(u);
}
function openPublicVoicePreset(){
  document.querySelectorAll("#backdrop > .modal").forEach(m=>m.classList.add("hidden"));
  $("#publicVoicePresetModal").classList.remove("hidden");
  $("#backdrop").classList.remove("hidden");
  renderPublicVoicePresets();
  publicEnsureVoices();
}
function closePublicVoicePreset(){
  $("#publicVoicePresetModal").classList.add("hidden");
  $("#backdrop").classList.add("hidden");
}

const PUBLIC_PERSONAL_KEY="nova_public_personalization_v1";
const PUBLIC_PERSONAL_DEFAULT={
  name:"",
  about:"",
  instructions:"",
  personality:"friendly",
  length:"medium",
  language:"auto",
  font:"default",
  fontWeight:"400",
  textColor:"",
  memory:true
};
let publicPersonalization={...PUBLIC_PERSONAL_DEFAULT};


const PUBLIC_FONT_MAP={
  default:'-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
  rounded:'"Arial Rounded MT Bold","Trebuchet MS",sans-serif',
  modern:'Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
  classic:'Georgia,"Times New Roman",serif',
  mono:'ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace'
};
function publicValidHexColor(value){
  return /^#[0-9a-f]{6}$/i.test(String(value||""));
}
function applyPublicTypography(p=publicPersonalization){
  document.documentElement.style.setProperty(
    "--nova-font-family",
    PUBLIC_FONT_MAP[p.font]||PUBLIC_FONT_MAP.default
  );
  document.documentElement.style.setProperty(
    "--nova-font-weight",
    ["400","500","700"].includes(String(p.fontWeight))?String(p.fontWeight):"400"
  );

  if(publicValidHexColor(p.textColor)){
    document.documentElement.style.setProperty("--nova-personal-text",p.textColor);
    document.documentElement.classList.add("nova-custom-text");
  }else{
    document.documentElement.style.removeProperty("--nova-personal-text");
    document.documentElement.classList.remove("nova-custom-text");
  }
}
function updatePublicFontPreview(){
  const box=$("#publicFontPreviewBox");
  if(!box)return;
  const font=$("#publicPersonalFont")?.value||"default";
  const weight=$("#publicPersonalFontWeight")?.value||"400";
  const color=$("#publicPersonalTextColorHex")?.value||"";
  box.style.fontFamily=PUBLIC_FONT_MAP[font]||PUBLIC_FONT_MAP.default;
  box.style.fontWeight=weight;
  box.style.color=publicValidHexColor(color)?color:"var(--text)";
}

function loadPublicPersonalization(){
  try{
    const stored=JSON.parse(localStorage.getItem(PUBLIC_PERSONAL_KEY)||"null");
    publicPersonalization=stored?{...PUBLIC_PERSONAL_DEFAULT,...stored}:{...PUBLIC_PERSONAL_DEFAULT};
  }catch{
    publicPersonalization={...PUBLIC_PERSONAL_DEFAULT};
  }
  applyPublicTypography(publicPersonalization);
}
function fillPublicPersonalization(){
  loadPublicPersonalization();
  $("#publicPersonalName").value=publicPersonalization.name||"";
  $("#publicPersonalAbout").value=publicPersonalization.about||"";
  $("#publicPersonalInstructions").value=publicPersonalization.instructions||"";
  $("#publicPersonalPersonality").value=publicPersonalization.personality||"friendly";
  $("#publicPersonalLength").value=publicPersonalization.length||"medium";
  $("#publicPersonalLanguage").value=publicPersonalization.language||"auto";
  $("#publicPersonalFont").value=publicPersonalization.font||"default";
  $("#publicPersonalFontWeight").value=publicPersonalization.fontWeight||"400";
  const c=publicValidHexColor(publicPersonalization.textColor)?publicPersonalization.textColor:"#111827";
  $("#publicPersonalTextColor").value=c;
  $("#publicPersonalTextColorHex").value=publicValidHexColor(publicPersonalization.textColor)?publicPersonalization.textColor:"";
  $("#publicPersonalMemory").checked=publicPersonalization.memory!==false;
  updatePublicFontPreview();
}
function savePublicPersonalization(){
  publicPersonalization={
    name:$("#publicPersonalName").value.trim().slice(0,60),
    about:$("#publicPersonalAbout").value.trim().slice(0,1500),
    instructions:$("#publicPersonalInstructions").value.trim().slice(0,1500),
    personality:$("#publicPersonalPersonality").value,
    length:$("#publicPersonalLength").value,
    language:$("#publicPersonalLanguage").value,
    font:$("#publicPersonalFont").value,
    fontWeight:$("#publicPersonalFontWeight").value,
    textColor:publicValidHexColor($("#publicPersonalTextColorHex").value)?$("#publicPersonalTextColorHex").value:"",
    memory:$("#publicPersonalMemory").checked
  };
  if(publicPersonalization.memory){
    localStorage.setItem(PUBLIC_PERSONAL_KEY,JSON.stringify(publicPersonalization));
  }else{
    localStorage.removeItem(PUBLIC_PERSONAL_KEY);
  }
  applyPublicTypography(publicPersonalization);
}
function openPublicPersonalize(){
  document.querySelectorAll("#backdrop > .modal").forEach(m=>m.classList.add("hidden"));
  $("#publicPersonalizeModal").classList.remove("hidden");
  $("#backdrop").classList.remove("hidden");
  fillPublicPersonalization();
}
function closePublicPersonalize(){
  $("#publicPersonalizeModal").classList.add("hidden");
  $("#backdrop").classList.add("hidden");
}


import { initializeApp } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, signOut, sendEmailVerification, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import {
  getFirestore, collection, doc, setDoc, deleteDoc, getDocs, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const PLAN_META = {
  free:{label:"FREE",model:"Nova Lite",maxFiles:1,web:false},
  go:{label:"GO",model:"Nova Fast",maxFiles:3,web:false},
  vip:{label:"VIP",model:"Nova Smart",maxFiles:5,web:true},
  pro:{label:"PRO",model:"Nova Max",maxFiles:8,web:true}
};


const PUBLIC_PROJECTS_KEY="nova_public_projects_v1";
const PUBLIC_ACTIVE_PROJECT_KEY="nova_public_active_project_v1";
const PUBLIC_MEDIA_LIBRARY_KEY="nova_public_media_library_v1";

let publicProjects=JSON.parse(localStorage.getItem(PUBLIC_PROJECTS_KEY)||"{}");
let publicActiveProject=localStorage.getItem(PUBLIC_ACTIVE_PROJECT_KEY)||"";
let publicMediaLibrary=JSON.parse(localStorage.getItem(PUBLIC_MEDIA_LIBRARY_KEY)||"[]");
let publicLibraryTab="all";

function publicProjectId(){return "p_"+Date.now()+"_"+Math.random().toString(36).slice(2,7)}
function savePublicProjects(){
  localStorage.setItem(PUBLIC_PROJECTS_KEY,JSON.stringify(publicProjects));
  localStorage.setItem(PUBLIC_ACTIVE_PROJECT_KEY,publicActiveProject||"");
}
function publicProjectById(id){return publicProjects[id]||null}
function publicProjectCount(id){return Object.values(state.chats||{}).filter(c=>c.projectId===id).length}
function publicProjectPersonalization(){
  const c=state.current?state.chats[state.current]:null;
  const p=c?.projectId?publicProjectById(c.projectId):null;
  return {
    ...publicPersonalization,
    projectName:p?.name||"",
    projectInstructions:p?.instructions||""
  };
}
function rememberPublicMedia(item){
  if(!item?.url)return;
  const id=item.id||("media_"+Date.now()+"_"+Math.random().toString(36).slice(2,7));
  publicMediaLibrary=[
    {...item,id,createdAt:item.createdAt||Date.now()},
    ...publicMediaLibrary.filter(x=>x.id!==id)
  ].slice(0,1000);
  localStorage.setItem(PUBLIC_MEDIA_LIBRARY_KEY,JSON.stringify(publicMediaLibrary));
}
function removePublicMedia(id){
  publicMediaLibrary=publicMediaLibrary.filter(x=>x.id!==id);
  localStorage.setItem(PUBLIC_MEDIA_LIBRARY_KEY,JSON.stringify(publicMediaLibrary));
  renderPublicLibrary();
}

const state = {
  auth:null, db:null, user:null, profile:null, chats:{}, current:"",
  attachments:[], busy:false, authMode:"login", menuChatId:null,
  voiceChat:{active:false,paused:false,processing:false,recognition:null},
  characterId: localStorage.getItem("nova_character_id") || "nova",
  settings: JSON.parse(localStorage.getItem("nova_secure_settings") || '{"theme":"system","enterToSend":true,"autoSpeak":false}')
};

const el = {
  sidebar:$("#sidebar"), history:$("#history"), chat:$("#chat"), welcome:$("#welcome"),
  prompt:$("#prompt"), send:$("#sendBtn"), tray:$("#attachmentTray"), fileInput:$("#fileInput"), imageInput:$("#imageInput"),
  planBadge:$("#planBadge"), accountPlan:$("#accountPlan"), modelLine:$("#modelLine"),
  usage:$("#usageText"), web:$("#webToggle"), webWrap:$("#webWrap"),
  backdrop:$("#backdrop"), authModal:$("#authModal"), plansModal:$("#plansModal"),
  accountModal:$("#accountModal"), settingsModal:$("#settingsModal"), characterModal:$("#characterModal"), mediaModal:$("#mediaModal"), voiceChatModal:$("#voiceChatModal"), deleteChatModal:$("#deleteChatModal"), toast:$("#toast")
};

function uid(){ return state.user?.uid || ""; }
function makeChatId(){ return "c_"+Date.now()+"_"+Math.random().toString(36).slice(2,7); }
function showToast(t){ el.toast.textContent=t; el.toast.classList.add("show"); setTimeout(()=>el.toast.classList.remove("show"),1800); }
function escapeHTML(s=""){ return s.replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m])); }

const CHARACTERS = [{"id": "nova", "name": "Nova", "role": "Nova Commander", "icon": "⚡", "bg1": "#6d5dfc", "bg2": "#a78bfa", "hair": "#0f172a", "hair2": "#111827", "outfit": "#4f46e5", "gender": "male"}, {"id": "luna", "name": "Luna", "role": "Moon Princess", "icon": "🌙", "bg1": "#7c3aed", "bg2": "#c084fc", "hair": "#251244", "hair2": "#3b0764", "outfit": "#8b5cf6", "gender": "female"}, {"id": "aria", "name": "Aria", "role": "Star Singer", "icon": "✨", "bg1": "#ec4899", "bg2": "#f9a8d4", "hair": "#4a1631", "hair2": "#831843", "outfit": "#db2777", "gender": "female"}, {"id": "kai", "name": "Kai", "role": "Ocean Warrior", "icon": "🌊", "bg1": "#0891b2", "bg2": "#67e8f9", "hair": "#083344", "hair2": "#164e63", "outfit": "#06b6d4", "gender": "male"}, {"id": "sol", "name": "Sol", "role": "Solar Guardian", "icon": "☀️", "bg1": "#f59e0b", "bg2": "#fde68a", "hair": "#451a03", "hair2": "#78350f", "outfit": "#f97316", "gender": "male"}, {"id": "yuki", "name": "Yuki", "role": "Ice Mage", "icon": "❄️", "bg1": "#38bdf8", "bg2": "#bae6fd", "hair": "#0c4a6e", "hair2": "#075985", "outfit": "#0ea5e9", "gender": "female"}, {"id": "ivy", "name": "Ivy", "role": "Forest Elf", "icon": "🌿", "bg1": "#16a34a", "bg2": "#86efac", "hair": "#14532d", "hair2": "#166534", "outfit": "#22c55e", "gender": "female"}, {"id": "rex", "name": "Rex", "role": "Cyber Fighter", "icon": "🔥", "bg1": "#ef4444", "bg2": "#fca5a5", "hair": "#450a0a", "hair2": "#7f1d1d", "outfit": "#dc2626", "gender": "male"}, {"id": "mira", "name": "Mira", "role": "Crystal Mage", "icon": "💎", "bg1": "#14b8a6", "bg2": "#99f6e4", "hair": "#134e4a", "hair2": "#115e59", "outfit": "#0d9488", "gender": "female"}, {"id": "leo", "name": "Leo", "role": "Sky Captain", "icon": "🛩️", "bg1": "#f97316", "bg2": "#fdba74", "hair": "#431407", "hair2": "#7c2d12", "outfit": "#ea580c", "gender": "male"}, {"id": "zoe", "name": "Zoe", "role": "Tech Star", "icon": "💖", "bg1": "#e11d48", "bg2": "#fda4af", "hair": "#4c0519", "hair2": "#881337", "outfit": "#f43f5e", "gender": "female"}, {"id": "axel", "name": "Axel", "role": "Shadow Ninja", "icon": "🥷", "bg1": "#64748b", "bg2": "#cbd5e1", "hair": "#0f172a", "hair2": "#1e293b", "outfit": "#475569", "gender": "male"}, {"id": "sky", "name": "Sky", "role": "Cloud Hero", "icon": "☁️", "bg1": "#3b82f6", "bg2": "#bfdbfe", "hair": "#172554", "hair2": "#1e3a8a", "outfit": "#60a5fa", "gender": "male"}, {"id": "nox", "name": "Nox", "role": "Night Knight", "icon": "🌌", "bg1": "#4338ca", "bg2": "#a5b4fc", "hair": "#111827", "hair2": "#312e81", "outfit": "#6366f1", "gender": "male"}, {"id": "lumi", "name": "Lumi", "role": "Golden Star", "icon": "⭐", "bg1": "#eab308", "bg2": "#fef08a", "hair": "#422006", "hair2": "#713f12", "outfit": "#facc15", "gender": "female"}, {"id": "aurora", "name": "Aurora", "role": "Celestial Queen", "icon": "👑", "bg1": "#0ea5e9", "bg2": "#c4b5fd", "hair": "#f5f3ff", "hair2": "#6366f1", "outfit": "#2563eb", "minPlan": "go", "tier": "GO", "premium": true, "gender": "female"}, {"id": "seraphina", "name": "Seraphina", "role": "Crystal Empress", "icon": "💎", "bg1": "#7e22ce", "bg2": "#f0abfc", "hair": "#fff1f2", "hair2": "#be185d", "outfit": "#a21caf", "minPlan": "vip", "tier": "VIP", "premium": true, "gender": "female"}, {"id": "orion", "name": "Orion", "role": "Galaxy Commander", "icon": "🌌", "bg1": "#111827", "bg2": "#6366f1", "hair": "#e0e7ff", "hair2": "#312e81", "outfit": "#4338ca", "minPlan": "vip", "tier": "VIP", "premium": true, "gender": "male"}, {"id": "elysium", "name": "Elysium", "role": "Legendary King", "icon": "🌟", "bg1": "#111827", "bg2": "#f59e0b", "hair": "#fff7ed", "hair2": "#b45309", "outfit": "#d97706", "minPlan": "pro", "tier": "PRO", "premium": true, "legendary": true, "gender": "male"}, {"id": "celestia", "name": "Celestia", "role": "Supreme Star Queen", "icon": "✨", "bg1": "#3b0764", "bg2": "#f472b6", "hair": "#fdf4ff", "hair2": "#7e22ce", "outfit": "#c026d3", "minPlan": "pro", "tier": "PRO", "premium": true, "legendary": true, "gender": "female"}];
function characterById(id){return CHARACTERS.find(c=>c.id===id)||CHARACTERS[0];}
const CHARACTER_PLAN_RANK={free:0,go:1,vip:2,pro:3};
function currentCharacterPlan(){
  if(state.profile?.isOwner)return "pro";
  return String(state.profile?.plan||"free").toLowerCase();
}
function canUseCharacter(c){
  if(!c.minPlan)return true;
  return (CHARACTER_PLAN_RANK[currentCharacterPlan()]||0)>=(CHARACTER_PLAN_RANK[c.minPlan]||99);
}
function characterLockText(c){
  return c.minPlan?`🔒 Cần ${c.tier}`:"";
}

function characterSvg(c){
  const male=c.gender==="male";
  const hairMain=male
    ?`<path d="M45 68c2-31 19-45 39-45 22 0 37 14 35 43-11-13-24-20-41-21-11 9-21 16-33 23z" fill="url(#hair)"/>
       <path d="M48 62c10-16 25-26 43-28-9 8-13 15-15 23 12-8 23-10 35-7-5 4-10 9-14 15-17-5-33-6-49-3z" fill="${c.hair2}" opacity=".9"/>`
    :`<path d="M46 70c1-35 19-48 38-48 23 0 39 16 33 52-10-6-19-18-23-28-9 14-25 23-48 24z" fill="url(#hair)"/>
       <path d="M48 70c-2 8-2 21 4 31-14-12-13-31-6-42z" fill="${c.hair2}"/>
       <path d="M112 67c4 10 3 24-3 34 13-11 14-29 6-43z" fill="${c.hair2}"/>`;

  const face=male
    ?`<path d="M55 73c3-18 14-27 25-27 14 0 25 10 27 28l-2 19c-4 15-14 24-25 24s-22-9-26-24z" fill="#f3c7a8"/>`
    :`<ellipse cx="80" cy="76" rx="34" ry="39" fill="#ffd8bd"/>`;

  const outfit=male
    ?`<path d="M33 153c5-34 22-50 47-50s42 16 47 50" fill="${c.outfit}"/>
       <path d="M58 112h44l11 40H47z" fill="white" opacity=".13"/>
       <path d="M68 104l12 12 12-12" fill="none" stroke="#fff" stroke-width="4" opacity=".45"/>`
    :`<path d="M34 152c5-33 21-49 46-49s41 16 46 49" fill="${c.outfit}"/>
       <path d="M55 123h50l8 29H47z" fill="white" opacity=".18"/>`;

  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="${c.bg1}"/><stop offset="1" stop-color="${c.bg2}"/>
      </linearGradient>
      <linearGradient id="hair" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="${c.hair}"/><stop offset="1" stop-color="${c.hair2}"/>
      </linearGradient>
    </defs>
    <rect width="160" height="160" rx="34" fill="url(#bg)"/>
    <circle cx="130" cy="28" r="18" fill="white" opacity=".15"/>
    <circle cx="28" cy="128" r="24" fill="white" opacity=".10"/>
    ${outfit}
    ${face}
    <ellipse cx="48" cy="78" rx="5" ry="9" fill="#f1b99b"/>
    <ellipse cx="112" cy="78" rx="5" ry="9" fill="#f1b99b"/>
    ${hairMain}
    <ellipse cx="67" cy="79" rx="${male?4:4.5}" ry="${male?4.5:5.5}" fill="#111827"/>
    <ellipse cx="94" cy="79" rx="${male?4:4.5}" ry="${male?4.5:5.5}" fill="#111827"/>
    <circle cx="68.5" cy="77.5" r="1.4" fill="white"/>
    <circle cx="95.5" cy="77.5" r="1.4" fill="white"/>
    <path d="M68 96q12 ${male?7:10} 24 0" fill="none" stroke="#b45355" stroke-width="3" stroke-linecap="round"/>
    <path d="M57 71q10-6 20-2M85 69q10-4 20 2" fill="none" stroke="${c.hair}" stroke-width="${male?4:3}" stroke-linecap="round"/>
    <circle cx="80" cy="123" r="7" fill="#fff" opacity=".85"/>
    <text x="80" y="130" text-anchor="middle" font-size="18">${c.icon}</text>
  </svg>`;
  return "data:image/svg+xml;charset=UTF-8,"+encodeURIComponent(svg);
}
function characterImg(c,cls=""){
  return `<img class="${cls}" src="${characterSvg(c)}" alt="${c.name}">`;
}

function selectedCharacter(){
  const c=characterById(state.characterId);
  return canUseCharacter(c)?c:CHARACTERS[0];
}
function applyCharacter(){
  const c=selectedCharacter();
  const avatar=$("#avatar"), profile=$("#profileAvatar");
  if(avatar){avatar.classList.add("character-avatar");avatar.innerHTML=characterImg(c);}
  if(profile){profile.classList.add("character-avatar");profile.innerHTML=characterImg(c);}
}
function renderCharacterGrid(){
  const grid=$("#characterGrid"); if(!grid)return;
  grid.innerHTML="";
  CHARACTERS.forEach(c=>{
    const unlocked=canUseCharacter(c);
    const card=document.createElement("button");
    card.className="character-card"
      +(c.id===state.characterId&&unlocked?" selected":"")
      +(unlocked?"":" locked")
      +(c.legendary?" legendary":"");
    const badge=c.minPlan?`<span class="premium-badge ${c.minPlan}">${c.tier}</span>`:"";
    const crown=c.legendary?`<span class="legendary-tag">✦ LEGENDARY ✦</span>`:"";
    const lock=unlocked?"":`<span class="character-lock">${characterLockText(c)}</span>`;
    card.innerHTML=`${badge}${crown}${characterImg(c)}<b>${c.name}</b><small>${c.icon} ${c.role}</small>${lock}`;
    card.onclick=async()=>{
      if(!unlocked){
        showToast(`${c.name} cần gói ${c.tier}.`);
        openModal("plans");
        return;
      }
      // Local avatar changes instantly. Online accounts also ask the server to validate it.
      if(state.user && !state.demo){
        try{
          const data=await authFetch("/api/character/set",{
            method:"POST",
            body:JSON.stringify({characterId:c.id})
          });
          state.profile=data.profile||state.profile;
        }catch(e){
          showToast(e.message||"Không chọn được nhân vật.");
          return;
        }
      }
      state.characterId=c.id;
      localStorage.setItem("nova_character_id",c.id);
      applyCharacter();
      renderCharacterGrid();
      render();
      showToast(`Đã chọn ${c.name} ${c.icon}`);
    };
    grid.append(card);
  });
}



function updateFirebaseModeBadge(){
  const b=$("#firebaseModeBadge");
  if(!b)return;
  if(isFirebaseEmulatorHost()){
    b.hidden=false;
    b.textContent="🔥 Firebase Emulator";
  }else{
    b.hidden=true;
  }
}

function isFirebaseEmulatorHost(){
  return location.hostname==="127.0.0.1" || location.hostname==="localhost";
}
let firebaseEmulatorsConnected=false;
function connectNovaFirebaseEmulators(){
  if(firebaseEmulatorsConnected || !isFirebaseEmulatorHost() || !state.auth || !state.db)return;
  try{
    connectAuthEmulator(state.auth,"http://127.0.0.1:9099",{disableWarnings:true});
    connectFirestoreEmulator(state.db,"127.0.0.1",8080);
    firebaseEmulatorsConnected=true;
    console.log("🔥 Nova connected to Firebase Emulators");
  }catch(e){
    console.warn("Firebase Emulator connect:",e);
  }
}

async function initFirebase(){
  try{
    const cfg = await fetch("/__/firebase/init.json",{cache:"no-store"}).then(r=>{
      if(!r.ok) throw new Error("Firebase Hosting config not found");
      return r.json();
    });
    const app = initializeApp(cfg);
    state.auth = getAuth(app);
    state.db = getFirestore(app);
    connectNovaFirebaseEmulators();
    $("#authHostingHint")?.classList.add("hidden");
    onAuthStateChanged(state.auth, handleAuth);
  }catch(e){
    console.error(e);
    $("#connectionText").textContent="Firebase chưa cấu hình";
    showToast("Hãy chạy bằng Firebase Hosting/Emulator.");
    openModal("auth");
    $("#authError").textContent="Firebase chưa được cấu hình. Hãy chạy Nova bằng Firebase Hosting hoặc Emulator.";
    $("#authHostingHint")?.classList.remove("hidden");
  }
}

function applyTheme(){
  const t=state.settings.theme||"system";
  const dark=t==="dark" || (t==="system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme=dark?"dark":"light";
  $("#themeBtn").textContent=dark?"☀":"☾";
  $("#themeSelect").value=t;
}
function saveSettings(){ localStorage.setItem("nova_secure_settings",JSON.stringify(state.settings)); }

async function handleAuth(user){
  state.user=user||null;
  state.profile=null;
  state.chats={};
  state.current="";
  state.attachments=[];
  renderTray();

  if(!user){
    $("#accountName").textContent="Đăng nhập";
    $("#accountPlan").textContent="FREE";
    applyCharacter();
    $("#modelLine").textContent="Đăng nhập để bắt đầu";
    $("#connectionText").textContent="Secure Firebase edition";
    $("#verifyBanner").classList.add("hidden");
    setPlanUI("free");
    render();
    setAuthMode("login");
    openModal("auth");
    return;
  }

  closeModals();
  $("#connectionText").textContent="Đã đăng nhập an toàn";
  $("#accountName").textContent=user.displayName || user.email?.split("@")[0] || "Nova User";
  applyCharacter();
  $("#verifyBanner").classList.toggle("hidden", user.emailVerified || user.providerData.some(p=>p.providerId==="google.com"));

  await refreshProfile();
  await loadChats();
  render();
}

async function authFetch(path, options={}){
  if(!state.user) throw new Error("Bạn chưa đăng nhập.");
  const token = await state.user.getIdToken();
  const headers = new Headers(options.headers||{});
  headers.set("Authorization","Bearer "+token);
  if(options.body && !headers.has("Content-Type")) headers.set("Content-Type","application/json");
  const r = await fetch(path,{...options,headers});
  const data = await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}

async function refreshProfile(){
  if(!state.user) return;
  try{
    state.profile=await authFetch("/api/me");
    if(state.profile?.characterId){
      state.characterId=state.profile.characterId;
      localStorage.setItem("nova_character_id",state.characterId);
    }
    setPlanUI(state.profile.plan||"free");
    updateUsageUI();
  }catch(e){
    showToast(e.message);
    setPlanUI("free");
  }
}


function updateVipTrialUI(){
  const btn=$("#vipTrialBtn"), text=$("#vipTrialText");
  if(!btn||!text)return;
  const p=state.profile||{};

  if(p.vipTrialActive){
    btn.disabled=true;
    btn.textContent="💜 VIP Trial đang hoạt động";
    const d=p.vipTrialEndsAt?new Date(p.vipTrialEndsAt):null;
    text.textContent=d?`Hết hạn ${d.toLocaleString("vi-VN")}`:"VIP Trial đang hoạt động.";
    return;
  }

  if(p.vipTrialUsed){
    btn.disabled=true;
    btn.textContent="Đã dùng thử";
    text.textContent="Tài khoản này đã dùng VIP Trial 7 ngày.";
    return;
  }

  if(["vip","pro"].includes(String(p.plan||"free").toLowerCase())){
    btn.disabled=true;
    btn.textContent="Bạn đã có gói cao hơn";
    text.textContent="VIP/Pro không cần dùng thử VIP.";
    return;
  }

  btn.disabled=false;
  btn.textContent="Dùng thử VIP miễn phí";
  text.textContent="Mỗi tài khoản chỉ được dùng thử 1 lần trong 7 ngày. Không cần nhập thẻ.";
}

async function startVipTrial(){
  if(!state.user){openModal("auth");return;}
  const btn=$("#vipTrialBtn");
  try{
    if(btn){btn.disabled=true;btn.textContent="⏳ Đang kích hoạt...";}
    const data=await authFetch("/api/trial/vip",{method:"POST",body:"{}"});
    state.profile=data.profile;
    setPlanUI(state.profile.plan||"vip");
    updateUsageUI();
    updateVipTrialUI();
    showToast("💜 VIP Trial 7 ngày đã được kích hoạt!");
  }catch(e){
    showToast(e.message||"Không kích hoạt được VIP Trial.");
    updateVipTrialUI();
  }
}

function setPlanUI(plan){
  if(!PLAN_META[plan]) plan="free";
  const m=PLAN_META[plan];
  el.planBadge.textContent=m.label; el.planBadge.className="badge "+plan;
  el.accountPlan.textContent=m.label;
  el.modelLine.textContent=state.user?`${m.model} • server-verified`:"Đăng nhập để bắt đầu";
  el.web.disabled=!m.web; el.webWrap.classList.toggle("locked",!m.web); if(!m.web)el.web.checked=false;
  $$(".plan-card").forEach(c=>c.classList.toggle("current",c.dataset.plan===plan));
  $$("[data-buy]").forEach(b=>{
    const p=b.dataset.buy;
    if(p===plan){ b.disabled=true; b.textContent="Gói hiện tại"; }
    else if(p==="free"){ b.disabled=false; b.textContent=plan==="free"?"Free":"Hủy/nâng hạ qua Billing"; }
    else { b.disabled=false; b.textContent="Chọn "+PLAN_META[p].label; }
  });

  updateVipTrialUI();
}
function updateUsageUI(){
  if(!state.profile){el.usage.textContent="Đăng nhập để xem hạn mức";return;}
  const lim=state.profile.limit, used=state.profile.usedToday||0;
  el.usage.textContent=`${used} / ${lim} tin nhắn hôm nay`;
}

async function loadChats(){
  if(!state.user||!state.db)return;
  state.chats={};
  try{
    const q=query(collection(state.db,"users",uid(),"chats"),orderBy("updatedAt","desc"));
    const snap=await getDocs(q);
    snap.forEach(d=>state.chats[d.id]={id:d.id,...d.data()});
  }catch(e){ console.error(e); showToast("Không tải được lịch sử chat"); }
  const ids=Object.keys(state.chats);
  state.current=ids[0]||"";
}
async function saveChat(chat){
  if(!state.user||!state.db||!chat)return;
  const payload={
    title:chat.title||"New chat",
    projectId:chat.projectId||"",
    messages:(chat.messages||[]).slice(-120),
    updatedAt:serverTimestamp(),
    createdAt:chat.createdAt || Date.now()
  };
  await setDoc(doc(state.db,"users",uid(),"chats",chat.id),payload,{merge:true});
}
async function removeChat(cid){
  if(state.user&&state.db) await deleteDoc(doc(state.db,"users",uid(),"chats",cid));
  delete state.chats[cid];
  if(state.current===cid) state.current=Object.keys(state.chats)[0]||"";
}

function currentChat(){
  if(!state.current || !state.chats[state.current]){
    const cid=makeChatId();
    state.current=cid;
    state.chats[cid]={id:cid,title:"New chat",messages:[],projectId:"",createdAt:Date.now(),updatedAt:Date.now()};
  }
  return state.chats[state.current];
}


function renderPublicProjectSelect(){
  const sel=$("#publicCurrentProjectSelect");
  if(!sel)return;
  const c=state.current?state.chats[state.current]:null;
  sel.innerHTML='<option value="">Không thuộc dự án</option>';
  Object.values(publicProjects).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).forEach(p=>{
    const o=document.createElement("option");o.value=p.id;o.textContent="📁 "+p.name;sel.append(o);
  });
  sel.value=c?.projectId||"";
}
function renderPublicProjects(){
  const list=$("#publicProjectList");
  if(!list)return;
  list.innerHTML="";
  const arr=Object.values(publicProjects).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  if(!arr.length){
    list.innerHTML='<div class="library-empty">📁 Chưa có dự án nào.</div>';
  }else{
    arr.forEach(p=>{
      const card=document.createElement("div");
      card.className="project-card"+(publicActiveProject===p.id?" active":"");
      card.innerHTML=`
        <div class="project-card-head"><h3>📁 ${escapeHTML(p.name)}</h3><span class="project-count">${publicProjectCount(p.id)} chat</span></div>
        <p>${escapeHTML(p.instructions||"Chưa có hướng dẫn riêng.")}</p>
        <div class="project-card-actions">
          <button class="secondary" data-public-open-project="${p.id}">Mở dự án</button>
          <button class="secondary" data-public-add-chat="${p.id}">＋ Chat hiện tại</button>
          <button class="secondary project-delete" data-public-delete-project="${p.id}">Xóa</button>
        </div>`;
      list.append(card);
    });
  }

  list.querySelectorAll("[data-public-open-project]").forEach(b=>b.onclick=()=>{
    publicActiveProject=b.dataset.publicOpenProject;
    savePublicProjects();renderHistory();closePublicProjects();
  });
  list.querySelectorAll("[data-public-add-chat]").forEach(b=>b.onclick=async()=>{
    const c=currentChat();c.projectId=b.dataset.publicAddChat;c.updatedAt=Date.now();
    await saveChat(c).catch(()=>{});renderPublicProjectSelect();renderPublicProjects();renderHistory();
    showToast("📁 Đã thêm chat vào dự án.");
  });
  list.querySelectorAll("[data-public-delete-project]").forEach(b=>b.onclick=async()=>{
    const pid=b.dataset.publicDeleteProject,p=publicProjectById(pid);
    if(!p||!confirm(`Xóa dự án "${p.name}"? Chat sẽ không bị xóa.`))return;
    for(const c of Object.values(state.chats)){
      if(c.projectId===pid){c.projectId="";saveChat(c).catch(()=>{});}
    }
    delete publicProjects[pid];
    if(publicActiveProject===pid)publicActiveProject="";
    savePublicProjects();renderPublicProjects();renderHistory();
  });

  renderPublicProjectSelect();
  const p=publicProjectById(publicActiveProject);
  if($("#publicActiveProjectText"))$("#publicActiveProjectText").textContent=p?`Đang xem dự án: ${p.name}`:"Đang xem: Tất cả cuộc trò chuyện";
}
function createPublicProject(){
  const name=$("#publicNewProjectName").value.trim();
  if(!name)return showToast("Hãy nhập tên dự án.");
  const pid=publicProjectId();
  publicProjects[pid]={
    id:pid,name:name.slice(0,60),
    instructions:$("#publicNewProjectInstructions").value.trim().slice(0,1200),
    createdAt:Date.now()
  };
  $("#publicNewProjectName").value="";$("#publicNewProjectInstructions").value="";
  savePublicProjects();renderPublicProjects();renderHistory();showToast("📁 Đã tạo dự án.");
}
async function assignPublicCurrentProject(){
  const c=currentChat();
  const pid=$("#publicCurrentProjectSelect").value;
  c.projectId=pid&&publicProjects[pid]?pid:"";
  c.updatedAt=Date.now();
  await saveChat(c).catch(()=>{});
  renderHistory();renderPublicProjects();
  showToast(pid?"📁 Đã thêm chat vào dự án.":"Đã bỏ chat khỏi dự án.");
}
function openPublicProjects(){
  document.querySelectorAll("#backdrop > .modal").forEach(m=>m.classList.add("hidden"));
  $("#publicProjectsModal").classList.remove("hidden");$("#backdrop").classList.remove("hidden");
  renderPublicProjects();
}
function closePublicProjects(){
  $("#publicProjectsModal").classList.add("hidden");$("#backdrop").classList.add("hidden");
}

function renderHistory(){
  el.history.innerHTML="";
  const q=$("#chatSearch").value.trim().toLowerCase();

  if(Object.keys(publicProjects).length){
    const ph=document.createElement("div");ph.className="project-history-heading";ph.textContent="Dự án";el.history.append(ph);

    const all=document.createElement("button");
    all.className="project-sidebar-item"+(!publicActiveProject?" active":"");
    all.textContent="🗂️ Tất cả cuộc trò chuyện";
    all.onclick=()=>{publicActiveProject="";savePublicProjects();renderHistory();};
    el.history.append(all);

    Object.values(publicProjects).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).forEach(p=>{
      const b=document.createElement("button");
      b.className="project-sidebar-item"+(publicActiveProject===p.id?" active":"");
      b.textContent=`📁 ${p.name} (${publicProjectCount(p.id)})`;
      b.onclick=()=>{publicActiveProject=p.id;savePublicProjects();renderHistory();};
      el.history.append(b);
    });
  }

  const h=document.createElement("div");h.className="project-history-heading";
  h.textContent=publicActiveProject?"Chat trong dự án":"Lịch sử";
  el.history.append(h);

  let chats=Object.values(state.chats)
    .filter(c=>!publicActiveProject||c.projectId===publicActiveProject)
    .filter(c=>!q||(c.title||"").toLowerCase().includes(q))
    .sort((a,b)=>(b.updatedAt?.seconds?b.updatedAt.seconds*1000:b.updatedAt||b.createdAt||0)-(a.updatedAt?.seconds?a.updatedAt.seconds*1000:a.updatedAt||a.createdAt||0));

  if(!chats.length){
    const empty=document.createElement("div");empty.className="subtle";empty.style.padding="8px 10px";
    empty.textContent=publicActiveProject?"Dự án này chưa có chat.":"Chưa có lịch sử.";
    el.history.append(empty);
    return;
  }

  chats.forEach(c=>{
    const row=document.createElement("div");row.className="history-item"+(c.id===state.current?" active":"");
    const open=document.createElement("button");open.className="history-open";open.textContent=c.title||"New chat";
    open.onclick=()=>{state.current=c.id;render();el.sidebar.classList.remove("open");};
    const more=document.createElement("button");more.className="more";more.textContent="•••";
    more.onclick=e=>openContext(e,c.id);
    row.append(open,more);el.history.append(row);
  });
}

function closeChatContextMenu(){
  const m=$("#chatContextMenu");
  if(m)m.classList.add("hidden");
}
function openChatContextMenu(chatId,anchor){
  state.menuChatId=chatId;
  const m=$("#chatContextMenu");
  if(!m)return;
  const r=anchor.getBoundingClientRect();
  m.style.left=Math.max(8,Math.min(window.innerWidth-166,r.right-150))+"px";
  m.style.top=Math.min(window.innerHeight-90,r.bottom+5)+"px";
  m.classList.remove("hidden");
}
function askDeleteChat(chatId){
  closeChatContextMenu();
  const c=state.chats[chatId];
  if(!c)return;
  state.menuChatId=chatId;
  $("#deleteChatPreview").textContent=c.title||"Cuộc trò chuyện";
  openModal("deletechat");
}
async function deleteChatNow(){
  const id=state.menuChatId;
  if(!id)return;
  const c=state.chats[id];
  if(!c){closeModals();return;}

  try{
    if(state.user){
      await authFetch(`/api/chats/${encodeURIComponent(id)}`,{method:"DELETE"});
    }
  }catch(e){
    showToast(e.message||"Không xóa được cuộc trò chuyện.");
    return;
  }

  delete state.chats[id];
  const ids=Object.keys(state.chats).sort((a,b)=>(state.chats[b]?.updatedAt||0)-(state.chats[a]?.updatedAt||0));

  if(state.current===id){
    if(ids.length){
      state.current=ids[0];
    }else{
      const nid=crypto.randomUUID?crypto.randomUUID():"chat-"+Date.now();
      state.chats[nid]={id:nid,title:"New chat",messages:[],updatedAt:Date.now()};
      state.current=nid;
    }
  }

  state.menuChatId=null;
  closeModals();
  closeChatContextMenu();
  render();
  showToast("🗑️ Đã xóa cuộc trò chuyện.");
}


function enhanceChatDeleteMenus(){
  const list=$("#chatList")||document.querySelector(".chat-list");
  if(!list)return;
  const ids=Object.keys(state.chats).sort((a,b)=>(state.chats[b]?.updatedAt||0)-(state.chats[a]?.updatedAt||0));
  [...list.children].forEach((node,i)=>{
    const id=ids[i];
    if(!id||node.querySelector?.(".chat-more"))return;
    if(node.tagName==="BUTTON"){
      const wrap=document.createElement("div");
      wrap.className=node.className;
      node.className="chat-main";
      node.parentNode.insertBefore(wrap,node);
      wrap.appendChild(node);
      const more=document.createElement("button");
      more.className="chat-more";more.type="button";more.textContent="⋯";more.title="Tùy chọn";
      more.onclick=e=>{e.stopPropagation();openChatContextMenu(id,more);};
      wrap.appendChild(more);
    }
  });
}

function render(){
  queueMicrotask(enhanceChatDeleteMenus);
  renderHistory(); el.chat.innerHTML="";
  const c=state.current?state.chats[state.current]:null;
  if(!c||!c.messages?.length){
    el.chat.append(el.welcome); el.welcome.classList.remove("hidden");
  }else c.messages.forEach((m,i)=>renderMessage(m,i));
  el.chat.scrollTop=el.chat.scrollHeight;
}


async function sharePublicAnswer(text){
  const value=String(text||"");
  if(navigator.share){
    try{
      await navigator.share({title:"Câu trả lời từ Nova",text:value});
      return;
    }catch(e){if(e?.name==="AbortError")return}
  }
  await copyPublicAnswer(value);
  showToast("📋 Thiết bị không hỗ trợ Share — đã sao chép câu trả lời.");
}

async function copyPublicAnswer(text){
  const value=String(text||"");
  try{
    await navigator.clipboard.writeText(value);
  }catch{
    const ta=document.createElement("textarea");
    ta.value=value;
    ta.style.position="fixed";
    ta.style.opacity="0";
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  showToast("📋 Đã sao chép câu trả lời.");
}

async function ratePublicAnswer(index,value){
  const c=currentChat();
  const m=c?.messages?.[index];
  if(!m||m.role!=="assistant")return;

  m.feedback=m.feedback===value?null:value;
  m.feedbackAt=Date.now();
  c.updatedAt=Date.now();

  await saveChat(c).catch(()=>{});
  render();

  showToast(
    m.feedback==="up"
      ?"👍 Đã ghi nhận đánh giá tốt."
      :m.feedback==="down"
        ?"👎 Đã ghi nhận phản hồi của bạn."
        :"Đã bỏ đánh giá."
  );
}

function renderMessage(m,index){
  const w=document.createElement("div");
  w.className="message "+m.role;

  const av=document.createElement("div");
  av.className="msg-avatar";

  if(m.role==="assistant"){
    av.innerHTML='<img src="/logo.png" alt="N">';
  }else{
    av.classList.add("user-character");
    av.innerHTML=characterImg(selectedCharacter());
  }

  const body=document.createElement("div");
  body.className="msg-body";

  const bubble=document.createElement("div");
  bubble.className="bubble";
  bubble.textContent=m.text||"";
  body.append(bubble);

  if(m.files?.length){
    const fs=document.createElement("div");
    fs.className="msg-files";
    m.files.forEach(f=>{
      const x=document.createElement("span");
      x.className="file-chip";
      x.textContent="📎 "+f.name;
      fs.append(x);
    });
    body.append(fs);
  }

  const actions=document.createElement("div");
  actions.className="msg-actions answer-tools";

  if(m.role==="assistant"){
    actions.innerHTML=`
      <button class="msg-action" data-a="copy" title="Sao chép câu trả lời">📋 Sao chép</button>
      <button class="msg-action" data-a="share" title="Chia sẻ câu trả lời">🔗 Chia sẻ</button>
      <button class="msg-action" data-a="speak" title="Nghe câu trả lời">🔊 Nghe</button>
      <button class="msg-action rating-btn ${m.feedback==="up"?"active":""}" data-a="up" title="Câu trả lời hữu ích">👍</button>
      <button class="msg-action rating-btn ${m.feedback==="down"?"active":""}" data-a="down" title="Câu trả lời chưa tốt">👎</button>
      <button class="msg-action rethink-btn" data-a="regen" title="Yêu cầu Nova suy nghĩ lại">🔄 Suy nghĩ lại</button>
    `;
  }else{
    actions.innerHTML=`
      <button class="msg-action" data-a="copy">📋 Sao chép</button>
      <button class="msg-action" data-a="edit">✏️ Sửa</button>
    `;
  }

  actions.onclick=e=>{
    const btn=e.target.closest("[data-a]");
    const a=btn?.dataset?.a;
    if(!a)return;

    if(a==="copy")copyPublicAnswer(m.text);
    if(a==="share")sharePublicAnswer(m.text);
    if(a==="speak")speak(m.text);
    if(a==="edit"){
      el.prompt.value=m.text;
      el.prompt.focus();
      autoGrow();
    }
    if(a==="up")ratePublicAnswer(index,"up");
    if(a==="down")ratePublicAnswer(index,"down");
    if(a==="regen")regenerate(index);
  };

  body.append(actions);
  w.append(av,body);
  el.chat.append(w);
}
let typingTimer=null;
let typingStartedAt=0;
let typingPhaseTimers=[];
const NOVA_THINKING_MARK='<span class="nova-thinking-mark" aria-hidden="true"><svg class="nova-think-svg" viewBox="0 0 20 20" fill="none" aria-hidden="true"><g class="nova-think-spin"><circle cx="10" cy="10" r="6.6" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-dasharray="11 15"/></g><g class="nova-think-spin nova-think-spin-b"><circle cx="10" cy="10" r="4.4" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-dasharray="7 11"/></g><circle class="nova-think-core" cx="10" cy="10" r="2.35" fill="currentColor"/></svg></span>';
const NOVA_THINKING_MARK_VOICE='<svg class="nova-think-svg nova-think-svg--voice" viewBox="0 0 20 20" fill="none" aria-hidden="true"><g class="nova-think-spin"><circle cx="10" cy="10" r="6.6" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-dasharray="11 15"/></g><g class="nova-think-spin nova-think-spin-b"><circle cx="10" cy="10" r="4.4" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-dasharray="7 11"/></g><circle class="nova-think-core" cx="10" cy="10" r="2.35" fill="currentColor"/></svg>';

function thinkingPhasesForPublic(profile,complex=false){
  if(profile==="genius")return [
    {at:0,label:"Đang suy nghĩ lượt 1/3"},
    {at:12000,label:"Đang kiểm tra lại lượt 2/3"},
    {at:45000,label:"Đang hoàn thiện lượt 3/3"}
  ];
  if(profile==="ultra"||profile==="deep")return [
    {at:0,label:"Đang suy nghĩ"},
    {at:10000,label:"Đang kiểm tra lại câu trả lời"}
  ];
  if(profile==="smart"&&complex)return [
    {at:0,label:"Đang suy nghĩ"},
    {at:8000,label:"Đang kiểm tra câu khó"}
  ];
  return [
    {at:0,label:"Đang suy nghĩ"},
    {at:6000,label:"Đang xử lý câu trả lời"},
    {at:18000,label:"Sắp xong"}
  ];
}

function isPublicComplexQuery(text){
  const t=String(text||"").trim();
  if(!t)return false;
  if(t.length<24&&/^(chào|hello|hi|xin chào|cảm ơn|thanks|ok)[!.?\s]*$/i.test(t))return false;
  if(t.length>260)return true;
  return /\b(giải|phân tích|so sánh|tính|code|lập trình|tại sao|làm sao)\b/i.test(t)||/\d+\s*[\+\-\*\/]\s*\d+/.test(t);
}

function updateTypingLabel(label="Đang suy nghĩ"){
  const t=document.querySelector("#typing .thinking-text");
  if(t)t.textContent=label;
}

function stopTypingPhases(){
  typingPhaseTimers.forEach(x=>clearTimeout(x));
  typingPhaseTimers=[];
}

function startTypingPhases(profile="cloud",complex=false){
  stopTypingPhases();
  for(const p of thinkingPhasesForPublic(profile,complex)){
    typingPhaseTimers.push(setTimeout(()=>updateTypingLabel(p.label),p.at));
  }
}

async function resolvePublicThinkingProfile(){
  if(location.hostname!=="127.0.0.1"&&location.hostname!=="localhost")return "cloud";
  try{
    const r=await fetch("/api/local/status",{cache:"no-store"});
    const d=await r.json();
    return d?.chat?.profile||"smart";
  }catch{return "smart"}
}

function addTyping(label="Đang suy nghĩ"){
  removeTyping();
  typingStartedAt=performance.now();

  const w=document.createElement("div");
  w.className="message assistant";
  w.id="typing";

  w.innerHTML=`
    <div class="msg-avatar"><img src="/logo.png" alt="Nova"></div>
    <div class="msg-body">
      <div class="nova-public-thinking">
        ${NOVA_THINKING_MARK}
        <span class="thinking-text">${escapeHTML(label)}</span>
        <span class="typing"><i></i><i></i><i></i></span>
        <span class="thinking-elapsed">0.0s</span>
      </div>
    </div>
  `;

  el.chat.append(w);
  el.chat.scrollTop=el.chat.scrollHeight;

  const t=w.querySelector(".thinking-elapsed");
  typingTimer=setInterval(()=>{
    if(!t)return;
    t.textContent=((performance.now()-typingStartedAt)/1000).toFixed(1)+"s";
  },100);
}

function removeTyping(){
  stopTypingPhases();
  if(typingTimer){
    clearInterval(typingTimer);
    typingTimer=null;
  }
  document.querySelector("#typing")?.remove();
}
function detectLang(s){return /[ăâđêôơưàáảãạằắẳẵặ]|(?:\b(?:mình|bạn|không|sao|làm|cảm ơn|xin chào)\b)/i.test(s)?"vi":"en";}
function speak(t){
  if(!("speechSynthesis" in window))return showToast("Trình duyệt không hỗ trợ đọc");
  publicSpeakPreset(t);
}

async function send(textOverride=null){
  if(state.busy)return;
  if(!state.user){openModal("auth");return;}
  const text=(textOverride??el.prompt.value).trim();
  if(!text&&!state.attachments.length)return;
  const maxFiles=PLAN_META[state.profile?.plan||"free"].maxFiles;
  if(state.attachments.length>maxFiles){showToast(`Gói này cho tối đa ${maxFiles} file/lần`);return;}

  const c=currentChat();
  const files=state.attachments.map(a=>({name:a.name,type:a.type,dataUrl:a.dataUrl||null}));
  const userMsg={role:"user",text:text||"[Attachment]",files};
  c.messages.push(userMsg);
  if(c.title==="New chat")c.title=(text||files[0]?.name||"New chat").slice(0,50);
  c.updatedAt=Date.now();
  el.prompt.value="";state.attachments=[];renderTray();autoGrow();render();
  await saveChat(c).catch(()=>{});

  state.busy=true;el.send.disabled=true;
  const thinkProfile=await resolvePublicThinkingProfile();
  addTyping();
  startTypingPhases(thinkProfile,isPublicComplexQuery(text));
  try{
    const data=await authFetch("/api/chat",{
      method:"POST",
      body:JSON.stringify({messages:c.messages.slice(-30),webSearch:!!el.web.checked,personalization:publicProjectPersonalization()})
    });
    removeTyping();
    c.messages.push({role:"assistant",text:data.text||"Nova không trả về nội dung."});
    c.updatedAt=Date.now();
    state.profile=data.profile||state.profile;
    setPlanUI(state.profile?.plan||"free"); updateUsageUI();
    await saveChat(c);
    render();
    if(state.settings.autoSpeak)speak(data.text||"");
  }catch(e){
    removeTyping();
    c.messages.push({role:"assistant",text:"⚠️ "+e.message});
    await saveChat(c).catch(()=>{});
    render();
  }finally{
    state.busy=false;el.send.disabled=false;el.prompt.focus();
  }
}
async function regenerate(index){
  if(state.busy)return;

  const c=currentChat();
  const old=c?.messages?.[index];
  if(!old||old.role!=="assistant")return;

  let userIndex=-1;
  for(let i=index-1;i>=0;i--){
    if(c.messages[i]?.role==="user"){
      userIndex=i;
      break;
    }
  }
  if(userIndex<0)return;

  state.busy=true;
  el.send.disabled=true;
  const rethinkProfile=await resolvePublicThinkingProfile();
  addTyping("Đang suy nghĩ lại");
  startTypingPhases(rethinkProfile,true);

  try{
    const context=c.messages.slice(0,index).slice(-30);

    const data=await authFetch("/api/chat",{
      method:"POST",
      body:JSON.stringify({
        messages:context,
        webSearch:!!el.web.checked,
        personalization:publicProjectPersonalization()
      })
    });

    removeTyping();

    c.messages[index]={
      ...old,
      text:data.text||"Nova không trả về nội dung.",
      feedback:null,
      rethoughtAt:Date.now()
    };
    c.updatedAt=Date.now();

    state.profile=data.profile||state.profile;
    setPlanUI(state.profile?.plan||"free");
    updateUsageUI();

    await saveChat(c);
    render();

    if(state.settings.autoSpeak)speak(c.messages[index].text);
    showToast("🔄 Nova đã suy nghĩ lại câu trả lời.");
  }catch(e){
    removeTyping();
    showToast("⚠️ Không suy nghĩ lại được: "+(e.message||"lỗi không xác định"));
  }finally{
    state.busy=false;
    el.send.disabled=false;
    el.prompt.focus();
  }
}

function autoGrow(){el.prompt.style.height="auto";el.prompt.style.height=Math.min(el.prompt.scrollHeight,170)+"px";}
function renderTray(){
  el.tray.innerHTML="";
  state.attachments.forEach((a,i)=>{
    const d=document.createElement("div");d.className="attachment-card";
    if(a.source==="screenshot")d.classList.add("screen-shot");
    d.innerHTML=(a.dataUrl?`<img src="${a.dataUrl}" alt="">`:"📄")+`<span>${escapeHTML(a.name)}</span><button>✕</button>`;
    d.querySelector("button").onclick=()=>{state.attachments.splice(i,1);renderTray();};
    el.tray.append(d);
  });
}

function dataUrlBytes(dataUrl){
  const comma=String(dataUrl||"").indexOf(",");
  return comma<0?0:Math.floor((dataUrl.length-comma-1)*0.75);
}
async function compressImageFile(file,maxSide=1800,quality=.86){
  const src=await new Promise((resolve,reject)=>{
    const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=reject;r.readAsDataURL(file);
  });
  const img=await new Promise((resolve,reject)=>{
    const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src;
  });
  const scale=Math.min(1,maxSide/Math.max(img.width,img.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(img.width*scale));
  canvas.height=Math.max(1,Math.round(img.height*scale));
  canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
  let out=canvas.toDataURL("image/jpeg",quality);
  if(dataUrlBytes(out)>1_900_000)out=canvas.toDataURL("image/jpeg",.70);
  return out;
}
async function addImageFile(file,source="upload"){
  const max=PLAN_META[state.profile?.plan||"free"].maxFiles;
  if(state.attachments.length>=max){showToast(`Gói này cho tối đa ${max} file/lần`);return;}
  if(!file.type.startsWith("image/"))return addFiles([file]);
  if(file.size>12*1024*1024){showToast(`${file.name}: ảnh tối đa 12 MB trước khi nén`);return;}
  try{
    const dataUrl=await compressImageFile(file);
    state.attachments.push({
      name:file.name||`image-${Date.now()}.jpg`,
      type:"image/jpeg",
      dataUrl,
      source
    });
    renderTray();
  }catch{showToast("Không đọc được ảnh này.");}
}
async function captureScreenshot(){
  if(!navigator.mediaDevices?.getDisplayMedia){
    showToast("Trình duyệt chưa hỗ trợ chụp màn hình.");
    return;
  }
  try{
    const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
    const video=document.createElement("video");
    video.srcObject=stream;video.muted=true;
    await video.play();
    await new Promise(r=>setTimeout(r,180));

    const vw=video.videoWidth||1280, vh=video.videoHeight||720;
    const scale=Math.min(1,1800/Math.max(vw,vh));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(vw*scale));
    canvas.height=Math.max(1,Math.round(vh*scale));
    canvas.getContext("2d").drawImage(video,0,0,canvas.width,canvas.height);

    let dataUrl=canvas.toDataURL("image/jpeg",.86);
    if(dataUrlBytes(dataUrl)>1_900_000)dataUrl=canvas.toDataURL("image/jpeg",.70);
    stream.getTracks().forEach(t=>t.stop());

    const max=PLAN_META[state.profile?.plan||"free"].maxFiles;
    if(state.attachments.length>=max){showToast(`Gói này cho tối đa ${max} file/lần`);return;}
    state.attachments.push({
      name:`anh-man-hinh-${Date.now()}.jpg`,
      type:"image/jpeg",
      dataUrl,
      source:"screenshot"
    });
    renderTray();
    showToast("📸 Đã thêm ảnh màn hình.");
  }catch(e){
    if(e?.name==="NotAllowedError")showToast("Bạn đã hủy hoặc chưa cho phép chia sẻ màn hình.");
    else showToast("Không chụp được màn hình. Hãy chạy Nova bằng localhost/HTTPS.");
  }
}
async function addClipboardImages(e){
  const images=[...(e.clipboardData?.items||[])].filter(i=>i.type?.startsWith("image/"));
  if(!images.length)return;
  e.preventDefault();
  for(const item of images){
    const f=item.getAsFile();
    if(f)await addImageFile(f,"clipboard");
  }
  showToast("📋 Đã dán ảnh vào câu hỏi.");
}

function addFiles(files){
  const max=PLAN_META[state.profile?.plan||"free"].maxFiles;
  [...files].slice(0,Math.max(0,max-state.attachments.length)).forEach(f=>{
    if(f.type.startsWith("image/")){addImageFile(f,"upload");return;}
    if(f.size>2*1024*1024){showToast(`${f.name}: file tối đa 2 MB`);return;}
    state.attachments.push({name:f.name,type:f.type||"application/octet-stream",dataUrl:null,source:"file"});
  });
  renderTray();
}


function setVoiceChatVisual(mode,stateText,transcript=""){
  const orb=$("#voiceOrb"),icon=$("#voiceOrbIcon");
  if(!orb)return;
  orb.classList.remove("listening","thinking","speaking");
  if(mode)orb.classList.add(mode);
  if(icon){
    if(mode==="thinking")icon.innerHTML=NOVA_THINKING_MARK_VOICE;
    else icon.textContent=mode==="listening"?"🎤":mode==="speaking"?"🔊":"🎧";
  }
  $("#voiceChatState").textContent=stateText||"Sẵn sàng";
  if(transcript)$("#voiceChatTranscript").textContent=transcript;
}
function updateVoiceChatButtons(){
  const v=state.voiceChat;
  $("#startVoiceChatBtn").disabled=v.active&&!v.paused;
  $("#startVoiceChatBtn").textContent=v.active&&v.paused?"▶️ Tiếp tục":"▶️ Bắt đầu";
  $("#pauseVoiceChatBtn").disabled=!v.active||v.paused;
  $("#endVoiceChatBtn").disabled=!v.active;
}
function stopVoiceRecognition(){
  const v=state.voiceChat;
  try{
    if(v.recognition){
      v.recognition.onend=null;
      v.recognition.stop();
    }
  }catch{}
  v.recognition=null;
}
function voiceConversationSpeak(text){
  return new Promise(resolve=>{
    if(!("speechSynthesis" in window)){resolve();return;}
    speechSynthesis.cancel();
    const clean=String(text||"").replace(/https?:\/\/\S+/g,"").replace(/[`*_#>|~]/g,"").replace(/\s+/g," ").trim();
    if(!clean){resolve();return;}
    const u=new SpeechSynthesisUtterance(clean);
    u.lang=detectLang(clean)==="vi"?"vi-VN":"en-US";
    u.rate=0.80;
    u.pitch=1;
    const voices=speechSynthesis.getVoices();
    const prefix=u.lang.slice(0,2).toLowerCase();
    const chosen=voices.find(v=>String(v.lang||"").toLowerCase().startsWith(prefix));
    if(chosen)u.voice=chosen;
    u.onend=resolve;u.onerror=resolve;
    setVoiceChatVisual("speaking","Nova đang nói...",clean.slice(0,190));
    speechSynthesis.speak(u);
  });
}
async function processVoiceConversation(text){
  const v=state.voiceChat;
  if(!v.active||v.processing)return;
  v.processing=true;
  stopVoiceRecognition();
  setVoiceChatVisual("thinking","Nova đang suy nghĩ...",text);
  const voiceProfile=await resolvePublicThinkingProfile();
  addTyping("Đang suy nghĩ từ giọng nói");
  startTypingPhases(voiceProfile,isPublicComplexQuery(text));

  const c=currentChat();
  c.messages.push({role:"user",text,files:[]});
  if(c.title==="New chat")c.title=text.slice(0,50);
  c.updatedAt=Date.now();
  render();
  await saveChat(c).catch(()=>{});

  let answer="";
  try{
    const data=await authFetch("/api/chat",{
      method:"POST",
      body:JSON.stringify({messages:c.messages.slice(-30),webSearch:!!el.web.checked,personalization:publicProjectPersonalization()})
    });
    answer=String(data.text||"Nova chưa trả về nội dung.").trim();
    state.profile=data.profile||state.profile;
    setPlanUI(state.profile?.plan||"free");
    updateUsageUI();
  }catch(e){
    answer="Mình chưa trả lời được: "+(e.message||"lỗi kết nối");
  }

  removeTyping();
  c.messages.push({role:"assistant",text:answer,files:[]});
  c.updatedAt=Date.now();
  render();
  await saveChat(c).catch(()=>{});
  await voiceConversationSpeak(answer);

  v.processing=false;
  if(v.active&&!v.paused&&$("#voiceChatAutoContinue").checked){
    setVoiceChatVisual("","Sẵn sàng nghe tiếp","Bạn có thể nói tiếp.");
    setTimeout(startVoiceConversationListening,350);
  }else{
    setVoiceChatVisual("","Đã tạm dừng","Nhấn Tiếp tục khi bạn muốn nói.");
  }
  updateVoiceChatButtons();
}
function startVoiceConversationListening(){
  const v=state.voiceChat;
  if(!v.active||v.paused||v.processing)return;
  const SR2=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR2){
    setVoiceChatVisual("","Trình duyệt chưa hỗ trợ","Hãy dùng Chrome hoặc Edge mới.");
    return;
  }

  stopVoiceRecognition();
  const rec=new SR2();
  v.recognition=rec;
  rec.lang=$("#voiceChatLang").value||"vi-VN";
  rec.continuous=false;
  rec.interimResults=true;
  let finalText="";

  rec.onstart=()=>setVoiceChatVisual("listening","Đang nghe...","Bạn cứ nói tự nhiên.");
  rec.onresult=e=>{
    let interim="";
    for(let i=e.resultIndex;i<e.results.length;i++){
      const t=e.results[i][0].transcript;
      if(e.results[i].isFinal)finalText+=t;
      else interim+=t;
    }
    const shown=(finalText||interim).trim();
    if(shown)$("#voiceChatTranscript").textContent=shown;
  };
  rec.onerror=e=>{
    if(e?.error==="no-speech"){
      if(v.active&&!v.paused)setTimeout(startVoiceConversationListening,300);
      return;
    }
    if(e?.error==="not-allowed"){
      v.paused=true;
      setVoiceChatVisual("","Chưa có quyền micro","Hãy cho phép Microphone rồi thử lại.");
      updateVoiceChatButtons();
      return;
    }
    setVoiceChatVisual("","Lỗi micro",e?.error||"Không nghe được.");
  };
  rec.onend=async()=>{
    v.recognition=null;
    const text=finalText.trim();
    if(text)await processVoiceConversation(text);
    else if(v.active&&!v.paused&&!v.processing)setTimeout(startVoiceConversationListening,300);
  };

  try{rec.start()}catch{
    setTimeout(()=>{if(v.active&&!v.paused)startVoiceConversationListening()},350);
  }
}
function openVoiceConversation(){
  if(!state.user){openModal("auth");return;}
  openModal("voicechat");
  state.voiceChat.paused=false;
  setVoiceChatVisual("","Sẵn sàng","Nhấn Bắt đầu rồi nói.");
  updateVoiceChatButtons();
}
function beginVoiceConversation(){
  if(!state.user){openModal("auth");return;}
  state.voiceChat.active=true;
  state.voiceChat.paused=false;
  updateVoiceChatButtons();
  startVoiceConversationListening();
}
function pauseVoiceConversation(){
  state.voiceChat.paused=true;
  stopVoiceRecognition();
  if("speechSynthesis" in window)speechSynthesis.cancel();
  setVoiceChatVisual("","Đã tạm dừng","Nhấn Tiếp tục khi bạn muốn nói.");
  updateVoiceChatButtons();
}
function endVoiceConversation(){
  state.voiceChat.active=false;
  state.voiceChat.paused=false;
  state.voiceChat.processing=false;
  stopVoiceRecognition();
  if("speechSynthesis" in window)speechSynthesis.cancel();
  setVoiceChatVisual("","Đã kết thúc","Cuộc trò chuyện bằng giọng nói đã dừng.");
  updateVoiceChatButtons();
}

function openModal(which){
  el.backdrop.classList.remove("hidden");
  [el.authModal,el.accountModal,el.plansModal,el.settingsModal,el.characterModal,el.mediaModal,el.voiceChatModal,el.deleteChatModal].forEach(x=>x.classList.add("hidden"));
  ({auth:el.authModal,account:el.accountModal,plans:el.plansModal,settings:el.settingsModal,character:el.characterModal,media:el.mediaModal,voicechat:el.voiceChatModal,deletechat:el.deleteChatModal}[which])?.classList.remove("hidden");
}
function closeModals(){el.backdrop.classList.add("hidden");[el.authModal,el.accountModal,el.plansModal,el.settingsModal,el.characterModal,el.mediaModal,el.voiceChatModal,el.deleteChatModal].forEach(x=>x.classList.add("hidden"));}
function openContext(e,cid){
  e.stopPropagation();state.menuChatId=cid;const m=$("#contextMenu");m.classList.remove("hidden");
  m.style.left=Math.min(e.clientX,innerWidth-160)+"px";m.style.top=Math.min(e.clientY,innerHeight-100)+"px";
}
function updateAccountModal(){
  const u=state.user;if(!u)return;
  $("#profileName").textContent=u.displayName||u.email?.split("@")[0]||"Nova User";
  $("#profileEmail").textContent=u.email||"";
  $("#profilePlan").textContent=(state.profile?.plan||"free").toUpperCase();
  const p=state.profile||{};
  $("#billingStatus").textContent=p.billingStatus||"none";
  applyCharacter();
  if(p.billingProvider==="payos"){
    const exp=p.planExpiresAt?new Date(p.planExpiresAt).toLocaleDateString("vi-VN"):"";
    $("#manageBillingBtn").textContent=exp?`Gia hạn / đổi gói • hết hạn ${exp}`:"Gia hạn / đổi gói";
  }else $("#manageBillingBtn").textContent="Quản lý thanh toán";
}

async function startCheckout(plan){
  if(!state.user){openModal("auth");return;}
  if(plan==="free"){
    if((state.profile?.plan||"free")!=="free") await openBillingPortal();
    return;
  }
  try{
    const data=await authFetch("/api/billing/checkout",{method:"POST",body:JSON.stringify({plan})});
    location.href=data.url;
  }catch(e){showToast(e.message);}
}
async function openBillingPortal(){
  if(!state.user){openModal("auth");return;}
  try{
    const data=await authFetch("/api/billing/portal",{method:"POST",body:"{}"});
    location.href=data.url;
  }catch(e){showToast(e.message);}
}

async function doAuthSubmit(e){
  e.preventDefault();
  $("#authError").textContent="";

  if(!state.auth){
    $("#authError").textContent="Firebase chưa sẵn sàng. Hãy chạy Nova bằng Firebase Hosting/Emulator.";
    $("#authHostingHint")?.classList.remove("hidden");
    return;
  }

  const email=$("#emailInput").value.trim();
  const password=$("#passwordInput").value;
  const confirm=$("#confirmPasswordInput")?.value||"";

  if(state.authMode==="register" && password!==confirm){
    $("#authError").textContent="Hai mật khẩu chưa giống nhau.";
    return;
  }

  const submit=$("#authSubmit");
  submit.disabled=true;
  submit.textContent=state.authMode==="login"?"Đang đăng nhập...":"Đang tạo tài khoản...";

  try{
    if(state.authMode==="register"){
      const cred=await createUserWithEmailAndPassword(state.auth,email,password);
      if(!cred.user.emailVerified)await sendEmailVerification(cred.user).catch(()=>{});
      showToast("✅ Đã tạo tài khoản. Kiểm tra email xác minh.");
    }else{
      await signInWithEmailAndPassword(state.auth,email,password);
    }
  }catch(err){
    const code=String(err?.code||"");
    const friendly={
      "auth/invalid-credential":"Email hoặc mật khẩu chưa đúng.",
      "auth/invalid-email":"Email chưa hợp lệ.",
      "auth/email-already-in-use":"Email này đã có tài khoản.",
      "auth/weak-password":"Mật khẩu cần mạnh hơn.",
      "auth/too-many-requests":"Thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.",
      "auth/popup-closed-by-user":"Bạn đã đóng cửa sổ đăng nhập Google."
    };
    $("#authError").textContent=friendly[code]||err.message||"Không đăng nhập được.";
  }finally{
    submit.disabled=false;
    submit.textContent=state.authMode==="login"?"Đăng nhập":"Tạo tài khoản";
  }
}

function setAuthMode(mode){
  state.authMode=mode==="register"?"register":"login";
  const register=state.authMode==="register";

  $("#loginTab").classList.toggle("active",!register);
  $("#registerTab").classList.toggle("active",register);
  $("#authSubmit").textContent=register?"Tạo tài khoản":"Đăng nhập";
  $("#authHeading").textContent=register?"Tạo tài khoản Nova":"Chào mừng trở lại";
  $("#authSubheading").textContent=register
    ?"Tạo tài khoản để bắt đầu trò chuyện với Nova"
    :"Đăng nhập để tiếp tục với Nova";
  $("#authSwitchText").textContent=register?"Đã có tài khoản?":"Chưa có tài khoản?";
  $("#authSwitchBtn").textContent=register?"Đăng nhập":"Đăng ký";
  $("#passwordInput").autocomplete=register?"new-password":"current-password";
  $("#confirmPasswordField").classList.toggle("hidden",!register);
  $("#confirmPasswordInput").required=register;
  if(!register)$("#confirmPasswordInput").value="";
  $("#authError").textContent="";
}

$("#authForm").addEventListener("submit",doAuthSubmit);
$("#loginTab").onclick=()=>setAuthMode("login");
$("#registerTab").onclick=()=>setAuthMode("register");
$("#authSwitchBtn").onclick=()=>setAuthMode(state.authMode==="login"?"register":"login");

function bindPasswordToggle(buttonSelector,inputSelector){
  const btn=$(buttonSelector), input=$(inputSelector);
  if(!btn||!input)return;
  btn.onclick=()=>{
    const show=input.type==="password";
    input.type=show?"text":"password";
    btn.textContent=show?"🙈":"👁️";
    btn.setAttribute("aria-label",show?"Ẩn mật khẩu":"Hiện mật khẩu");
  };
}
bindPasswordToggle("#togglePasswordBtn","#passwordInput");
bindPasswordToggle("#toggleConfirmPasswordBtn","#confirmPasswordInput");

$("#googleLoginBtn").onclick=async()=>{
  $("#authError").textContent="";
  if(!state.auth){
    $("#authError").textContent="Firebase chưa sẵn sàng. Hãy chạy Nova bằng Firebase Hosting/Emulator.";
    $("#authHostingHint")?.classList.remove("hidden");
    return;
  }
  try{
    await signInWithPopup(state.auth,new GoogleAuthProvider());
  }catch(e){
    const code=String(e?.code||"");
    $("#authError").textContent=code==="auth/popup-closed-by-user"
      ?"Bạn đã đóng cửa sổ đăng nhập Google."
      :(e.message||"Không đăng nhập Google được.");
  }
};
$("#signOutBtn").onclick=()=>state.auth&&signOut(state.auth);
$("#verifyEmailBtn").onclick=async()=>{if(state.user){await sendEmailVerification(state.user);showToast("Đã gửi email xác minh");}};
$("#accountBtn").onclick=()=>{if(!state.user)openModal("auth");else{updateAccountModal();openModal("account");}};
$("#billingBtn").onclick=()=>{setPlanUI(state.profile?.plan||"free");openModal("plans");};
$("#manageBillingBtn").onclick=()=>{
  if(state.profile?.billingProvider==="payos"){closeModals();setPlanUI(state.profile?.plan||"free");openModal("plans");}
  else openBillingPortal();
};

function setMediaTab(tab){
  const image=tab==="image";
  $("#imagePanel").classList.toggle("hidden",!image);
  $("#videoPanel").classList.toggle("hidden",image);
  $("#imageTabBtn").classList.toggle("active",image);
  $("#videoTabBtn").classList.toggle("active",!image);
}

function publicLibraryDate(ts){
  const n=ts?.seconds?ts.seconds*1000:Number(ts)||Date.now();
  try{return new Date(n).toLocaleString("vi-VN")}catch{return ""}
}
function publicChatLibraryItems(){
  return Object.values(state.chats).map(c=>({
    id:c.id,type:"chat",title:c.title||"New chat",
    prompt:(c.messages||[]).find(m=>m.role==="user")?.text||"",
    createdAt:c.updatedAt||c.createdAt||0,
    projectId:c.projectId||"",
    messages:(c.messages||[]).length
  }));
}
async function sharePublicLibraryMedia(item){
  try{
    const r=await fetch(item.url);
    if(!r.ok)throw new Error();
    const blob=await r.blob();
    const ext=item.type==="image"?".png":".mp4";
    const file=new File([blob],item.fileName||`nova-${item.type}${ext}`,{type:blob.type});
    if(navigator.canShare?.({files:[file]})){
      await navigator.share({title:"Nova Chat",text:item.prompt||"",files:[file]});return;
    }
  }catch{}
  try{await navigator.clipboard.writeText(item.prompt||item.url||"")}catch{}
  showToast("📋 Không chia sẻ file trực tiếp được — đã sao chép mô tả.");
}
function openPublicChatFromLibrary(id){
  if(!state.chats[id])return;
  state.current=id;publicActiveProject="";savePublicProjects();render();closePublicLibrary();
}
function renderPublicLibrary(){
  const grid=$("#publicLibraryGrid");if(!grid)return;
  const q=($("#publicLibrarySearch")?.value||"").trim().toLowerCase();
  const chats=publicChatLibraryItems();
  const images=publicMediaLibrary.filter(x=>x.type==="image");
  const videos=publicMediaLibrary.filter(x=>x.type==="video");

  $("#publicLibraryStats").innerHTML=`<span>🖼️ ${images.length} ảnh</span><span>🎬 ${videos.length} video</span><span>💬 ${chats.length} chat</span>`;

  let items=[...publicMediaLibrary,...chats];
  if(publicLibraryTab!=="all")items=items.filter(x=>x.type===publicLibraryTab);
  if(q)items=items.filter(x=>String(x.title||"").toLowerCase().includes(q)||String(x.prompt||"").toLowerCase().includes(q));
  items.sort((a,b)=>{
    const av=a.createdAt?.seconds?a.createdAt.seconds*1000:Number(a.createdAt)||0;
    const bv=b.createdAt?.seconds?b.createdAt.seconds*1000:Number(b.createdAt)||0;
    return bv-av;
  });

  grid.innerHTML="";
  if(!items.length){grid.innerHTML='<div class="library-empty">🗂️ Chưa có nội dung trong mục này.</div>';return;}

  items.forEach(item=>{
    const card=document.createElement("article");card.className="library-card";
    if(item.type==="image"){
      card.innerHTML=`<img class="library-thumb" src="${item.url}" alt="Ảnh Nova"><div class="library-card-body"><div class="library-card-title">🖼️ Ảnh Nova</div><div class="library-card-meta">${publicLibraryDate(item.createdAt)}</div><div class="library-card-prompt">${escapeHTML(item.prompt||"Không có mô tả")}</div><div class="library-card-actions"><a class="secondary" href="${item.url}" download>⬇️ Tải</a><button class="secondary" data-pub-share-media="${item.id}">🔗 Chia sẻ</button><button class="secondary project-delete" data-pub-remove-media="${item.id}">🗑️</button></div></div>`;
    }else if(item.type==="video"){
      card.innerHTML=`<video class="library-thumb" controls preload="metadata" src="${item.url}"></video><div class="library-card-body"><div class="library-card-title">🎬 Video Nova</div><div class="library-card-meta">${publicLibraryDate(item.createdAt)}</div><div class="library-card-prompt">${escapeHTML(item.prompt||"Không có mô tả")}</div><div class="library-card-actions"><a class="secondary" href="${item.url}" download>⬇️ Tải</a><button class="secondary" data-pub-share-media="${item.id}">🔗 Chia sẻ</button><button class="secondary project-delete" data-pub-remove-media="${item.id}">🗑️</button></div></div>`;
    }else{
      const p=publicProjectById(item.projectId);
      card.innerHTML=`<div class="library-chat-icon">💬</div><div class="library-card-body"><div class="library-card-title">${escapeHTML(item.title)}</div><div class="library-card-meta">${item.messages} tin nhắn${p?` • 📁 ${escapeHTML(p.name)}`:""}</div><div class="library-card-prompt">${escapeHTML(item.prompt||"Cuộc trò chuyện mới")}</div><div class="library-card-actions"><button class="secondary" data-pub-open-chat="${item.id}">Mở chat</button><button class="secondary" data-pub-share-chat="${item.id}">🔗 Chia sẻ</button></div></div>`;
    }
    grid.append(card);
  });

  grid.querySelectorAll("[data-pub-share-media]").forEach(b=>{
    const item=publicMediaLibrary.find(x=>x.id===b.dataset.pubShareMedia);
    b.onclick=()=>item&&sharePublicLibraryMedia(item);
  });
  grid.querySelectorAll("[data-pub-remove-media]").forEach(b=>b.onclick=()=>removePublicMedia(b.dataset.pubRemoveMedia));
  grid.querySelectorAll("[data-pub-open-chat]").forEach(b=>b.onclick=()=>openPublicChatFromLibrary(b.dataset.pubOpenChat));
  grid.querySelectorAll("[data-pub-share-chat]").forEach(b=>b.onclick=async()=>{
    const old=state.current;state.current=b.dataset.pubShareChat;await publicNativeShareConversation();state.current=old;
  });
}
function openPublicLibrary(tab="all"){
  publicLibraryTab=tab;
  document.querySelectorAll("#backdrop > .modal").forEach(m=>m.classList.add("hidden"));
  $("#publicLibraryModal").classList.remove("hidden");$("#backdrop").classList.remove("hidden");
  document.querySelectorAll("[data-public-library-tab]").forEach(b=>b.classList.toggle("active",b.dataset.publicLibraryTab===tab));
  renderPublicLibrary();
}
function closePublicLibrary(){
  $("#publicLibraryModal").classList.add("hidden");$("#backdrop").classList.add("hidden");
}

async function generateImage(){
  const prompt=$("#imagePrompt").value.trim();
  if(!prompt){showToast("Hãy nhập mô tả ảnh.");return;}
  $("#generateImageBtn").disabled=true;
  $("#imageStatus").textContent="⏳ Nova đang tạo ảnh...";
  $("#imageResult").innerHTML="";
  try{
    const d=await authFetch("/api/media/image",{
      method:"POST",
      body:JSON.stringify({
        prompt,
        size:$("#imageSize").value,
        quality:$("#imageQuality").value
      })
    });
    const src=d.dataUrl||d.url;
    if(!src)throw new Error("Không nhận được ảnh.");
    $("#imageResult").innerHTML=`<img src="${src}" alt="Ảnh do Nova tạo"><a class="media-download" href="${src}" download="nova-image.png">⬇️ Tải ảnh</a>`;
    rememberPublicMedia({
      id:d.id||d.libraryItem?.id,
      type:"image",
      url:src,
      fileName:d.libraryItem?.fileName||"nova-image.png",
      prompt,
      createdAt:Date.now()
    });
    $("#imageStatus").textContent="✅ Tạo ảnh xong • Đã lưu vào Thư viện.";
  }catch(e){
    $("#imageStatus").textContent="❌ "+(e.message||"Không tạo được ảnh.");
  }finally{$("#generateImageBtn").disabled=false;}
}
let videoPollTimer=null;
async function pollVideo(id){
  if(videoPollTimer)clearTimeout(videoPollTimer);
  try{
    const d=await authFetch(`/api/media/video-status?id=${encodeURIComponent(id)}`,{method:"GET"});
    const pct=Math.round(Number(d.progress||0));
    $("#videoStatus").textContent=`🎬 ${d.status||"processing"} • ${pct}%`;
    if(d.status==="completed"){
      const src=d.url||`/api/media/video-content?id=${encodeURIComponent(id)}`;
      $("#videoResult").innerHTML=`<video controls playsinline src="${src}"></video><a class="media-download" href="${src}" download="nova-video.mp4">⬇️ Tải video</a>`;
      rememberPublicMedia({
        id:d.libraryId||id,
        type:"video",
        url:src,
        fileName:"nova-video.mp4",
        prompt:$("#videoPrompt").value.trim(),
        createdAt:Date.now()
      });
      $("#videoStatus").textContent="✅ Video xong • Đã lưu vào Thư viện.";
      $("#generateVideoBtn").disabled=false;
      return;
    }
    if(d.status==="failed"){
      $("#videoStatus").textContent="❌ Video thất bại: "+(d.error?.message||"không rõ lỗi");
      $("#generateVideoBtn").disabled=false;
      return;
    }
    videoPollTimer=setTimeout(()=>pollVideo(id),2500);
  }catch(e){
    $("#videoStatus").textContent="❌ "+(e.message||"Không kiểm tra được video.");
    $("#generateVideoBtn").disabled=false;
  }
}
async function generateVideo(){
  const prompt=$("#videoPrompt").value.trim();
  if(!prompt){showToast("Hãy nhập mô tả video.");return;}
  $("#generateVideoBtn").disabled=true;
  $("#videoResult").innerHTML="";
  $("#videoStatus").textContent="⏳ Đang gửi yêu cầu tạo video...";
  try{
    const d=await authFetch("/api/media/video",{
      method:"POST",
      body:JSON.stringify({
        prompt,
        seconds:$("#videoSeconds").value,
        size:$("#videoSize").value,
        model:$("#videoModel").value
      })
    });
    $("#videoStatus").textContent="🎬 Đã tạo job • đang chờ...";
    pollVideo(d.id);
  }catch(e){
    $("#videoStatus").textContent="❌ "+(e.message||"Không tạo được video.");
    $("#generateVideoBtn").disabled=false;
  }
}

$("#vipTrialBtn").onclick=startVipTrial;
$("#voiceChatBtn").onclick=openVoiceConversation;
$("#startVoiceChatBtn").onclick=beginVoiceConversation;
$("#pauseVoiceChatBtn").onclick=pauseVoiceConversation;
$("#endVoiceChatBtn").onclick=endVoiceConversation;
$("#closeVoiceChat").onclick=()=>{endVoiceConversation();closeModals();};


document.addEventListener("click",e=>{
  if(!e.target.closest("#chatContextMenu")&&!e.target.closest(".chat-more"))closeChatContextMenu();
});
window.addEventListener("resize",closeChatContextMenu);
window.addEventListener("scroll",closeChatContextMenu,true);
$("#deleteChatMenuBtn").onclick=()=>askDeleteChat(state.menuChatId);
$("#confirmDeleteChat").onclick=deleteChatNow;
$("#cancelDeleteChat").onclick=closeModals;
$("#closeDeleteChat").onclick=closeModals;

$("#settingsBtn").onclick=()=>openModal("settings");
$("#characterBtn").onclick=()=>{renderCharacterGrid();openModal("character");};
$("#mediaBtn").onclick=()=>{setMediaTab("image");openModal("media");};
$("#imageTabBtn").onclick=()=>setMediaTab("image");
$("#videoTabBtn").onclick=()=>setMediaTab("video");
$("#generateImageBtn").onclick=generateImage;
$("#generateVideoBtn").onclick=generateVideo;
$$(".close-modal").forEach(b=>b.onclick=closeModals);
el.backdrop.onclick=e=>{if(e.target===el.backdrop)closeModals();};

$$("[data-buy]").forEach(b=>b.onclick=()=>startCheckout(b.dataset.buy));

$("#newChatBtn").onclick=()=>{if(!state.user){openModal("auth");return;}state.current="";currentChat();render();el.sidebar.classList.remove("open");};
$("#chatSearch").oninput=renderHistory;
$("#menuBtn").onclick=()=>el.sidebar.classList.add("open");$("#closeSidebar").onclick=()=>el.sidebar.classList.remove("open");
$("#attachBtn").onclick=()=>{if(!state.user){openModal("auth");return;}el.fileInput.click();};
$("#imageUploadBtn").onclick=()=>{if(!state.user){openModal("auth");return;}el.imageInput.click();};
$("#screenshotBtn").onclick=()=>{if(!state.user){openModal("auth");return;}captureScreenshot();};
el.fileInput.onchange=()=>{addFiles(el.fileInput.files);el.fileInput.value="";};
el.imageInput.onchange=async()=>{for(const f of el.imageInput.files)await addImageFile(f,"upload");el.imageInput.value="";};
el.prompt.addEventListener("paste",addClipboardImages);
const composerDropZone=$("#composerDropZone");
composerDropZone.addEventListener("dragover",e=>{e.preventDefault();composerDropZone.classList.add("drag-over");});
composerDropZone.addEventListener("dragleave",()=>composerDropZone.classList.remove("drag-over"));
composerDropZone.addEventListener("drop",e=>{e.preventDefault();composerDropZone.classList.remove("drag-over");addFiles(e.dataTransfer.files);});
el.prompt.oninput=autoGrow;el.prompt.onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&state.settings.enterToSend){e.preventDefault();send();}};
el.send.onclick=()=>send();
$$(".prompt-card").forEach(b=>b.onclick=()=>send(b.textContent.trim()));
$("#exportBtn").onclick=()=>{
  const c=state.current?state.chats[state.current]:null;if(!c)return showToast("Chưa có chat");
  const txt=["Nova Chat . VN — "+c.title,"",...c.messages.map(m=>(m.role==="user"?"You":"Nova")+":\n"+m.text+"\n")].join("\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([txt],{type:"text/plain"}));a.download="Nova Chat.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);
};

$("#contextMenu").onclick=async e=>{
  const a=e.target.dataset.action,cid=state.menuChatId;if(!a||!cid)return;
  if(a==="rename"){
    const n=prompt("Tên mới:",state.chats[cid]?.title||"New chat");
    if(n?.trim()){state.chats[cid].title=n.trim().slice(0,60);await saveChat(state.chats[cid]);}
  }
  if(a==="delete")await removeChat(cid);
  $("#contextMenu").classList.add("hidden");render();
};
document.addEventListener("click",e=>{if(!e.target.closest("#contextMenu")&&!e.target.classList.contains("more"))$("#contextMenu").classList.add("hidden");});

$("#themeBtn").onclick=()=>{state.settings.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";saveSettings();applyTheme();};
$("#themeSelect").onchange=e=>{state.settings.theme=e.target.value;saveSettings();applyTheme();};
$("#enterToSend").checked=state.settings.enterToSend!==false;$("#enterToSend").onchange=e=>{state.settings.enterToSend=e.target.checked;saveSettings();};
$("#autoSpeak").checked=!!state.settings.autoSpeak;$("#autoSpeak").onchange=e=>{state.settings.autoSpeak=e.target.checked;saveSettings();};

const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if(SR){
  const rec=new SR();rec.lang="vi-VN";rec.interimResults=false;
  rec.onstart=()=>$("#micBtn").classList.add("listening");rec.onend=()=>$("#micBtn").classList.remove("listening");
  rec.onresult=e=>{el.prompt.value+=(el.prompt.value?" ":"")+e.results[0][0].transcript;autoGrow();};
  $("#micBtn").onclick=()=>{if(!state.user)return openModal("auth");rec.start();};
}else $("#micBtn").onclick=()=>showToast("Trình duyệt không hỗ trợ mic");

matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",()=>{if(state.settings.theme==="system")applyTheme();});
window.addEventListener("dragover",e=>e.preventDefault());
window.addEventListener("drop",e=>{e.preventDefault();if(state.user&&e.dataTransfer.files?.length)addFiles(e.dataTransfer.files);});

const params=new URLSearchParams(location.search);
if(params.get("checkout")==="success"){showToast("Thanh toán thành công — đang đồng bộ gói…");history.replaceState({}, "", location.pathname);}
if(params.get("checkout")==="cancel"){showToast("Bạn đã hủy thanh toán.");history.replaceState({}, "", location.pathname);}

applyTheme();setAuthMode("login");setPlanUI("free");render();initFirebase();

if("serviceWorker" in navigator){navigator.serviceWorker.register("/service-worker.js").catch(()=>{});}

applyCharacter();

updateFirebaseModeBadge();

loadPublicPersonalization();
$("#publicPersonalizeBtn")?.addEventListener("click",openPublicPersonalize);
$("#publicClosePersonalize")?.addEventListener("click",closePublicPersonalize);
$("#publicSavePersonalize")?.addEventListener("click",()=>{
  savePublicPersonalization();
  closePublicPersonalize();
  showToast?.("✅ Đã lưu cá nhân hoá.");
});
$("#publicResetPersonalize")?.addEventListener("click",()=>{
  publicPersonalization={...PUBLIC_PERSONAL_DEFAULT};
  localStorage.removeItem(PUBLIC_PERSONAL_KEY);
  applyPublicTypography(publicPersonalization);
  fillPublicPersonalization();
});

function syncPublicColorFromPicker(){
  const c=$("#publicPersonalTextColor").value;
  $("#publicPersonalTextColorHex").value=c;
  updatePublicFontPreview();
}
function syncPublicColorFromHex(){
  const v=$("#publicPersonalTextColorHex").value.trim();
  if(publicValidHexColor(v))$("#publicPersonalTextColor").value=v;
  updatePublicFontPreview();
}

$("#publicPersonalFont")?.addEventListener("change",updatePublicFontPreview);
$("#publicPersonalFontWeight")?.addEventListener("change",updatePublicFontPreview);
$("#publicPersonalTextColor")?.addEventListener("input",syncPublicColorFromPicker);
$("#publicPersonalTextColorHex")?.addEventListener("input",syncPublicColorFromHex);

document.querySelectorAll("[data-public-color]").forEach(btn=>{
  btn.style.background=btn.dataset.publicColor;
  btn.addEventListener("click",()=>{
    $("#publicPersonalTextColor").value=btn.dataset.publicColor;
    $("#publicPersonalTextColorHex").value=btn.dataset.publicColor;
    updatePublicFontPreview();
  });
});

$("#publicResetTextColorBtn")?.addEventListener("click",()=>{
  $("#publicPersonalTextColorHex").value="";
  $("#publicPersonalTextColor").value="#111827";
  updatePublicFontPreview();
});

$("#publicVoicePresetBtn")?.addEventListener("click",openPublicVoicePreset);
$("#publicCloseVoicePreset")?.addEventListener("click",closePublicVoicePreset);

document.querySelectorAll("[data-public-voice]").forEach(btn=>{
  btn.addEventListener("click",async()=>{
    publicVoicePreset=btn.dataset.publicVoice;
    localStorage.setItem("nova_public_voice_preset",publicVoicePreset);
    renderPublicVoicePresets();
    if("speechSynthesis" in window)speechSynthesis.cancel();
    await publicEnsureVoices();
    const p=getPublicVoicePreset();
    await publicSpeakPreset(`Xin chào! Mình là ${p.name.replace(/^[^\s]+\s/,"")}. Mình sẽ nói tự nhiên và rõ ràng hơn.`);
  });
});

$("#publicTestVoicePreset")?.addEventListener("click",()=>{
  const p=getPublicVoicePreset();
  publicSpeakPreset(`Xin chào! Mình là ${p.name.replace(/^[^\s]+\s/,"")}. Đây là giọng nói của mình.`);
});

$("#publicStopVoicePreset")?.addEventListener("click",()=>{
  if("speechSynthesis" in window)speechSynthesis.cancel();
});
renderPublicVoicePresets();
if("speechSynthesis" in window){
  try{speechSynthesis.addEventListener("voiceschanged",publicRefreshVoices)}catch{}
  publicRefreshVoices();
  publicEnsureVoices();
}

$("#publicSaveConversationBtn")?.addEventListener("click",openPublicSaveConversation);
$("#publicShareConversationBtn")?.addEventListener("click",openPublicShareConversation);
$("#publicCloseSaveConversation")?.addEventListener("click",closePublicSaveConversation);
$("#publicCloseShareConversation")?.addEventListener("click",closePublicShareConversation);

document.querySelectorAll("[data-public-export]").forEach(btn=>{
  btn.addEventListener("click",()=>publicExportConversation(btn.dataset.publicExport));
});

$("#publicNativeShare")?.addEventListener("click",publicNativeShareConversation);
$("#publicCopyConversation")?.addEventListener("click",publicCopyCurrentConversation);
$("#publicShareHtml")?.addEventListener("click",()=>publicExportConversation("html"));
$("#publicShareMarkdown")?.addEventListener("click",()=>publicExportConversation("md"));

$("#publicProjectsBtn")?.addEventListener("click",openPublicProjects);
$("#publicLibraryBtn")?.addEventListener("click",()=>openPublicLibrary("all"));
$("#publicHistoryBtn")?.addEventListener("click",()=>openPublicLibrary("chat"));
$("#publicCloseProjects")?.addEventListener("click",closePublicProjects);
$("#publicCloseLibrary")?.addEventListener("click",closePublicLibrary);
$("#publicCreateProjectBtn")?.addEventListener("click",createPublicProject);
$("#publicAssignProjectBtn")?.addEventListener("click",assignPublicCurrentProject);
$("#publicClearProjectFilter")?.addEventListener("click",()=>{
  publicActiveProject="";savePublicProjects();renderHistory();renderPublicProjects();
});
$("#publicLibrarySearch")?.addEventListener("input",renderPublicLibrary);
document.querySelectorAll("[data-public-library-tab]").forEach(btn=>btn.addEventListener("click",()=>{
  publicLibraryTab=btn.dataset.publicLibraryTab;
  document.querySelectorAll("[data-public-library-tab]").forEach(x=>x.classList.toggle("active",x===btn));
  renderPublicLibrary();
}));
