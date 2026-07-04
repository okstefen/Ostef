/* Ostef AI — Studio front-end logic */
const API = "";
const state = {
  health: {},
  characters: [],
  selectedChars: new Set(),
  mode: "text",
  scenes: [],
  imgUrl: null,
  imgData: null,
};

// ── options for the cinematic direction selectors ──
const OPTS = {
  shotType: ["Establishing wide","Wide shot","Medium shot","Close-up","Extreme close-up","Over-the-shoulder","Low angle","High angle","Dutch angle","POV"],
  cameraMove: ["Static","Slow dolly in","Dolly out","Tracking shot","Crane up","Crane down","Handheld","Steadicam follow","Orbit / arc","Whip pan","Slow zoom","Drone reveal"],
  lighting: ["Cinematic golden hour","Soft Rembrandt","High-contrast noir","Neon cyberpunk","Moody low-key","Bright high-key","Volumetric god rays","Blue moonlight","Warm candlelight","Overcast diffused","Backlit silhouette"],
  mood: ["Epic heroic","Tense thriller","Dreamy ethereal","Gritty realistic","Romantic","Mysterious","Dark horror","Uplifting inspirational","Sci-fi wonder","Nostalgic"],
};

// ─────────────── init ───────────────
async function init(){
  buildSelects();
  wireEvents();
  await loadHealth();
  await loadCharacters();
  await loadProject();
  renderScenes();
}

function buildSelects(){
  for(const [id,arr] of Object.entries(OPTS)){
    const el = document.getElementById(id);
    if(!el) continue;
    el.innerHTML = arr.map(o=>`<option>${o}</option>`).join("");
  }
}

// ─────────────── health ───────────────
async function loadHealth(){
  try{
    const r = await fetch(`${API}/api/health`);
    state.health = await r.json();
  }catch{ state.health = {ok:false}; }

  document.getElementById("replicateDot").className = "dot " + (state.health.replicateConnected ? "ok":"warn");
  document.getElementById("replicateDot").title = state.health.replicateConnected ? "Replicate connected" : "Demo mode (add token)";
  document.getElementById("ffmpegDot").className = "dot " + (state.health.ffmpeg ? "ok":"bad");
  document.getElementById("ffmpegDot").title = state.health.ffmpeg ? "ffmpeg ready" : "ffmpeg missing";

  const demo = !state.health.replicateConnected;
  document.getElementById("demoBanner").classList.toggle("hidden", !demo);

  // models
  const sel = document.getElementById("modelSelect");
  sel.innerHTML = "";
  const models = state.health.models || {};
  for(const [id,m] of Object.entries(models)){
    const o = document.createElement("option");
    o.value = id; o.textContent = m.label;
    if(id === state.health.defaultModel) o.selected = true;
    sel.appendChild(o);
  }
}

// ─────────────── characters ───────────────
async function loadCharacters(){
  try{ state.characters = await (await fetch(`${API}/api/characters`)).json(); }
  catch{ state.characters = []; }
  renderCharPicker();
  renderCharList();
}
function renderCharPicker(){
  const wrap = document.getElementById("charPicker");
  if(!state.characters.length){ wrap.innerHTML = `<span class="muted">No characters yet — create some in the Characters tab.</span>`; return; }
  wrap.innerHTML = state.characters.map(c=>{
    const on = state.selectedChars.has(c.id);
    const img = c.referenceUrl ? `<img src="${c.referenceUrl}">` : "";
    return `<div class="chip ${on?'on':''}" data-char="${c.id}">${img}${c.name}</div>`;
  }).join("");
  wrap.querySelectorAll(".chip").forEach(ch=>ch.onclick=()=>{
    const id = ch.dataset.char;
    state.selectedChars.has(id) ? state.selectedChars.delete(id) : state.selectedChars.add(id);
    renderCharPicker();
  });
}
function renderCharList(){
  const wrap = document.getElementById("charList");
  if(!state.characters.length){ wrap.innerHTML = `<p class="muted">No characters created yet.</p>`; return; }
  wrap.innerHTML = state.characters.map(c=>`
    <div class="char-card">
      <button class="del" data-del="${c.id}">✕</button>
      <div class="av" style="background-image:url('${c.referenceUrl||""}')">${c.referenceUrl?"":"🎭"}</div>
      <h3>${c.name}</h3>
      <div class="desc">${c.description||"<i class='muted'>no description</i>"}</div>
      <div class="seed">seed · ${c.seed}</div>
    </div>`).join("");
  wrap.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{
    await fetch(`${API}/api/characters/${b.dataset.del}`,{method:"DELETE"});
    state.selectedChars.delete(b.dataset.del);
    await loadCharacters();
  });
}

