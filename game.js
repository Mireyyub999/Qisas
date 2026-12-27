"use strict";

const $ = id => document.getElementById(id);
const canvas = $("scene"),
  ctx = canvas.getContext("2d");
const MENU = 0,
  PHASE_1_SURVIVAL = 1,
  PHASE_2_ACTION = 2,
  PHASE_3_GOD_SIM = 3;
const chapters = ["SON SIĞINACAQ", "I   /   Qaranlıqdan qaçış", "II   /   Əks-hücum və təmizləmə", "III   /   Dünyanı sıfırdan yarat"];
const {
  sin,
  cos,
  atan2,
  hypot,
  PI,
  floor,
  min,
  max,
  random
} = Math;
const tau = PI * 2,
  rand = n => floor(random() * n),
  clamp = (x, a, b) => max(a, min(b, x));
const dist = (a, b) => hypot(a.x - b.x, a.y - b.y);
const towards = (a, b) => atan2(b.y - a.y, b.x - a.x);
let state = MENU,
  time = 0,
  debug = false,
  notice = 0,
  mouse = {
    x: 720,
    y: 360
  },
  down = false;
let profile = {
  name: "Sağ qalan",
  level: 0,
  best: 0,
  unlocked: false,
  saved: false
};
const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
const keys = new Set(),
  panel = $("panel");
const offline = true;
// A name check is a convenience gate, not account authentication.
let ownerMode=false, slot="", signingIn=false;
async function identify(name){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(name));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
async function api(route,data){
  if(route==="leaderboard"){
    const rows=[];
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);
      if(!/^qisas\.[a-f0-9]{64}\.player$/.test(key))continue;
      const row=JSON.parse(localStorage.getItem(key));
      if(row?.best)rows.push(row);
    }
    return rows.sort((a,b)=>b.best-a.best).slice(0,10);
  }
  const isWorld=route.includes("world");
  const key="qisas."+slot+(isWorld?".world":".player");
  if(data)localStorage.setItem(key,JSON.stringify(isWorld?data:profile));
  return JSON.parse(localStorage.getItem(key)||"null");
}
function canSkip(){
  return ownerMode && (state===1||state===2) && !finished;
}
function story(){
  debug=false;
  modal("I  /  Son siqnal",[
    "Aylinin siqnalı kəsildi. Stansiyanın girişindəki yaşıl işıq hələ yanır.",
    "Hər materialdan iki ədəd topla və yaşıl çıxışa çat. İşıq və qaçış səsi mutantları cəlb edir.",
    touchUI()?"Solda hərəkət et, qaçmaq üçün kənara çək. Sağda fənəri yönəlt.":"WASD · Hərəkət     Shift · Qaçış     F · Fənər     Esc · Fasilə"
  ],[["Tunelə en",()=>start(false)],back]);
}
async function login(raw){
  if(signingIn)return;
  signingIn=true;
  try{
    const name=raw.trim()||"Sağ qalan";
    slot=await identify(name);
    ownerMode=raw===name&&slot==="2e5094612e6acc10b43b0a31e0fe2273f3508a0e97f19d355ee6ecf688684f85";
    if(!ownerMode&&raw!==name)slot=await identify(raw);
    profile={best:0,level:0,unlocked:false,saved:false,name:ownerMode?"Yaradıcı":name};
    const old=JSON.parse(localStorage.getItem("qisas.player")||"null");
    const saved=await api("progress");
    if(saved)Object.assign(profile,saved);
    else if(old?.name===name&&raw===name)Object.assign(profile,old);
    if((ownerMode||old?.name===name&&profile.unlocked)&&!localStorage.getItem("qisas."+slot+".world")){
      const legacy=localStorage.getItem("qisas.world");
      if(legacy)await api("save-world",JSON.parse(legacy));
    }
    profile.saved=!!localStorage.getItem("qisas."+slot+".world");
    updateMenu();
    if(ownerMode||profile.unlocked){
      const actions=[["Hekayəyə başla",story]];
      if(profile.saved)actions.push(["Dünyanı yüklə",loadWorld]);
      actions.push(["Yeni dünya",()=>$("newWorld").onclick()],back);
      modal(ownerMode?"Yaradıcı rejimi":"Toxum anbarı", [ownerMode?"Hekayədə mərhələləri keçə bilərsən. Sınaq xalları qeydə alınmır.":"Kraliçanı məğlub etmisən. Yeni dünya qura bilərsən."],actions);
    }else story();
  }catch{toast("Giriş alınmadı. Brauzerin yaddaş icazəsini yoxla.")}
  finally{signingIn=false}
}

function toast(msg, seconds = 3) {
  $("message").textContent = msg;
  notice = seconds;
}

function release() {
  resetPads();
  keys.clear();
  down = false;
}

// Recorded scenes are local assets, independent of system text-to-speech voices.
const storyVoice=$("storyVoice");
const scenes=new Map([
  ["I  /  Son siqnal","signal"],
  ["II  /  7-ci stansiya","station"],
  ["Kraliça məğlub oldu","queen"],
  ["Qaranlıq səni uddu","lost"],
  ["III  /  Sahilə qayıdış","shore"],
  ["Epilog  /  Yeni Bakı","epilogue"]
]);
let narrationQueue=[];
function stopNarration(){
  narrationQueue=[];
  storyVoice.pause();
  storyVoice.onended=null;
  storyVoice.onerror=null;
}
function nextReport(){
  if(!narrationQueue.length||muted)return;
  storyVoice.src="./"+narrationQueue.shift()+".mp3";
  storyVoice.onended=nextReport;
  storyVoice.onerror=nextReport;
  storyVoice.play().catch(()=>{});
}
function reportEvent(id){
  if(muted)return;
  narrationQueue.push(id);
  if(storyVoice.paused||storyVoice.ended)nextReport();
}
function readScene(id){
  if(!id||muted)return;
  const player=document.createElement("audio");
  player.controls=true;
  player.setAttribute("aria-label","Hekayəni dinlə");
  player.src="./"+id+".mp3";
  panel.append(player);
  player.play().catch(()=>{ /* Native play control remains available. */ });
}

