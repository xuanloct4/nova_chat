
const { onRequest } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const { defineSecret, defineJsonSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");
const Stripe = require("stripe");
const crypto = require("crypto");

admin.initializeApp();
const db = admin.firestore();

setGlobalOptions({
  region: "asia-southeast1",
  maxInstances: 10,
  memory: "512MiB",
  timeoutSeconds: 60
});

const OPENAI_API_KEY = defineSecret("OPENAI_API_KEY");
const BILLING_CONFIG = defineJsonSecret("BILLING_CONFIG");

const PLANS = {
  free: { limit:20, perMinute:5, model:"gpt-5.4-nano", maxTokens:700, web:false, priceVnd:0 },
  go:   { limit:100, perMinute:10, model:"gpt-5.4-mini", maxTokens:1400, web:false, priceVnd:50000 },
  vip:  { limit:300, perMinute:20, model:"gpt-5.4", maxTokens:2600, web:true, priceVnd:100000 },
  pro:  { limit:1000, perMinute:30, model:"gpt-5.4", maxTokens:4000, web:true, priceVnd:200000 }
};

function sendJson(res,status,obj){
  res.status(status).set("content-type","application/json; charset=utf-8").send(JSON.stringify(obj));
}
function pathOf(req){
  const u=new URL(req.originalUrl||req.url,"https://nova.local");
  return u.pathname.replace(/^\/api/,"/").replace(/\/+$/,"")||"/";
}
function dayKey(){
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}
function minuteKey(){
  const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).formatToParts(new Date());
  const o={};for(const x of p)o[x.type]=x.value;
  return `${o.year}${o.month}${o.day}${o.hour}${o.minute}`;
}

const PREMIUM_CHARACTERS={"aurora": "go", "seraphina": "vip", "orion": "vip", "elysium": "pro", "celestia": "pro"};
const CHARACTER_PLAN_RANK={free:0,go:1,vip:2,pro:3};
function canServerUseCharacter(characterId,plan,owner=false){
  if(owner)return true;
  const need=PREMIUM_CHARACTERS[characterId];
  if(!need)return true;
  return (CHARACTER_PLAN_RANK[safePlan(plan)]||0)>=(CHARACTER_PLAN_RANK[need]||99);
}

function safePlan(v){return PLANS[v]?v:"free";}
function tsMillis(v){
  if(!v)return 0;
  if(typeof v.toMillis==="function")return v.toMillis();
  if(v._seconds)return v._seconds*1000;
  if(v.seconds)return v.seconds*1000;
  return Number(v)||0;
}
async function requireUser(req){
  const h=req.get("authorization")||"";
  if(!h.startsWith("Bearer "))throw Object.assign(new Error("Bạn chưa đăng nhập."),{status:401});
  return admin.auth().verifyIdToken(h.slice(7));
}
async function ensureProfile(decoded){
  const ref=db.doc(`users/${decoded.uid}`);
  const snap=await ref.get();
  if(!snap.exists){
    const p={
      email:decoded.email||null, displayName:decoded.name||null, photoURL:decoded.picture||null,
      plan:"free", billingStatus:"none", billingProvider:"none",
      createdAt:admin.firestore.FieldValue.serverTimestamp(),
      updatedAt:admin.firestore.FieldValue.serverTimestamp()
    };
    await ref.set(p,{merge:true}); return p;
  }
  const data=snap.data()||{};
  const updates={updatedAt:admin.firestore.FieldValue.serverTimestamp()};
  if(decoded.email&&data.email!==decoded.email)updates.email=decoded.email;
  if(decoded.name&&data.displayName!==decoded.name)updates.displayName=decoded.name;
  await ref.set(updates,{merge:true});
  return data;
}

function vipTrialState(profile){
  const ends=tsMillis(profile?.vipTrialEndsAt);
  const active=!!profile?.vipTrialStartedAt && !!ends && ends>Date.now();
  return {
    active,
    used:!!profile?.vipTrialUsed || !!profile?.vipTrialStartedAt,
    endsAt:ends||null
  };
}