// ─────────────── mode switching ───────────────
function setMode(m){
  state.mode = m;
  document.querySelectorAll(".mode").forEach(b=>b.classList.toggle("active", b.dataset.mode===m));
  document.getElementById("imageRow").classList.toggle("hidden", m!=="image");
  document.getElementById("dirGrid").classList.toggle("hidden", m!=="direction");
  const promptEl = document.getElementById("prompt");
  const ph = {text:"A lone astronaut steps onto a glowing alien shore…",
              image:"Animate this image: subtle motion, parallax, cinematic",
              direction:"Describe the action; the direction selectors drive camera + light"}[m];
  promptEl.placeholder = ph;
}

// ─────────────── compose prompt ───────────────
function composePrompt(){
  const base = document.getElementById("prompt").value.trim();
  const parts = [];
  // recurring characters woven into prompt for consistency
  const cast = state.characters.filter(c=>state.selectedChars.has(c.id));
  if(cast.length){
    parts.push("featuring " + cast.map(c=>`${c.name} (${c.description||"recurring character"})`).join(", "));
  }
  if(state.mode==="direction"){
    parts.push(document.getElementById("shotType").value);
    parts.push(document.getElementById("cameraMove").value);
    parts.push(`${document.getElementById("lighting").value} lighting`);
    parts.push(`${document.getElementById("mood").value} mood`);
  } else {
    parts.push("cinematic, volumetric film lighting, shallow depth of field, 35mm film grain, color graded");
  }
  parts.push("ultra-detailed, 8k, photorealistic, professional Hollywood cinematography");
  return (base + ", " + parts.join(", ")).replace(/\s+,/g,",");
}

// ─────────────── generate ───────────────
async function generate(){
  const prompt = composePrompt();
  if(!prompt || prompt.startsWith(",")) return toast("Enter a prompt first","err");
  const btn = document.getElementById("generateBtn");
  const modelId = document.getElementById("modelSelect").value;
  const duration = +document.getElementById("duration").value;
  const aspect = document.getElementById("aspect").value;
  const narration = document.getElementById("narration").value.trim();

  // provisional scene entry
  const scene = {
    id: "sc_"+Date.now(),
    name: `Scene ${state.scenes.length+1}`,
    mode: state.mode,
    prompt: document.getElementById("prompt").value.trim(),
    camera: state.mode==="direction"?document.getElementById("cameraMove").value:"cinematic",
    lighting: state.mode==="direction"?document.getElementById("lighting").value:"film",
    duration, aspect, narration,
    chars: state.characters.filter(c=>state.selectedChars.has(c.id)).map(c=>c.name),
    status:"loading",
  };
  state.scenes.push(scene);
  renderScenes();
  btn.disabled = true; btn.textContent = "⏳ Generating…";

  try{
    const body = { mode:state.mode, prompt, modelId, duration, aspect,
      characterIds:[...state.selectedChars] };
    if(state.mode==="image" && (state.imgUrl||state.imgData)){
      body.imageUrl = state.imgUrl || state.imgData;
    }
    const r = await fetch(`${API}/api/generate`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const data = await r.json();
    if(!r.ok) throw new Error(data.error||"Generation failed");

    scene.demo = !!data.demo;
    scene.urls = data.urls||[];
    scene.cached = data.cached||[];
    scene.status = "ready";
    scene.modelId = modelId;

    // narration (clean audio)
    if(narration){
      try{
        const nr = await fetch(`${API}/api/narration`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:narration})});
        const nd = await nr.json();
        if(nd.url){ scene.narrationUrl = nd.url; }
      }catch{}
    }
    toast(scene.demo ? "Demo render ready (add a token for real video)" : "🎬 Scene generated!");
  }catch(e){
    scene.status = "error"; scene.error = e.message;
    toast(e.message,"err");
  }finally{
    btn.disabled = false; btn.textContent = "⚡ Generate Scene";
    renderScenes(); saveProject();
  }
}