function modal(title, body, actions) {
  stopNarration();
  release();
  panel.replaceChildren();
  function add(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    panel.append(el);
    return el;
  }
  add("h2", title);
  for (const line of body) add("p", line);
  for (const [text, action] of actions) {
    add("button", text).onclick = () => {
      panel.querySelector("audio")?.pause();
      panel.close();
      action();
    };
  }
  panel.showModal();
  readScene(scenes.get(title));
}
panel.oncancel = e => e.preventDefault();
const back = ["Geri", () => {}];

function updateMenu() {
  $("gen").textContent = slot?"GEN SƏVİYYƏSİ  /  " + profile.level:"BAKI  /  2097";
  $("record").textContent = slot?"REKORD  /  " + profile.best:"ÜÇ FƏSİL  ·  BİR ŞƏHƏR";
  $("resume").hidden = !(ownerMode||profile.unlocked)||!profile.saved;
  $("newWorld").hidden = !(ownerMode||profile.unlocked);
}

function change(next) {
  stopNarration();
  release();
  state = next;
  document.body.dataset.phase=String(next);
  toast("");
  $("menu").hidden = $("foot").hidden = state !== MENU;
  $("pause").hidden = !state;
  $("hud").hidden = $("pads").hidden = state !== 1 && state !== 2;
  $("swap").hidden = state !== 2;
  $("fireLabel").textContent = state === 2 ? "Atəş" : "Nişan";
  $("craft").hidden = state !== 2;
  $("tools").hidden = $("council").hidden = state !== 3;
  $("label").textContent = chapters[state] + (debug && state ? "  •  Sınaq" : "");
  if(!state){
    ownerMode=false;slot="";
    profile={name:"Sağ qalan",best:0,level:0,unlocked:false,saved:false};
  }
  $("skip").hidden=!canSkip();
  $("skip").textContent = state === 3 ? "«  Çıxış" : "»  Mərhələni keç";
  canvas.parentElement.classList.toggle("play", !!state);
  canvas.classList.remove("flash");
  void canvas.offsetWidth;
  canvas.classList.add("flash");
  if (!state) updateMenu();
}

function pause() {
  if (!state || panel.open) return;
  modal("Fasilə", [state === 3 ? "Çıxmazdan əvvəl dünyanı yadda saxla." : "Menyuya qayıtsan, bu yürüş bitəcək."], [["Davam et", () => {}], ["Baş menyu", () => change(MENU)]]);
}
$("pause").onclick = pause;
$("guide").onclick = () => modal("İdarəetmə", [touchUI()?"Sol düyməni sürüşdürərək hərəkət et, qaçmaq üçün kənara çək. Sağ düymə ilə fənəri yönəlt.":"WASD və ya oxlar ilə hərəkət et. Siçanla nişan al. Shift ilə qaç. F ilə fənəri söndür və enerjini bərpa et. İşıq və səs tarakanları cəlb edir.", "Hər növdən iki nümunə topla və sağ yuxarıdakı yaşıl çıxışa çat. Əşyaları yaxınlaşanda götürürsən.", touchUI()?"Emalatxanada silah hazırla. Atəş düyməsini basılı saxla və sürüşdürərək nişan al. İki yuvanı və kraliçanı məhv et.":"C ilə silah hazırla. 1, 2, 3 ilə seç və siçanın sol düyməsi ilə istifadə et. İki yuvanı təmizlə və kraliçanı öldür.", "Yaradıcı rejimində alət seçib xəritəyə çək. Meşə və yağış çirklənməni azaldır. Esc ilə fasilə ver."], [back]);
$("rank").onclick = async () => {
  try {
    const list = await api("leaderboard");
    if (!state) modal(offline ? "Yerli rekord" : "Ən yaxşı oyunçular", list.length ? list.map((p, i) => i + 1 + ".  " + p.name + "  —  " + p.best) : ["İlk rekordu sən vur."], [back]);
  } catch {
    toast("Reytinq əlçatan deyil.");
  }
};
const cinema=$("cinema"),film=$("film");
let watched=false;
function showFilm(){
  if(cinema.open||panel.open||state)return;
  cinema.showModal();
  film.muted=muted;
  if(master)master.gain.value=0;
  // Stay edge-to-edge even in embedded browsers without native fullscreen.
  const screenBox=$("screen");
  try {
    if(screenBox.requestFullscreen)screenBox.requestFullscreen().catch(()=>{});
    else if(screenBox.webkitRequestFullscreen)screenBox.webkitRequestFullscreen();
    else if(film.webkitEnterFullscreen && film.readyState>=1)film.webkitEnterFullscreen();
  } catch { /* Inline playback still occupies the viewport. */ }
  film.currentTime=0;
  film.play().catch(()=>{ if(film.error)filmFailed() });
}
function filmFailed(){
  if(!cinema.open)return;
  cinema.close();
  modal("Son siqnal",["Bakı, 2097. Zəhər çənləri çatlayanda şəhərin işıqları söndü. Nəhəng tarakanlar tunellərdən çıxdı.","Radioda bacın Aylinin səsini eşitdin. «Yeddinci stansiyaya gəl. Fənəri onlara tutma!»"],[["Oyuna başla",askName],back]);
}
film.onerror=filmFailed;
cinema.onclose=()=>{
  film.pause();
  if(master)master.gain.value=muted?0:1;
  if(document.fullscreenElement===$("screen"))document.exitFullscreen().catch(()=>{});
  else if(document.webkitFullscreenElement===$("screen"))document.webkitExitFullscreen?.();
};
film.onplaying=()=>$("screen").classList.add("playing");
film.onpause=()=>$("screen").classList.remove("playing");
$("watch").onclick=showFilm;
$("leaveFilm").onclick=()=>cinema.close();
$("again").onclick=()=>{film.currentTime=0;film.play().catch(filmFailed)};
$("proceed").onclick=()=>{cinema.close();askName()};
film.onended=()=>{
  $("screen").classList.remove("playing");
  if(film.webkitDisplayingFullscreen)film.webkitExitFullscreen?.();
  watched=true;
  $("start").textContent="Oyuna başla →";
  $("proceed").focus();
};
$("start").onclick=()=>watched?askName():showFilm();
function askName(){
  modal("Sığınacağa giriş",["Oyunçu adını yaz. Yaddaşını açmaq üçün hər dəfə eyni adı daxil et."],[["Davam et",()=>login(input.value)],back]);
  const input = document.createElement("input");
  input.maxLength=40;
  input.placeholder="Oyunçu adı";
  input.autocomplete="off";
  input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();panel.querySelector("button").click()}};
  input.setAttribute("aria-label", "Ad");
  panel.querySelector("button").before(input);input.focus();
};
$("skip").onclick = () => {
  if(!canSkip()||panel.open)return;
  debug=true;
  if(state===1)combat();else genesis();
};
$("newWorld").onclick=()=>{
  if(!ownerMode&&!profile.unlocked)return;
  debug=!profile.unlocked;genesis();
};
updateMenu();