async function effectiveProfile(uid,profile){
  const p={...(profile||{})};

  // Xử lý gói payOS hết hạn trước.
  if(p.billingProvider==="payos" && p.plan!=="free"){
    const exp=tsMillis(p.planExpiresAt);
    if(!exp || exp<=Date.now()){
      p.plan="free";p.billingStatus="expired";
      await db.doc(`users/${uid}`).set({
        plan:"free",billingStatus:"expired",updatedAt:admin.firestore.FieldValue.serverTimestamp()
      },{merge:true}).catch(()=>{});
    }
  }

  p.plan=safePlan(p.plan);

  // VIP Trial chỉ nâng quyền tạm thời; không ghi đè gói thật.
  const trial=vipTrialState(p);
  p.vipTrialActive=false;
  if(trial.active && (p.plan==="free" || p.plan==="go")){
    p.plan="vip";
    p.vipTrialActive=true;
  }

  return p;
}
async function profilePayload(uid,profile){
  const p=await effectiveProfile(uid,profile);
  const usageSnap=await db.doc(`users/${uid}/usage/${dayKey()}`).get();
  return {
    plan:p.plan,
    billingStatus:p.billingStatus||"none",
    billingProvider:p.billingProvider||"none",
    planExpiresAt:tsMillis(p.planExpiresAt)||null,
    limit:PLANS[p.plan].limit,
    usedToday:usageSnap.exists?(usageSnap.data().count||0):0,
    webEnabled:PLANS[p.plan].web,
    subscriptionId:p.subscriptionId||null,
    characterId:p.characterId||"nova",
    vipTrialActive:!!p.vipTrialActive,
    vipTrialUsed:vipTrialState(p).used,
    vipTrialEndsAt:vipTrialState(p).endsAt
  };
}
async function consumeQuota(uid,plan){
  const cfg=PLANS[plan], dayRef=db.doc(`users/${uid}/usage/${dayKey()}`), minRef=db.doc(`users/${uid}/rate/${minuteKey()}`);
  await db.runTransaction(async tx=>{
    const [d,m]=await Promise.all([tx.get(dayRef),tx.get(minRef)]);
    const dc=d.exists?(d.data().count||0):0, mc=m.exists?(m.data().count||0):0;
    if(dc>=cfg.limit)throw Object.assign(new Error(`Bạn đã dùng hết ${cfg.limit} tin nhắn hôm nay.`),{status:429});
    if(mc>=cfg.perMinute)throw Object.assign(new Error(`Bạn đang gửi quá nhanh. Gói ${plan.toUpperCase()} cho tối đa ${cfg.perMinute} tin/phút.`),{status:429});
    tx.set(dayRef,{count:dc+1,updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
    tx.set(minRef,{count:mc+1,updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
  });
}
async function refundQuota(uid){
  const ref=db.doc(`users/${uid}/usage/${dayKey()}`);
  await db.runTransaction(async tx=>{const s=await tx.get(ref);if(s.exists)tx.update(ref,{count:Math.max(0,(s.data().count||0)-1)});}).catch(()=>{});
}
function buildOpenAIInput(messages){
  const out=[];
  for(const m of (messages||[]).slice(-30)){
    if(m.role==="assistant"){out.push({role:"assistant",content:[{type:"output_text",text:String(m.text||"")}]});continue;}
    const content=[{type:"input_text",text:String(m.text||"")}];
    for(const f of (m.files||[])){
      const du=String(f.dataUrl||"");
      if(du.startsWith("data:image/")&&du.length<2_900_000)content.push({type:"input_image",image_url:du});
      else if(f.name)content[0].text+=`\n[Attached file: ${String(f.name).slice(0,120)}. Binary contents not sent.]`;
    }
    out.push({role:"user",content});
  }
  return out;
}
function extractOutputText(data){
  if(typeof data.output_text==="string"&&data.output_text)return data.output_text;
  const arr=[];for(const item of (data.output||[]))for(const c of (item.content||[]))if(c.type==="output_text"&&c.text)arr.push(c.text);
  return arr.join("\n").trim();
}
async function callOpenAI(messages,plan,webSearch){
  const p=PLANS[plan];
  const payload={
    model:p.model,
    instructions:"You are Nova, a capable multilingual AI assistant. Reply in the user's language unless asked otherwise. Be helpful, clear, and safe. For math, logic, code, analysis, or multi-step tasks: solve the actual problem, verify constraints and numbers, and give a specific correct answer instead of a vague overview. For complex questions, think carefully before answering. If uncertain, say so clearly instead of guessing.",
    input:buildOpenAIInput(messages), max_output_tokens:p.maxTokens
  };
  if(webSearch&&p.web)payload.tools=[{type:"web_search_preview"}];
  const r=await fetch("https://api.openai.com/v1/responses",{
    method:"POST",headers:{"authorization":`Bearer ${OPENAI_API_KEY.value()}`,"content-type":"application/json"},body:JSON.stringify(payload)
  });
  const data=await r.json();
  if(!r.ok)throw new Error(data?.error?.message||"AI request failed");
  return extractOutputText(data)||"Nova không trả về nội dung.";
}


function validImageSize(v){return ["1024x1024","1536x1024","1024x1536"].includes(v)?v:"1024x1024";}
function validImageQuality(v){return ["low","medium","high"].includes(v)?v:"medium";}
function validVideoSeconds(v){return ["4","8","12"].includes(String(v))?String(v):"8";}
function validVideoSize(v){return ["1280x720","720x1280"].includes(v)?v:"1280x720";}
function validVideoModel(v){return ["sora-2","sora-2-pro"].includes(v)?v:"sora-2";}
async function generateOpenAIImage(prompt,size,quality){
  const r=await fetch("https://api.openai.com/v1/images/generations",{
    method:"POST",
    headers:{"authorization":`Bearer ${OPENAI_API_KEY.value()}`,"content-type":"application/json"},
    body:JSON.stringify({model:"gpt-image-2",prompt:String(prompt).slice(0,32000),size:validImageSize(size),quality:validImageQuality(quality)})
  });
  const data=await r.json();
  if(!r.ok)throw Object.assign(new Error(data?.error?.message||"Image generation failed"),{status:r.status});
  const item=data?.data?.[0]||{};
  if(item.b64_json)return {dataUrl:`data:image/png;base64,${item.b64_json}`};
  if(item.url)return {url:item.url};
  throw new Error("Image API không trả về ảnh.");
}
async function startOpenAIVideo(prompt,seconds,size,model){
  const r=await fetch("https://api.openai.com/v1/videos",{
    method:"POST",
    headers:{"authorization":`Bearer ${OPENAI_API_KEY.value()}`,"content-type":"application/json"},
    body:JSON.stringify({
      model:validVideoModel(model),
      prompt:String(prompt).slice(0,32000),
      seconds:validVideoSeconds(seconds),
      size:validVideoSize(size)
    })
  });
  const data=await r.json();
  if(!r.ok)throw Object.assign(new Error(data?.error?.message||"Video generation failed"),{status:r.status});
  return data;
}
async function getOpenAIVideo(id){
  const r=await fetch(`https://api.openai.com/v1/videos/${encodeURIComponent(id)}`,{
    headers:{"authorization":`Bearer ${OPENAI_API_KEY.value()}`}
  });
  const data=await r.json();
  if(!r.ok)throw Object.assign(new Error(data?.error?.message||"Video status failed"),{status:r.status});
  return data;
}
async function proxyOpenAIVideoContent(id,res){
  const r=await fetch(`https://api.openai.com/v1/videos/${encodeURIComponent(id)}/content`,{
    headers:{"authorization":`Bearer ${OPENAI_API_KEY.value()}`}
  });
  if(!r.ok){
    let msg="Không tải được video.";try{const d=await r.json();msg=d?.error?.message||msg}catch{}
    return sendJson(res,r.status,{error:msg});
  }
  const arr=await r.arrayBuffer();
  res.status(200)
    .set("content-type",r.headers.get("content-type")||"video/mp4")
    .set("cache-control","private, max-age=300")
    .send(Buffer.from(arr));
}

/* ---------------- Stripe subscription adapter ---------------- */
function stripePlanFromPrice(priceId,cfg){
  if(priceId===cfg.priceGo)return "go";if(priceId===cfg.priceVip)return "vip";if(priceId===cfg.pricePro)return "pro";return "free";
}
function stripePriceForPlan(plan,cfg){
  if(plan==="go")return cfg.priceGo;if(plan==="vip")return cfg.priceVip;if(plan==="pro")return cfg.pricePro;return null;
}
async function getOrCreateStripeCustomer(stripe,decoded,profile){
  if(profile.stripeCustomerId)return profile.stripeCustomerId;
  const customer=await stripe.customers.create({email:decoded.email||undefined,name:decoded.name||undefined,metadata:{uid:decoded.uid}});
  await db.doc(`users/${decoded.uid}`).set({stripeCustomerId:customer.id,updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
  return customer.id;
}
async function applyStripeSubscription(sub,cfg,eventType){
  const uid=sub.metadata?.uid;if(!uid)return;
  const priceId=sub.items?.data?.[0]?.price?.id||"";
  let plan=stripePlanFromPrice(priceId,cfg), status=sub.status||"unknown";
  if(!["active","trialing"].includes(status)||eventType==="customer.subscription.deleted")plan="free";
  await db.doc(`users/${uid}`).set({
    plan,billingProvider:"stripe",billingStatus:status,planExpiresAt:null,
    subscriptionId:sub.id||null,stripeCustomerId:typeof sub.customer==="string"?sub.customer:sub.customer?.id||null,
    subscriptionPriceId:priceId||null,cancelAtPeriodEnd:!!sub.cancel_at_period_end,
    updatedAt:admin.firestore.FieldValue.serverTimestamp()
  },{merge:true});
}
async function handleStripeWebhook(req,res,billing){
  const cfg=billing.stripe;if(!cfg)return sendJson(res,404,{error:"Stripe not configured"});
  const stripe=new Stripe(cfg.secretKey), sig=req.get("stripe-signature");
  if(!sig)return sendJson(res,400,{error:"Missing Stripe-Signature"});
  let event;try{event=stripe.webhooks.constructEvent(req.rawBody,sig,cfg.webhookSecret);}catch{return sendJson(res,400,{error:"Invalid Stripe signature"});}
  const eventRef=db.doc(`paymentEvents/stripe_${event.id}`);
  try{await eventRef.create({provider:"stripe",type:event.type,receivedAt:admin.firestore.FieldValue.serverTimestamp()});}
  catch(e){if(e.code===6||/already exists/i.test(e.message||""))return sendJson(res,200,{received:true,duplicate:true});throw e;}
  if(["customer.subscription.created","customer.subscription.updated","customer.subscription.deleted"].includes(event.type)){
    await applyStripeSubscription(event.data.object,cfg,event.type);
  }else if(event.type==="checkout.session.completed"){
    const s=event.data.object;if(s.mode==="subscription"&&s.subscription){const sub=await stripe.subscriptions.retrieve(s.subscription);await applyStripeSubscription(sub,cfg,event.type);}
  }else if(event.type==="invoice.payment_failed"){
    const inv=event.data.object;if(inv.subscription){const sub=await stripe.subscriptions.retrieve(inv.subscription);const uid=sub.metadata?.uid;if(uid)await db.doc(`users/${uid}`).set({billingStatus:"past_due",updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});}
  }
  await eventRef.set({processedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
  return sendJson(res,200,{received:true});
}

/* ---------------- payOS Vietnam one-time 30-day adapter ---------------- */
function hmacHex(key,text){return crypto.createHmac("sha256",key).update(text).digest("hex");}
function paymentRequestSignature(data,checksumKey){
  const s=`amount=${data.amount}&cancelUrl=${data.cancelUrl}&description=${data.description}&orderCode=${data.orderCode}&returnUrl=${data.returnUrl}`;
  return hmacHex(checksumKey,s);
}
function sortObj(o){
  return Object.keys(o||{}).sort().reduce((a,k)=>(a[k]=o[k],a),{});
}
function payosQueryString(o){
  return Object.keys(sortObj(o)).map(k=>{
    let v=o[k];
    if(v===null||v===undefined||v==="undefined"||v==="null")v="";
    if(Array.isArray(v))v=JSON.stringify(v.map(x=>x&&typeof x==="object"?sortObj(x):x));
    return `${k}=${v}`;
  }).join("&");
}
function verifyPayosWebhook(body,checksumKey){
  if(!body?.data||!body?.signature)return false;
  const expected=hmacHex(checksumKey,payosQueryString(body.data));
  const a=Buffer.from(expected),b=Buffer.from(String(body.signature));
  return a.length===b.length&&crypto.timingSafeEqual(a,b);
}
async function createPayosCheckout(decoded,plan,billing){
  const cfg=billing.payos;if(!cfg)throw Object.assign(new Error("payOS chưa được cấu hình."),{status:500});
  const amount=PLANS[plan].priceVnd;
  const orderCode=Date.now()*100+crypto.randomInt(10,99);
  const description=`Nova ${plan.toUpperCase()} ${decoded.uid.slice(0,5)}`.slice(0,25);
  const data={
    orderCode,amount,description,
    cancelUrl:`${billing.appUrl}/?checkout=cancel`,
    returnUrl:`${billing.appUrl}/?checkout=success`,
    items:[{name:`Nova ${plan.toUpperCase()} 30 days`,quantity:1,price:amount}]
  };
  data.signature=paymentRequestSignature(data,cfg.checksumKey);
  await db.doc(`payosOrders/${orderCode}`).set({
    uid:decoded.uid,plan,amount,status:"pending",durationDays:30,
    createdAt:admin.firestore.FieldValue.serverTimestamp()
  });
  const r=await fetch("https://api-merchant.payos.vn/v2/payment-requests",{
    method:"POST",
    headers:{"content-type":"application/json","x-client-id":cfg.clientId,"x-api-key":cfg.apiKey},
    body:JSON.stringify(data)
  });
  const out=await r.json();
  if(!r.ok||out.code!=="00"){
    await db.doc(`payosOrders/${orderCode}`).set({status:"create_failed",providerResponse:out},{merge:true});
    throw Object.assign(new Error(out.desc||"Không tạo được link payOS."),{status:502});
  }
  await db.doc(`payosOrders/${orderCode}`).set({paymentLinkId:out.data?.paymentLinkId||null,checkoutUrl:out.data?.checkoutUrl||null},{merge:true});
  return out.data?.checkoutUrl;
}
async function handlePayosWebhook(req,res,billing){
  const cfg=billing.payos;if(!cfg)return sendJson(res,404,{error:"payOS not configured"});
  const body=req.body||{};
  if(!verifyPayosWebhook(body,cfg.checksumKey))return sendJson(res,400,{error:"Invalid payOS signature"});
  const d=body.data||{}, orderCode=String(d.orderCode||"");
  if(!orderCode)return sendJson(res,400,{error:"Missing orderCode"});
  const eventId=`payos_${orderCode}_${String(d.reference||d.paymentLinkId||"event").replace(/[^a-zA-Z0-9_-]/g,"").slice(0,80)}`;
  const eventRef=db.doc(`paymentEvents/${eventId}`);
  try{await eventRef.create({provider:"payos",receivedAt:admin.firestore.FieldValue.serverTimestamp()});}
  catch(e){if(e.code===6||/already exists/i.test(e.message||""))return sendJson(res,200,{received:true,duplicate:true});throw e;}

  const orderRef=db.doc(`payosOrders/${orderCode}`);
  await db.runTransaction(async tx=>{
    const orderSnap=await tx.get(orderRef);
    if(!orderSnap.exists)throw Object.assign(new Error("Unknown payOS order"),{status:404});
    const order=orderSnap.data();
    if(order.status==="paid")return;
    if(Number(d.amount)!==Number(order.amount))throw Object.assign(new Error("Payment amount mismatch"),{status:400});
    if(!(body.success===true&&String(d.code)==="00")){tx.set(orderRef,{status:"failed",webhook:d},{merge:true});return;}
    const userRef=db.doc(`users/${order.uid}`), userSnap=await tx.get(userRef), user=userSnap.data()||{};
    const now=Date.now(), currentExp=(user.billingProvider==="payos"?tsMillis(user.planExpiresAt):0);
    const base=Math.max(now,currentExp);
    const expires=admin.firestore.Timestamp.fromMillis(base+(order.durationDays||30)*24*60*60*1000);
    tx.set(userRef,{
      plan:safePlan(order.plan),billingProvider:"payos",billingStatus:"paid",planExpiresAt:expires,
      lastPayosOrderCode:Number(orderCode),updatedAt:admin.firestore.FieldValue.serverTimestamp()
    },{merge:true});
    tx.set(orderRef,{status:"paid",paidAt:admin.firestore.FieldValue.serverTimestamp(),reference:d.reference||null},{merge:true});
  });
  await eventRef.set({processedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
  return sendJson(res,200,{received:true});
}

exports.api = onRequest(
  {secrets:[OPENAI_API_KEY,BILLING_CONFIG]},
  async (req,res)=>{
    try{
      const p=pathOf(req);
      if(req.method==="OPTIONS"){res.status(204).send("");return;}
      if(p==="/health"&&req.method==="GET")return sendJson(res,200,{ok:true,service:"Nova Secure API"});
      const billing=BILLING_CONFIG.value();

      if(p==="/billing/stripe-webhook"&&req.method==="POST")return handleStripeWebhook(req,res,billing);
      if(p==="/billing/payos-webhook"&&req.method==="POST")return handlePayosWebhook(req,res,billing);

      const decoded=await requireUser(req);
      const owner=false;
      const stored=await ensureProfile(decoded);
      const profile=await effectiveProfile(decoded.uid,stored);

      if(p==="/me"&&req.method==="GET")return sendJson(res,200,await profilePayload(decoded.uid,profile));

      if(p==="/chat"&&req.method==="POST"){
        const body=req.body||{};
        if(JSON.stringify(body).length>6_000_000)return sendJson(res,413,{error:"Tin nhắn/file quá lớn."});
        const freshStored=(await db.doc(`users/${decoded.uid}`).get()).data()||profile;
        const fresh=await effectiveProfile(decoded.uid,freshStored), plan=safePlan(fresh.plan);
        await consumeQuota(decoded.uid,plan);
        try{
          const text=await callOpenAI(body.messages||[],plan,!!body.webSearch);
          return sendJson(res,200,{text,profile:await profilePayload(decoded.uid,fresh)});
        }catch(e){await refundQuota(decoded.uid);throw e;}
      }

      if(p==="/media/image"&&req.method==="POST"){
        const prompt=String(req.body?.prompt||"").trim();
        if(!prompt)return sendJson(res,400,{error:"Bạn chưa nhập mô tả ảnh."});
        const out=await generateOpenAIImage(prompt,req.body?.size,req.body?.quality);
        return sendJson(res,200,out);
      }

      if(p==="/media/video"&&req.method==="POST"){
        const prompt=String(req.body?.prompt||"").trim();
        if(!prompt)return sendJson(res,400,{error:"Bạn chưa nhập mô tả video."});
        const out=await startOpenAIVideo(prompt,req.body?.seconds,req.body?.size,req.body?.model);
        return sendJson(res,200,{id:out.id,status:out.status,progress:out.progress||0,model:out.model});
      }

      if(p==="/media/video-status"&&req.method==="GET"){
        const u=new URL(req.originalUrl||req.url,"https://nova.local");
        const id=String(u.searchParams.get("id")||"");
        if(!/^video_[A-Za-z0-9_-]+$/.test(id))return sendJson(res,400,{error:"Video ID không hợp lệ."});
        const out=await getOpenAIVideo(id);
        return sendJson(res,200,{id:out.id,status:out.status,progress:out.progress||0,error:out.error||null});
      }

      if(p==="/media/video-content"&&req.method==="GET"){
        const u=new URL(req.originalUrl||req.url,"https://nova.local");
        const id=String(u.searchParams.get("id")||"");
        if(!/^video_[A-Za-z0-9_-]+$/.test(id))return sendJson(res,400,{error:"Video ID không hợp lệ."});
        return proxyOpenAIVideoContent(id,res);
      }

      if(p==="/trial/vip"&&req.method==="POST"){
        const userRef=db.doc(`users/${decoded.uid}`);

        await db.runTransaction(async tx=>{
          const snap=await tx.get(userRef);
          const u=snap.exists?snap.data():{};
          const realPlan=safePlan(u.plan);

          if(realPlan==="vip" || realPlan==="pro"){
            const err=new Error("Bạn đã có VIP/Pro nên không cần dùng thử VIP.");
            err.status=409;
            throw err;
          }

          const now=Date.now();
          const existingEnd=tsMillis(u.vipTrialEndsAt);
          if(u.vipTrialUsed || u.vipTrialStartedAt || existingEnd){
            const active=existingEnd&&existingEnd>now;
            const err=new Error(active?"VIP Trial của bạn đang hoạt động.":"Tài khoản này đã dùng VIP Trial.");
            err.status=409;
            throw err;
          }

          const start=admin.firestore.Timestamp.fromMillis(now);
          const end=admin.firestore.Timestamp.fromMillis(now+7*24*60*60*1000);

          tx.set(userRef,{
            vipTrialUsed:true,
            vipTrialStartedAt:start,
            vipTrialEndsAt:end,
            updatedAt:admin.firestore.FieldValue.serverTimestamp()
          },{merge:true});
        });

        const fresh=(await userRef.get()).data()||profile;
        return sendJson(res,200,{
          ok:true,
          profile:await profilePayload(decoded.uid,fresh)
        });
      }

      if(p.startsWith("/chats/")&&req.method==="DELETE"){
        const chatId=decodeURIComponent(p.slice("/chats/".length)).trim();
        if(!chatId || chatId.includes("/") || chatId.length>160){
          return sendJson(res,400,{error:"Chat ID không hợp lệ."});
        }
        await db.doc(`users/${decoded.uid}/chats/${chatId}`).delete();
        return sendJson(res,200,{ok:true});
      }

      if(p==="/character/set"&&req.method==="POST"){
        const allowedIds=new Set([
          "nova","luna","aria","kai","sol","yuki","ivy","rex","mira","leo","zoe","axel","sky","nox","lumi",
          "aurora","seraphina","orion","elysium","celestia"
        ]);
        const characterId=String(req.body?.characterId||"");
        if(!allowedIds.has(characterId))return sendJson(res,400,{error:"Nhân vật không hợp lệ."});
        if(!canServerUseCharacter(characterId,profile.plan,owner)){
          const need=PREMIUM_CHARACTERS[characterId]?.toUpperCase()||"gói cao hơn";
          return sendJson(res,403,{error:`Nhân vật này cần gói ${need}.`});
        }
        await db.doc(`users/${decoded.uid}`).set({
          characterId,
          updatedAt:admin.firestore.FieldValue.serverTimestamp()
        },{merge:true});
        const fresh=(await db.doc(`users/${decoded.uid}`).get()).data()||profile;
        return sendJson(res,200,{ok:true,profile:await profilePayload(decoded.uid,fresh,owner)});
      }

      if(p==="/billing/checkout"&&req.method==="POST"){
        if(!decoded.email_verified)return sendJson(res,403,{error:"Hãy xác minh email trước khi thanh toán."});
        const plan=safePlan(req.body?.plan);if(plan==="free")return sendJson(res,400,{error:"Free không cần thanh toán."});
        const provider=(billing.provider||"payos").toLowerCase();

        if(provider==="payos"){
          const url=await createPayosCheckout(decoded,plan,billing);
          return sendJson(res,200,{url,provider:"payos"});
        }
        if(provider==="stripe"){
          const cfg=billing.stripe;if(!cfg)return sendJson(res,500,{error:"Stripe chưa cấu hình."});
          const price=stripePriceForPlan(plan,cfg);if(!price)return sendJson(res,500,{error:`Chưa cấu hình Stripe Price cho ${plan.toUpperCase()}.`});
          const stripe=new Stripe(cfg.secretKey),customer=await getOrCreateStripeCustomer(stripe,decoded,profile);
          const session=await stripe.checkout.sessions.create({
            mode:"subscription",customer,line_items:[{price,quantity:1}],
            success_url:`${billing.appUrl}/?checkout=success`,cancel_url:`${billing.appUrl}/?checkout=cancel`,
            client_reference_id:decoded.uid,allow_promotion_codes:true,subscription_data:{metadata:{uid:decoded.uid,plan}}
          });
          return sendJson(res,200,{url:session.url,provider:"stripe"});
        }
        return sendJson(res,500,{error:"Payment provider không hợp lệ."});
      }

      if(p==="/billing/portal"&&req.method==="POST"){
        if((billing.provider||"payos").toLowerCase()!=="stripe"){
          return sendJson(res,400,{error:"payOS dùng gói 30 ngày; hãy chọn gói để gia hạn hoặc đổi gói."});
        }
        const cfg=billing.stripe, fresh=(await db.doc(`users/${decoded.uid}`).get()).data()||profile;
        if(!fresh.stripeCustomerId)return sendJson(res,400,{error:"Tài khoản chưa có hồ sơ Stripe."});
        const stripe=new Stripe(cfg.secretKey);
        const portal=await stripe.billingPortal.sessions.create({customer:fresh.stripeCustomerId,return_url:billing.appUrl});
        return sendJson(res,200,{url:portal.url});
      }

      return sendJson(res,404,{error:"Not found"});
    }catch(e){
      console.error(e);return sendJson(res,e.status||500,{error:e.message||"Server error"});
    }
  }
);