// ─────────────── render scenes ───────────────
function posterFor(scene){
  if(scene.cached && scene.cached[0]) return `<video src="${scene.cached[0]}" muted loop autoplay playsinline></video>`;
  if(scene.urls && scene.urls[0] && /^\/media/.test(scene.urls[0])) return `<video src="${scene.urls[0]}" muted loop autoplay playsinline></video>`;
  if(scene.urls && scene.urls[0]) return `<video src="${scene.urls[0]}" muted loop autoplay playsinline></video>`;
  if(scene.status==="loading") return `<span class="spin"></span>`;
  if(scene.status==="error") return `⚠️`;
  return `🎬`;
}
function renderScenes(){
  const wrap = document.getElementById("sceneList");
  if(!state.scenes.length){ wrap.innerHTML = `<p class="muted center">No scenes yet. Generate your first cinematic shot above.</p>`; return; }
  wrap.innerHTML = state.scenes.map((s,i)=>`
    <div class="scene" data-id="${s.id}">
      <div class="poster">${posterFor(s)}</div>
      <div class="info">
        <div class="ttl">${s.name}
          ${s.demo?'<span class="tag demo">demo</span>':(s.status==='ready'?'<span class="tag gen">ready</span>':'')}
          <span class="tag">${s.mode}</span>
          <span class="tag">${s.duration}s</span>
          ${s.chars.length?`<span class="tag">🎭 ${s.chars.join(", ")}</span>`:''}
        </div>
        <div class="meta-line">${s.camera} · ${s.lighting} · ${s.aspect||"16:9"}${s.narrationUrl?' · 🔊 narration':''}</div>
        <div class="prompt-snip">${s.error?`<span style="color:var(--red)">${s.error}</span>`:(s.prompt||"")}</div>
      </div>
      <div class="actions">
        <button class="btn ghost" data-up="${i}">▲</button>
        <button class="btn ghost" data-down="${i}">▼</button>
        <button class="btn ghost" data-del="${s.id}">🗑</button>
      </div>
    </div>`).join("");
  wrap.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{ state.scenes = state.scenes.filter(x=>x.id!==b.dataset.del); renderScenes(); saveProject(); });
  wrap.querySelectorAll("[data-up]").forEach(b=>b.onclick=()=>move(+b.dataset.up,-1));
  wrap.querySelectorAll("[data-down]").forEach(b=>b.onclick=()=>move(+b.dataset.down,+1));
  updateTotals();
}
function move(i,dir){
  const j=i+dir; if(j<0||j>=state.scenes.length) return;
  [state.scenes[i],state.scenes[j]]=[state.scenes[j],state.scenes[i]];
  renderScenes(); saveProject();
}
function updateTotals(){
  document.getElementById("sceneCount").textContent = state.scenes.length;
  const total = state.scenes.reduce((a,s)=>a+(+s.duration||0),0);
  document.getElementById("timelineTotal").textContent =
    total>=60 ? `${Math.floor(total/60)}m ${total%60}s` : `${total}s`;
}