// Synthesized air, double heartbeat and short transient effects.
let audio,
  master,
  muted = false,
  beat = 0;

function soundInit() {
  if (audio) {
    audio.resume();
    return;
  }
  if (!window.AudioContext) return;
  audio = new AudioContext();
  master = audio.createGain();
  master.connect(audio.destination);
  const buf = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate);
  const samples = buf.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = random() * .45 - .225;
  const noise = audio.createBufferSource(),
    filter = audio.createBiquadFilter();
  noise.buffer = buf;
  noise.loop = true;
  filter.frequency.value = 230;
  noise.connect(filter).connect(master);
  noise.start();
}
document.addEventListener("pointerdown", soundInit);
$("sound").onclick = () => {
  soundInit();
  muted = !muted;
  if(muted)stopNarration();
  if (master) master.gain.value = muted ? 0 : 1;
  $("sound").textContent = muted ? "Səs bağlı" : "Səs açıq";
};

function pulse(freq, volume, length, delay = 0, type = "sine") {
  if (!audio || muted) return;
  const osc = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime + delay;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * .44, t + length);
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(.0001, t + length);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + length);
}

// Canvas primitives. Static landscapes are baked once into offscreen canvases.
let c = ctx;

function layer(draw) {
  const img = document.createElement("canvas");
  img.width = 1200;
  img.height = 720;
  c = img.getContext("2d");
  draw();
  c = ctx;
  return img;
}

function rect(x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function oval(x, y, w, h, color, a = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, a, 0, tau);
  c.fillStyle = color;
  c.fill();
}

function line(points, color, width = 1) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (const p of points.slice(1)) c.lineTo(...p);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function glow(x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  rect(x - r, y - r, r * 2, r * 2, g);
}

function label(text, x, y, color = "#ecf7ee", size = 14) {
  c.fillStyle = color;
  c.font = "bold " + size + "px monospace";
  c.textAlign = "center";
  c.fillText(text, x, y);
}

function insect(x, y, a, scale, t, queen = false) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(scale, scale);
  const rim = queen ? "#e49343" : "#ae4d38";
  for (const s of [-1, 1]) {
    for (let j = -1; j <= 1; j++) {
      const k = sin(t + 3 * j + s) * 3;
      const leg = [[j * 8, s * 5], [j * 15 + 2, s * 14], [j * 21 - 5 + k, s * 20], [j * 24 - 9 + k, s * 22]];
      line(leg, rim, 3);
      line(leg, "#100d10", 2);
      for (let z = 1; z <= 4; z++) line([[j * 15 + 2 + z * (j * 6 - 7 + k) / 5, s * (14 + z)], [j * 15 + z * (j * 6 - 7 + k) / 5, s * (17 + z)]], "#130f10", .65);
    }
    c.beginPath();
    c.moveTo(11, s * 3);
    c.quadraticCurveTo(33, s * 5, 39, s * (23 + sin(t) * 3));
    c.strokeStyle = "#301618";
    c.lineWidth = .7;
    c.stroke();
  }
  oval(-4, 0, 17, 10, rim);
  oval(-4, 0, 17, 9.4, "#130e10");
  for (let j = 0; j < 7; j++) oval(-15 + j * 3, 0, 5, 6 + j * .45, j % 2 ? "#391f20" : "#21171a");
  for (const s of [-1, 1]) {
    oval(-7, s * 4, 14, 4.5, "#100e11", s * .11);
    line([[-19, s * 3], [-11, s * 7.6], [2, s * 8]], "#773529", .6);
    for (let j = 1; j < 5; j++) line([[-18, s * 3], [2, s * (3 + j)]], "#432222", .32);
  }
  oval(12, 0, 5, 6, "#110c0e");
  oval(6, 0, 7, 9, rim);
  oval(5.5, 0, 7, 8.3, "#211316");
  oval(6, -5, 4, 1, "#633531", .4);
  for (const s of [-1, 1]) {
    line([[15, s * 3], [19, s * 3], [18, s]], "#1e1011", 1.3);
    glow(14, s * 4, 6, "#ff2300");
    oval(14, s * 4, 1.7, .9, "#ff6843");
  }
  c.restore();
}
const skyline = layer(() => {
  rect(0, 0, 1200, 720, "#081417");
  glow(825, 280, 580, "#93c0b9");
  glow(850, 430, 390, "#ef7c4d");
  oval(839, 237, 126, 126, "#ffce95");
  glow(839, 237, 205, "#ffa67580");
  for (let i = 0; i < 700; i++) oval(rand(1200), rand(500), rand(150), rand(6), "#16333609");
  for (let j = 0; j < 3; j++) {
    const tone = ["#415455", "#243738", "#112125"][j];
    for (let x = 0; x < 1200;) {
      const w = 24 + rand(70),
        y = 230 + rand(180) + j * 60;
      rect(x, y, w, 600, tone);
      for (let i = 0; i < w; i += 5) rect(x + i, y - rand(18), 4, 22, tone);
      if (rand(3) === 1) rect(x + 10, y - 57, 2, 65, tone);
      for (let i = x + 6; i < x + w - 4; i += 10) for (let k = y + 10; k < 530; k += 14) rect(i, k, 4, 7, rand(18) ? "#050f142e" : "#ff7b4266");
      x += w + rand(16);
    }
  }
  for (let i = 0; i < 90; i++) glow(rand(1200), 455 + rand(90), rand(75), "#fa552327");
  for (const x of [561, 1070, 1160]) {
    rect(x, 177, 9, 430, "#0a1619");
    rect(x - 34, 202, 76, 5, "#0a1619");
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(x - 30 + i * 25, 203);
      c.quadraticCurveTo(x - 175, 320 + i * 38, x - 540 + i * 25, 199);
      c.strokeStyle = "#10191b";
      c.lineWidth = 2;
      c.stroke();
    }
  }
  rect(0, 567, 1200, 160, "#05090a");
  for (let x = 0; x < 1200; x += 9) {
    const y = 565 - 125 * Math.exp(-(((x - 948) / 208) ** 2)) - rand(20);
    rect(x, y, 42, 300, "#060a0b");
    for (let j = 0; j < 6; j++) oval(x + rand(30), y + rand(50), rand(26), rand(11), "#101516", random() * 3);
  }
  for (let i = 0; i < 44000; i++) rect(rand(1200), rand(720), 1, 1, "#02080722");
});

function titleScene() {
  c.drawImage(skyline, 0, 0);
  insect(936, 340, 2.92, 9.2, time * .55);
  const shade = c.createLinearGradient(0, 0, 1200, 0);
  for (const [pos, col] of [[0, "#050a0b"], [.31, "#050b0df7"], [.65, "#0510121a"], [1, "#02080966"]]) shade.addColorStop(pos, col);
  rect(0, 0, 1200, 720, shade);
  for (let i = 1; i < 90; i++) {
    const x = (i * 731 + time * 12) % 1200,
      y = 715 - (i * 127 + time * (9 + i % 18)) % 630;
    glow(x, y, 5, "#ff612352");
    rect(x, y, i % 3, 2, "#ff8e51");
  }
}

// Ruins use a 40 by 24 navigation grid. Breadth-first distance fields
// route the entire swarm around cover without per-enemy searches.
const walls = [[180, 90, 60, 150], [120, 330, 210, 60], [330, 150, 180, 60], [420, 300, 60, 180], [240, 510, 120, 60], [600, 60, 60, 210], [570, 390, 180, 60], [780, 180, 150, 60], [870, 330, 60, 180], [1020, 210, 60, 150], [990, 540, 150, 60], [630, 540, 60, 120]];

function blocked(x, y, r = 11) {
  return x < r || x > 1200 - r || y < r || y > 720 - r || walls.some(([a, b, w, h]) => x > a - r && x < a + w + r && y > b - r && y < b + h + r);
}

function visible(a, b) {
  const n = dist(a, b) / 9;
  for (let i = 1; i < n; i++) if (blocked(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, 0)) return false;
  return true;
}
const center = i => ({
  x: i % 40 * 30 + 15,
  y: floor(i / 40) * 30 + 15
});
const index = p => floor(p.y / 30) * 40 + floor(p.x / 30);
const openCells = Array.from({
  length: 960
}, (_, i) => i).filter(i => !blocked(center(i).x, center(i).y));
const graph = Array.from({
  length: 960
}, (_, i) => [i - 40, i + 40, i - 1, i + 1].filter(j => openCells.includes(j) && dist(center(i), center(j)) < 31));
let goal = -1,
  route = [];
// Prefer the next waypoint for turns where the center line clears
// a wall but the width of the moving insect would clip its edge.

function clearPath(a, b) {
  const steps = dist(a, b) / 6;
  for (let i = 1; i < steps; i++) {
    if (blocked(a.x + (b.x - a.x) * i / steps, a.y + (b.y - a.y) * i / steps)) return false;
  }
  return true;
}

function navigate(target) {
  if (index(target) === goal) return;
  goal = index(target);
  const queue = [goal];
  route = [];
  route[goal] = goal;
  for (let i = 0; i < queue.length; i++) for (const j of graph[queue[i]]) {
    if (route[j] === undefined) {
      route[j] = queue[i];
      queue.push(j);
    }
  }
}

function move(p, angle, d) {
  const x = p.x + cos(angle) * d,
    y = p.y + sin(angle) * d;
  if (!blocked(x, p.y)) p.x = x;
  if (!blocked(p.x, y)) p.y = y;
}
const floorArt = layer(() => {
  rect(0, 0, 1200, 720, "#344043");
  for (let i = 0; i < 960; i++) {
    const {
      x,
      y
    } = center(i);
    rect(x - 15, y - 15, 29, 29, ["#30383b", "#283639", "#303c3d"][rand(3)]);
  }
  for (let i = 0; i < 8000; i++) rect(rand(1200), rand(720), rand(7), rand(4), "#05090840");
  for (const [x, y, w, h] of walls) {
    rect(x + 7, y + 10, w, h, "#0d1416");
    rect(x, y, w, h, "#606663");
    rect(x + 2, y + 3, w - 4, h - 7, "#434b49");
    for (let j = 0; j < w * h / 55; j++) rect(x + rand(w - 5), y + rand(h - 4), 5, 3, "#22292961");
    for (let j = 5; j < w - 6; j += 14) line([[x + j, y + h - 10], [x + j + 5, y + h - 4]], "#ba8336", 4);
  }
});
const exit = {
    x: 1135,
    y: 70
  },
  colors = ["#9af4c8", "#ffbe71", "#de95fd"];