// ─────────────── render movie ───────────────
async function renderMovie(){
  const usable = state.scenes.filter(s=>(s.cached&&s.cached[0])||(s.urls&&s.urls[0]));
  if(!usable.length) return toast("Generate scenes with media first (cached locally for render).","err");
  const btn = document.getElementById("renderBtn");
  btn.disabled=true; btn.textContent="🎞️ Rendering…";
  const box = document.getElementById("renderResult"); box.classList.remove("hidden");
  box.innerHTML = `<p>Assembling ${usable.length} scenes with ffmpeg… this can take a minute.</p>`;
  try{
    const body = {
      scenes: state.scenes.map(s=>({...s, src:(s.cached&&s.cached[0])||(s.urls&&s.urls[0])})),
      title: document.getElementById("movieTitle").value,
      aspect: document.getElementById("aspect").value,
      addNarration: document.getElementById("addNarration").checked,
      music: document.getElementById("musicUrl").value.trim()||null,
    };
    const r = await fetch(`${API}/api/render`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const d = await r.json();
    if(!r.ok) throw new Error(d.error||"Render failed");
    const mm = Math.floor((d.durationSec||0)/60), ss = Math.round((d.durationSec||0)%60);
    box.innerHTML = `<h3>✅ Movie ready — ${d.sceneCount} scenes · ${mm}m ${ss}s</h3>
      <video src="${d.url}" controls></video>
      <p class="dl"><a href="${d.url}" download>⬇️ Download MP4</a></p>`;
    toast("🎬 Movie rendered!");
  }catch(e){
    box.innerHTML = `<p style="color:var(--red)">${e.message}</p><p class="muted">Tip: EDL export works without ffmpeg.</p>`;
  }finally{ btn.disabled=false; btn.textContent="🎞️ Render MP4"; }
}

// ─────────────── export ───────────────
async function exportEDL(){
  const box = document.getElementById("exportResult"); box.classList.remove("hidden");
  box.innerHTML = `<p>Building timeline…</p>`;
  try{
    const body = {
      scenes: state.scenes.map((s,i)=>({...s, name:`Scene ${i+1}`})),
      title: document.getElementById("movieTitle").value,
    };
    const r = await fetch(`${API}/api/export/edl`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    const d = await r.json();
    if(!r.ok) throw new Error(d.error||"Export failed");
    const mm = Math.floor(d.totalDuration/60), ss = Math.round(d.totalDuration%60);
    box.innerHTML = `<h3>📋 Exported — total ${mm}m ${ss}s</h3>
      <p>
        <a class="dl" href="${d.edl}" download>⬇️ EDL (CMX3600)</a>
        <a class="dl" href="${d.csv}" download>⬇️ Shot list (CSV)</a>
        <a class="dl" href="${d.json}" download>⬇️ Timeline (JSON)</a>
      </p>`;
    toast("Timeline exported!");
  }catch(e){ box.innerHTML = `<p style="color:var(--red)">${e.message}</p>`; }
}

// ─────────────── project persistence ───────────────
async function saveProject(){
  const title = document.getElementById("movieTitle").value;
  await fetch(`${API}/api/project`,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({title,scenes:state.scenes})});
}
async function loadProject(){
  try{
    const p = await (await fetch(`${API}/api/project`)).json();
    if(p.title) document.getElementById("movieTitle").value = p.title;
    if(Array.isArray(p.scenes) && p.scenes.length){ state.scenes = p.scenes; }
  }catch{}
}

// ─────────────── events ───────────────
function wireEvents(){
  document.querySelectorAll(".mode").forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
  document.querySelectorAll(".tab").forEach(t=>t.onclick=()=>{
    document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
    t.classList.add("active");
    document.querySelectorAll(".panel").forEach(p=>p.classList.remove("active"));
    document.getElementById("tab-"+t.dataset.tab).classList.add("active");
  });
  document.getElementById("generateBtn").onclick = generate;
  document.getElementById("addBlankBtn").onclick = ()=>{
    state.scenes.push({id:"sc_"+Date.now(),name:`Scene ${state.scenes.length+1}`,mode:state.mode,
      prompt:"",camera:"cinematic",lighting:"film",duration:+document.getElementById("duration").value,
      aspect:document.getElementById("aspect").value,narration:"",chars:[],status:"blank"});
    renderScenes(); saveProject();
  };
  document.getElementById("saveProjectBtn").onclick = ()=>{ saveProject(); toast("💾 Project saved"); };
  document.getElementById("renderBtn").onclick = renderMovie;
  document.getElementById("exportBtn").onclick = exportEDL;

  // image upload
  document.getElementById("imageFile").onchange = (e)=>{
    const f = e.target.files[0]; if(!f) return;
    const fr = new FileReader();
    fr.onload = ()=>{
      state.imgData = fr.result;
      state.imgUrl = null;
      document.getElementById("imgThumb").style.backgroundImage = `url(${fr.result})`;
    };
    fr.readAsDataURL(f);
  };
  document.getElementById("imageUrl").oninput = (e)=>{
    state.imgUrl = e.target.value.trim()||null;
    if(state.imgUrl) document.getElementById("imgThumb").style.backgroundImage = `url(${state.imgUrl})`;
  };

  // characters
  document.getElementById("addCharBtn").onclick = async ()=>{
    const name = document.getElementById("charName").value.trim();
    if(!name) return toast("Character name required","err");
    const body = {
      name,
      description: document.getElementById("charDesc").value.trim(),
      seed: document.getElementById("charSeed").value || undefined,
    };
    const f = document.getElementById("charImage").files[0];
    if(f){
      const fr = new FileReader();
      await new Promise(res=>{ fr.onload=()=>{ body.imageData = fr.result; res(); }; fr.readAsDataURL(f); });
    }
    await fetch(`${API}/api/characters`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    ["charName","charDesc","charSeed"].forEach(id=>document.getElementById(id).value="");
    document.getElementById("charImage").value="";
    await loadCharacters();
    toast("🎭 Character created");
  };
}

// ─────────────── toast ───────────────
let toastT;
function toast(msg, type){
  let t = document.querySelector(".toast");
  if(!t){ t=document.createElement("div"); t.className="toast"; document.body.appendChild(t); }
  t.className = "toast" + (type==="err"?" err":"");
  t.textContent = msg;
  clearTimeout(toastT); toastT=setTimeout(()=>t.remove(),3200);
}

init();