const names = ["Alovpüskürən", "Zəhərli qaz bombası", "UV tələsi"];
let player, bugs, loot, bag, built, weapon, fields, nests, queen, score, elapsed, shots, finished;

function spawn(x, y, boss = false) {
  const hp = boss ? 650 : 48;
  const bug = {
    x,
    y,
    hp,
    total: hp,
    boss,
    a: random() * tau,
    alert: 0,
    stun: 0,
    turn: 0,
    attack: 2
  };
  bugs.push(bug);
  return bug;
}

function start(test) {
  debug = test;
  elapsed = score = 0;
  finished = false;
  const hp = 100 + profile.level * 8;
  player = {
    x: 70,
    y: 260,
    hp,
    total: hp,
    mind: 100,
    battery: 100,
    lit: true,
    a: 0,
    hurt: 0,
    cool: [0, 0, 0]
  };
  bugs = [];
  bag = [0, 0, 0];
  built = [false, false, false];
  weapon = -1;
  fields = [];
  shots = [];
  queen = null;
  loot = [[105, 155], [305, 270], [375, 70], [545, 240], [540, 525], [735, 315], [790, 90], [975, 150], [1110, 415], [400, 610], [155, 465], [755, 500]].map(([x, y], i) => ({
    x: x + rand(17) - 8,
    y: y + rand(17) - 8,
    type: i % 3
  }));
  for (const [x, y] of [[350, 410], [730, 140], [830, 540], [985, 280], [505, 95]]) spawn(x, y);
  change(1);
  hud();
}

function combat() {
  player.x = 90;
  player.y = 270;
  player.hp = player.total;
  player.mind = 100;
  player.battery = 100;
  bag = bag.map(n => max(n, 2));
  loot = [];
  bugs = [];
  nests = [{
    x: 315,
    y: 105,
    hp: 125
  }, {
    x: 980,
    y: 430,
    hp: 125
  }];
  for (const n of nests) spawn(n.x + 25, n.y + 45);
  change(2);
  hud();
  if(debug)return workshop();
  modal("II  /  7-ci stansiya",[
    "Qapı açılır. Aylinin pencəyi stulun arxasındadır. Radio isə eyni cümləni təkrar edir. Sən günlərdir bir səs yazısının ardınca gəlmisən.",
    "Son lentdə başqa bir səs var. «Aylin danışır. İnsanları şərq tunelindən çıxardım. Kraliça anbarın istiliyinə gəlib. Hər iki yuvanı dağıt, yoxsa qapı açılan kimi sürü də içəri girəcək.»"
  ],[["Emalatxananı aç",workshop]]);
}

function workshop() {
  const recipes = [[1, 1, 0], [1, 0, 1], [0, 1, 1]];
  const actions = [];
  recipes.forEach((cost, i) => {
    if (!built[i] && bag.every((n, j) => n >= cost[j])) {
      actions.push([names[i] + "  ·  " + ["kimyəvi maddə + metal", "kimyəvi maddə + bionümunə", "metal + bionümunə"][i], () => {
        bag = bag.map((n, j) => n - cost[j]);
        built[i] = true;
        weapon = i;
        hud();
        workshop();
      }]);
    }
  });
  if (weapon >= 0) actions.push(["Döyüşə qayıt", () => {}]);
  if(canSkip())actions.push(["Mərhələni keç",()=>$("skip").onclick()]);
  modal("Emalatxana", ["İki yuvanı dağıt. Kraliça üzə çıxanda turşu atəşindən yayın.", "Alov yaxın məsafədə yandırır. Qaz nişan aldığın sahəyə yayılır. UV tələsi düşməni yerində saxlayır. Silahlar avtomatik dolur.", touchUI()?"Silah düyməsi ilə dəyiş. Atəşi basılı saxla və nişan almaq üçün sürüşdür.":"1 / 2 / 3 ilə seç. Atəş üçün siçanın sol düyməsini basılı saxla.", resources()], actions);
}

function resources() {
  return "Kimyəvi maddə " + bag[0] + "   ·   Metal " + bag[1] + "   ·   Bionümunə " + bag[2];
}

function hud() {
  $("hud").classList.toggle("raised", player.y > 520 && player.x < 720);
  if(touchUI()){
    $("torch").classList.toggle("selected",player.lit);
    $("swap").textContent=weapon>=0?["Alov ↻","Qaz ↻","UV ↻"][weapon]:"Silah ↻";
  }
  $("health").value = player.hp / player.total;
  $("mind").value = player.mind / 100;
  $("battery").value = player.battery / 100;
  $("task").textContent = state === 1 ? bag.every(n => n >= 2) ? "Yaşıl çıxışa çat  ↗" : "Hər növdən iki ədəd topla" : (queen ? "Kraliçanı məhv et" : "Qalan yuva sayı  " + nests.length) + "  ·  " + score + " xal";
  const arsenal = names.map((n, i) => {
    if (!built[i]) return "";
    const remaining = player.cool[i] > 0 ? " (" + player.cool[i].toFixed(1) + " s)" : "";
    return (i === weapon ? "▶ " : "") + (i + 1) + " " + n + remaining;
  });
  $("items").textContent = state === 1 ? resources() : arsenal.join("  ");
}
$("craft").onclick = workshop;

function finish(won) {
  if (finished) return;
  finished = true;
  $("skip").hidden=true;
  if (won) score += 1000 + max(0, 600 - floor(elapsed));
  if (!debug) {
    if (score > 0) profile.level = min(10, profile.level + 1);
    profile.best = max(score, profile.best);
    profile.unlocked = !!(profile.unlocked || won);
    api("save-progress", {
      name: profile.name,
      score,
      level: profile.level,
      unlocked: profile.unlocked
    }).catch(() => {
      if (panel.open) panel.append("Serverə yazılmadı.");else toast("Serverə yazılmadı.");
    });
  }
  modal(won ? "Kraliça məğlub oldu" : "Qaranlıq səni uddu", [won ? "Anbarın qapısı arxasında Xəzərin xəritəsi işıqlanır. Radiodan bu dəfə canlı səs gəlir. «Səni eşidirəm! Üç qayıqdayıq. Sahildə bir işıq yandır, evə dönək.»" : "Əşyalarını itirdin. Növbəti yürüşdə işıqdan ehtiyatla istifadə et.", score + " xal  ·  " + (debug ? "Sınaq nəticəsi saxlanmır" : "Gen səviyyəsi " + profile.level + "  ·  Əlavə sağlamlıq +" + profile.level * 8)], [[won ? "Dünyanı yarat" : "Yenidən başla", won ? genesis : () => start(debug)], ["Baş menyu", () => change(MENU)]]);
}

function beam(p, range, angle) {
  return dist(player, p) < range && cos(towards(player, p) - player.a) > cos(angle) && visible(player, p);
}

function fire() {
  const p = player;
  if (weapon < 0 || p.cool[weapon] > 0) return;
  p.cool[weapon] = [.085, 1.45, 1.9][weapon];
  pulse([130, 82, 770][weapon], .055, .23, 0, "triangle");
  if (!weapon) {
    for (let i = 0; i < 18; i++) {
      const a = p.a + (random() - .5) * .65;
      fields.push({
        x: p.x,
        y: p.y,
        a,
        life: .29,
        type: 0
      });
    }
    for (const target of [...bugs, ...nests]) if (beam(target, 194, .4) || dist(p, target) < 26) target.hp -= 11 + profile.level * .45;
  } else {
    const point = {
      ...p
    };
    for (let d = 0; d < min(285, dist(mouse, p)); d += 5) {
      point.x += 5 * cos(p.a);
      point.y += 5 * sin(p.a);
      if (blocked(point.x, point.y, 4)) {
        point.x -= 5 * cos(p.a);
        point.y -= 5 * sin(p.a);
        break;
      }
    }
    fields.push({
      x: point.x,
      y: point.y,
      type: weapon,
      life: weapon === 1 ? 2.8 : 4
    });
  }
}

function attack(dt) {
  const p = player;
  if (down || touchAim.id !== null || touchAim.tap) fire();
  touchAim.tap=false;
  for (const f of fields) {
    f.life -= dt;
    if (!f.type) {
      f.x += dt * 650 * cos(f.a);
      f.y += dt * 650 * sin(f.a);
      if (blocked(f.x, f.y, 1)) f.life = 0;
    } else {
      for (const t of [...bugs, ...nests]) if (dist(f, t) < 85 && visible(f, t)) {
        t.hp -= dt * (f.type === 1 ? 49 : 19);
        if (f.type === 2 && t.total) t.stun = t.boss ? .16 : .65;
      }
    }
  }
  fields = fields.filter(f => f.life > 0);
  const left = nests.filter(n => n.hp > 0);
  score += 200 * (nests.length - left.length);
  nests = left;
  if (!nests.length && !queen) {
    queen = spawn(750, 285, true);
    toast("Kraliça oyandı! Turşudan yayın.");
    pulse(56, .5, 1.7);
  }
  if (queen && queen.hp <= 0) return finish(true);
  score += bugs.filter(b => b.hp <= 0).length * 70;
  bugs = bugs.filter(b => b.hp > 0);
  for (const s of shots) {
    s.x += cos(s.a) * dt * 175;
    s.y += sin(s.a) * dt * 175;
    if (dist(s, p) < 17) {
      damage(13);
      s.dead = true;
    }
  }
  shots = shots.filter(s => !s.dead && !blocked(s.x, s.y, 4));
}

function damage(n) {
  if (player.hurt > 0) return;
  player.hp -= n;
  player.hurt = .72;
  player.mind = max(0, player.mind - 9);
  pulse(105, .16, .24, 0, "sawtooth");
}

function tick(dt) {
  const p = player;
  elapsed += dt;
  p.hurt -= dt;
  for (let i = 0; i < 3; i++) p.cool[i] -= dt;
  const held = (a, b) => Number(keys.has(a) || keys.has(b));
  const dx = touchMove.id!==null?touchMove.x:held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft");
  const dy = touchMove.id!==null?touchMove.y:held("KeyS", "ArrowDown") - held("KeyW", "ArrowUp");
  const loud = (dx || dy) && (touchMove.sprint || keys.has("ShiftLeft") || keys.has("ShiftRight"));
  if (dx || dy) move(p, atan2(dy, dx), dt * (loud ? 212 : 131));

  updateTouchAim(p,dx,dy);
  p.a = towards(p, mouse);
  p.battery = clamp(p.battery + dt * (p.lit ? -1.45 : 5), 0, 100);
  if (!p.battery && p.lit) {
    p.lit = false;
    toast("Fənər boşaldı. Dolduqdan sonra F düyməsini bas.");
  }
  if (state === 1) {
    loot = loot.filter(r => {
      if (dist(r, p) > 29) return true;
      bag[r.type]++;
      score += 40;
      p.battery = min(100, p.battery + 12);
      pulse(880, .08, .3);
      return false;
    });
    if (dist(p, exit) < 44 && bag.every(n => n >= 2)) return combat();
  } else {
    attack(dt);
    if (finished) return;
  }
  navigate(p);
  let near = 400;
  for (const b of bugs) {
    const d = dist(p, b),
      sight = visible(p, b);
    near = min(near, d);
    b.alert -= dt;
    b.stun -= dt;
    b.turn -= dt;
    b.attack -= dt;
    if (state === 2 && (b.boss || d < 350) || loud && d < 265 || sight && d < 94 || p.lit && beam(b, 310, .48)) b.alert = 2.7;
    if (b.stun > 0) continue;
    if (b.alert > 0) {
      const step = route[index(b)];
      const target = step === undefined || step === index(b) || clearPath(b, p) ? p : center(step);
      b.a = towards(b, target);
      if (d > (b.boss ? 38 : 20)) move(b, b.a, dt * (b.boss ? 61 : state === 1 ? 110 : 98));
      if (b.boss && b.attack <= 0 && sight) {
        b.attack = 2;
        for (let j = -1; j <= 1; j++) shots.push({
          x: b.x,
          y: b.y,
          a: towards(b, p) + j * .26
        });
      }
    } else {
      if (b.turn <= 0) {
        b.a = random() * tau;
        b.turn = 1 + random() * 2;
      }
      const before = {
        ...b
      };
      move(b, b.a, dt * 39);
      if (dist(before, b) < dt * 10) b.turn = 0;
    }
    if (d < (b.boss ? 47 : 29) && sight) damage(b.boss ? 22 : 14);
  }
  p.mind = clamp(p.mind + dt * (near < 115 ? -10 : 3), 0, 100);
  if (!p.mind) p.hp -= dt * 5;
  beat -= dt;
  if (beat < 0) {
    beat = .34 + near / 430;
    pulse(96, .23, .19);
    pulse(79, .14, .19, .136);
  }
  hud();
  if (p.hp <= 0) finish(false);
}

// Ray-cast a visibility polygon into a separate darkness mask.
const mask = layer(() => {}),
  shade = mask.getContext("2d");

function lighting() {
  const p = player;
  shade.globalCompositeOperation = "source-over";
  shade.clearRect(0, 0, 1200, 720);
  shade.fillStyle = state === 1 ? "#010406fa" : "#03091080";
  shade.fillRect(0, 0, 1200, 720);
  shade.globalCompositeOperation = "destination-out";
  function illuminate(angle, spread, length) {
    const g = shade.createRadialGradient(p.x, p.y, 0, p.x, p.y, length);
    g.addColorStop(0, "black");
    g.addColorStop(.65, "#000c");
    g.addColorStop(1, "transparent");
    shade.fillStyle = g;
    shade.beginPath();
    shade.moveTo(p.x, p.y);
    for (let j = 0; j <= 90; j++) {
      const a = angle - spread + spread * 2 * j / 90;
      let r = 0;
      while (r < length && !blocked(p.x + r * cos(a), p.y + r * sin(a), 0)) r += 5;
      shade.lineTo(p.x + r * cos(a), p.y + r * sin(a));
    }
    shade.closePath();
    shade.fill();
  }
  illuminate(0, PI, 132);
  if (p.lit) illuminate(p.a, .48, 360);
  c.drawImage(mask, 0, 0);
}

function ruins() {
  const p = player;
  c.drawImage(floorArt, 0, 0);
  for (const r of loot) {
    glow(r.x, r.y, 32, colors[r.type]);
    rect(r.x - 7, r.y - 7, 14, 14, colors[r.type]);
    label(["K", "M", "B"][r.type], r.x, r.y + 5, "#112024");
  }
  if (state === 2) for (const n of nests) {
    for (let i = 0; i < 22; i++) oval(n.x + sin(i * 9) * 26, n.y + cos(i * 12) * 18, 9, 13, "#aa4d37", i);
    label("YUVA", n.x, n.y + 4);
    rect(n.x - 30, n.y - 42, 60 * n.hp / 125, 5, "#ff8956");
  }
  for (const b of bugs) {
    insect(b.x, b.y, b.a, b.boss ? 2.25 : 1.12, b.stun > 0 ? 0 : time * 13, b.boss);
    if (b.stun > 0) glow(b.x, b.y, 45, "#906bff99");
    if (b.alert > 0) label("!", b.x, b.y - 26, "#ff6348", 20);
  }
  lighting();
  if (state === 1) {
    for (const r of loot) glow(r.x, r.y, 10 + sin(time * 4) * 4, colors[r.type] + "87");
    glow(exit.x, exit.y, 65, "#33eb9980");
    label("ÇIXIŞ", exit.x, exit.y, "#6dffab", 16);
  }
  if (state === 2 && queen) {
    rect(420, 78, 360, 9, "#4e2923");
    rect(420, 78, 360 * max(0, queen.hp / 650), 9, "#f85d39");
    label("MUTANT KRALİÇA", 600, 69);
  }
  for (const s of shots) glow(s.x, s.y, 15, "#bcff06");
  for (const f of fields) {
    if (f.type) glow(f.x, f.y, 95, f.type === 1 ? "#91ff42ac" : "#815cffea");else oval(f.x, f.y, 5 + f.life * 20, 6, random() < .5 ? "#ff632686" : "#ffde68af", f.a);
  }
  c.save();
  c.translate(p.x, p.y);
  c.rotate(p.a);
  oval(0, 0, 12, 16, "#121719");
  rect(-8, -13, 13, 26, "#7d938a");
  rect(3, 7, 21, 6, "#242222");
  oval(1, 0, 10, 10, "#c4b397");
  rect(6, -7, 5, 14, "#233232");
  if (p.lit) glow(22, 9, 18, "#fff5c4");
  c.restore();
  if (!reduceMotion && (p.hurt > .5 || random() < (100 - p.mind) / 490)) {
    for (let i = 0; i < 6; i++) {
      const y = rand(700);
      c.drawImage(canvas, 0, y, 1200, 7, rand(23) - 11, y, 1200, 7);
    }
    if (p.hurt > .5) rect(0, 0, 1200, 720, "#ff221224");
  }
}

// Sandbox logic is loaded from atlas.js after game initialization.
$("save").onclick = async () => {
  try {
    await api("save-world", world);
    profile.saved = true;
    updateMenu();
    toast(offline ? "Dünya cihazda saxlanıldı." : "Dünya serverdə saxlanıldı.");
  } catch {
    toast("Yadda saxlamaq mümkün olmadı.");
  }
};
async function loadWorld() {
  if(!ownerMode&&!profile.unlocked)return;
  try {
    const data = await api("load-world");
    if (!data) throw Error();
    debug = !profile.unlocked;
    enterWorld(data);
    toast("Dünya yükləndi.");
  } catch {
    toast("Saxlanmış dünya tapılmadı.");
  }
}
$("resume").onclick = loadWorld;
$("load").onclick = () => modal("Dünyanı yüklə", ["Saxlanmamış dəyişikliklər itəcək."], [["Yüklə", loadWorld], back]);

// Keep simulation time bounded after a slow frame or a tab switch.

// Each thumb owns its pointer. Releasing one must not interrupt the other.
let canvasId=null;
const touchUI=()=>window.matchMedia?.("(any-pointer: coarse), (max-width: 760px)")?.matches;
document.body.dataset.phase="0";
// The document contains both joysticks, so fullscreen must include the whole page.
function sizeControls(){
  $("expand").hidden=!(touchUI() && document.fullscreenEnabled);
  $("craft").textContent=touchUI()?"Hazırla":"Emalatxana [C]";
  $("pause").textContent=touchUI()?"Ⅱ":"Ⅱ  Fasilə";
  $("pause").setAttribute("aria-label","Fasilə");
}
sizeControls();
window.addEventListener("resize",sizeControls);
window.addEventListener("orientationchange",release);
document.addEventListener("visibilitychange",()=>{if(document.hidden)release()});
$("expand").onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{toast("Tam ekran bu brauzerdə əlçatan deyil.")}
};
const touchMove={id:null,x:0,y:0,sprint:false};
const touchAim={id:null,angle:0,range:180,active:false,manual:false,tap:false};
function resetPads(){
  canvasId=null;
  Object.assign(touchMove,{id:null,x:0,y:0,sprint:false});
  Object.assign(touchAim,{id:null,active:false,manual:false,tap:false});
  for(const pad of [$("walkPad"),$("aimPad")]){
    pad.classList.remove("pressed");
    pad.firstElementChild.style.transform="";
  }
}
function bindPad(pad,input){
  function drag(e){
    if(e.pointerId!==input.id)return;
    const box=pad.getBoundingClientRect();
    const x=e.clientX-box.left-box.width/2,y=e.clientY-box.top-box.height/2;
    const length=hypot(x,y),radius=box.width*.38;
    const factor=min(1,radius/max(length,1));
    pad.firstElementChild.style.transform="translate("+x*factor+"px,"+y*factor+"px)";
    if(input===touchMove){
      const scale=length>radius*.19?1/length:0;
      input.x=x*scale;input.y=y*scale;
      input.sprint=length>=radius;
    }else if(length>radius*.26){
      input.manual=true;
      input.angle=atan2(y,x);
      input.range=clamp(length/radius*230,65,285);
    }
  }
  pad.onpointerdown=e=>{
    if(input.id!==null||panel.open||!(state===1||state===2))return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    input.id=e.pointerId;
    pad.classList.add("pressed");
    if(input===touchAim){
      input.active=true;input.manual=false;input.tap=state===2;
      input.angle=player.a;input.range=180;
    }
    drag(e);
  };
  pad.onpointermove=drag;
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
    if(e.pointerId!==input.id)return;
    input.id=null;
    if(input===touchMove)Object.assign(input,{x:0,y:0,sprint:false});
    else if(e.type!=="pointerup"){input.tap=false;input.active=false}
    else if(state===1)input.active=false;
    pad.classList.remove("pressed");
    pad.firstElementChild.style.transform="";
  };
  pad.oncontextmenu=e=>e.preventDefault();
}
bindPad($("walkPad"),touchMove);
bindPad($("aimPad"),touchAim);
function updateTouchAim(p,dx,dy){
  const a=touchAim;
  if(touchMove.id!==null&&!a.active&&(dx||dy)){
    mouse={x:p.x+dx*180,y:p.y+dy*180};
  }
  if(!a.active)return;
  if(!a.manual&&state===2&&(a.id!==null||a.tap)){
    let best=286;
    for(const target of [...bugs,...nests]){
      const d=dist(p,target);
      if(d>=best||!visible(p,target))continue;
      best=d;a.angle=towards(p,target);a.range=d;
    }
  }
  mouse={x:p.x+cos(a.angle)*a.range,y:p.y+sin(a.angle)*a.range};
}
$("torch").onclick=()=>{if(player.battery>0)player.lit=!player.lit};
$("swap").onclick=()=>{
  for(let n=1;n<=3;n++){
    const next=(weapon+n)%3;
    if(built[next]){weapon=next;break}
  }
};

function pointer(e) {
  touchAim.active=false;
  const box = canvas.getBoundingClientRect();
  mouse = {
    x: (e.clientX - box.left) * 1200 / box.width,
    y: (e.clientY - box.top) * 720 / box.height
  };
}
canvas.onpointermove = e=>{if(canvasId===null || canvasId===e.pointerId)pointer(e)};
canvas.onpointerdown = e => {
  if (e.button !== 0 || canvasId!==null) return;
  canvasId=e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  pointer(e);
  down = true;
  lastCell = -1;
  if (state === 3) paint();
};
window.onpointerup = window.onpointercancel = canvas.onlostpointercapture = e => {
  if(e.pointerId!==canvasId)return;
  canvasId=null;
  down = false;
};
window.onkeydown = e => {
  if (panel.open || !state) return;
  if (e.code.startsWith("Arrow")) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === "Escape") return pause();
  if (state === 3) return;
  if (e.code === "KeyF" && player.battery > 0) player.lit = !player.lit;
  if (state === 2) {
    if (e.code === "KeyC") workshop();
    if (built[+e.key - 1]) weapon = +e.key - 1;
  }
};
window.onkeyup = e => keys.delete(e.code);
window.onblur = () => {
  release();
  if (state === 1 || state === 2) pause();
};
let previous = performance.now();

function frame(now) {
  const dt = min(.05, max(0, (now - previous) / 1000));
  previous = now;
  if (!panel.open && !$("cinema").open) {
    time += dt;
    if (notice > 0 && (notice -= dt) <= 0) toast("");
    if (!state) titleScene();else if (state === 3) planet(dt);else {
      tick(dt);
      ruins();
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
