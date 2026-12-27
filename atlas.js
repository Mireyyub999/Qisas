"use strict";
// 60×40 coastal simulation. Keep tile IDs 0–6 compatible with the first edition.
let world,tool=1,clock=0,frozen=false,lastCell=-1,radius=1,rate=1,fx=[];
const clans=["Xəzər","Odlar","Çinar"],flags=["#68dfff","#ff8553","#cafe69"];
const seasons=["Yaz","Yay","Payız","Qış"];
const palette=["#216486","#89ae56","#396d45","#757975","#a3b64d","#b4925e","#554440","#d5bd75","#b9dbdf","#c14821","#da782a","#928264","#be9559","#9d8b78","#aeab89","#9cc197"];
const regions=["Dəniz","Çəmən","Meşə","Dağ","Zəmi","Kənd","Kül","Qum","Buz","Lava","Yanğın","Yol","Dəyirman","Qala","Mayak","Bağ"];
const categories=["Torpaq","Canlılar","Tikinti","Hadisələr"];
const powers=[
 ["≈ Su","Çay çək və ya dəniz yarat. Su yanğını saxlayır."],
 ["◆ Torpaq","Dənizdən yeni adalar qaldır."],
 ["♠ Meşə","Ağaclar odun verir və havanı təmizləyir."],
 ["▲ Dağ","Keçilməz silsilə yarat. Yaxınlıqdakı insanlar daş yığır."],
 ["✤ Zəmi","Buğda ək. İnsanlar və marallar qidalanır."],
 ["∴ Qum","Quraq sahil sal. Yağış qumu yaşıllaşdırır."],
 ["❄ Buz","Dənizi dondur. Tayfalar buzdan keçə bilər."],
 ["♧ Bağ","Daimi meyvə bağı sal. Qida ehtiyatı artır."],
 ["⚑ Xəzər","Mavi tayfanı sahilə çıxar. Onlar tez balıq tutur."],
 ["⚑ Odlar","Narıncı tayfa dağlardan ikiqat daş çıxarır."],
 ["⚑ Çinar","Yaşıl tayfa ikiqat odun toplayır."],
 ["♞ Maral","Marallar zəmilərdə çoxalır."],
 ["♟ Canavar","Maralları ovlayan canavar burax."],
 [">< Balıq","Dənizdə balıq sürüsü yarat."],
 ["✣ Mutant","Köhnə tunellərdən tarakan sürüsü burax."],
 ["✚ Şəfa","Mutantları təmizlə, külü torpağa çevir."],
 ["═ Yol","Yol üzərində insanlar daha sürətlə irəliləyir."],
 ["⌂ Kənd","Seçilmiş tayfa üçün ev və bir sakin yarat."],
 ["✥ Dəyirman","Ətrafda buğda yetişdir. Hər il ərzaq istehsal edir."],
 ["♜ Qala","Yaxındakı mutantları və müharibədə düşmənləri vurur."],
 ["☼ Mayak","Dəniz kənarında tik. Gəmilərə evin yolunu göstər."],
 ["⚔ Müharibə","Şurada rəqib seç. Ordular kəndlərə yürüş edəcək."],
 ["☮ Sülh","Atəşkəs elan et. Tayfalar ərzaq mübadiləsinə başlayır."],
 ["◎ Baxış","Hücrəni seç, əhali və tikililər barədə məlumat al."],
 ["☂ Yağış","Yanğını söndür, çirklənməni azalt, toxumları cücərt."],
 ["☀ Günəş","Buzu ərit, buğdanı yetişdir və suyu qurudub qum yarat."],
 ["ϟ Şimşək","Bir nöqtəni vur və yanğın başlat."],
 ["☄ Meteor","Zərbə krateri aç, ətrafında alov yarat."],
 ["▲ Vulkan","Lava püskürür, soyuduqda dağa çevrilir."],
 ["◉ Daşqın","Sahil xəttini su altında qoy."],
 ["☠ Lənət","Torpağı çürüt. Çirklənmə mutantları oyada bilər."],
 ["✧ Bərəkət","Bitkiləri bərpa et, bütün tayfalara ərzaq ver."]
];
const around=Array.from({length:2400},(_,i)=>[i-60,i+60,i-1,i+1].filter(j=>j>=0&&j<2400&&Math.abs(i%60-j%60)<=1));
const pick=list=>list[rand(list.length)];
const walkable=v=>![0,3,9,10].includes(v);
const structure=v=>[5,12,13,14].includes(v);
function disk(i,r){
  const cells=[];
  for(let y=max(0,floor(i/60)-r);y<=min(39,floor(i/60)+r);y++)
    for(let x=max(0,i%60-r);x<=min(59,i%60+r);x++)
      if(hypot(x-i%60,y-floor(i/60))<=r+.15)cells.push(y*60+x);
  return cells;
}
function record(text){
  world.log.unshift(world.year+" · "+text);
  world.log.length=min(world.log.length,24);
  toast(text,3.6);
}
function setTile(i,v,clan=-1){
  world.tiles[i]=v;
  world.claim[i]=structure(v)?clan:-1;
}
function addUnit(i,kind,clan=0){
  if(world.units.length>=(kind==="bug"?420:400))return;
  world.units.push({i,kind,clan,food:0,age:0});
}
function selectTool(n){
  tool=n;
  const g=floor(n/8);
  $("powers").replaceChildren();
  [...$("groups").children].forEach((b,i)=>b.classList.toggle("selected",g===i));
  for(let i=g*8;i<g*8+8;i++){
    const b=document.createElement("button"),[name,help]=powers[i];
    const icon=document.createElement("span");
    icon.textContent=name.split(" ")[0];
    if(i>=8&&i<=10)icon.classList.add("flag"+(i-8));
    b.append(icon,name.slice(name.indexOf(" ")+1));
    b.title=help;b.classList.toggle("selected",i===n);
    b.onclick=()=>{
      if(i>=8&&i<=10)world.active=i-8;
      selectTool(i);
      if(i===21||i===22){
        if(i===21)showCouncil("Müharibə elan etmək üçün iki tərəf seç.");
        else {world.pacts.fill("peace");world.war=false;record("Üç krallıq ümumi sülh sazişi imzaladı.")}
      }
    };
    $("powers").append(b);
  }
  $("hint").textContent=powers[n][1];
}
categories.forEach((name,i)=>{
  const b=document.createElement("button");b.textContent=name;
  b.onclick=()=>selectTool([1,11,16,24][i]);$("groups").append(b);
});
function enterWorld(data){
  world=Object.assign({active:0,war:false,log:[],quest:0,peace:0,
    stock:clans.map(()=>({food:8,wood:0,stone:0})),claim:data.tiles.map(v=>v===5?0:-1)},data);
  setupRealms();
  for(const u of world.units){u.age??=0;u.clan??=0}
  fx=[];clock=0;lastCell=-1;frozen=false;rate=radius=1;
  $("freeze").textContent="Ⅱ";$("speed").textContent="Sürət · 1×";$("brush").textContent="Fırça · 1";
  selectTool(1);change(3);stats();
}
function genesis(){
  if(!ownerMode&&!profile.unlocked)return;
  const tiles=around.map((_,i)=>{
    const x=i%60-30,y=floor(i/60)-20;
    const h=1-hypot(x/30,y/19)+.1*sin(x*.6)+.08*cos(y*.54+x*.25)+random()*.1;
    return h<.1?0:h<.16?7:h>.79?3:random()<.26?2:random()<.18?4:1;
  });
  enterWorld({tiles,units:[],year:0,pollution:0,wood:0});
  [735,1004,1819].forEach((i,k)=>{
    for(const j of around[i])setTile(j,pick([1,2,4]));
    setTile(i,1);addUnit(i,"human",k);addUnit(i+1,"human",k);addUnit(i-1,"animal");
  });
  for(let i=0;i<2400;i++)if(!tiles[i]&&random()<.023)addUnit(i,"fish");
  refreshCrowns(false);
  record("Üç qayıq sahilə çatdı. Aylin mayak üçün yer axtarır.");
  modal("III  /  Sahilə qayıdış",[
    "Üç qayığın adamları ayrıldı. Xəzər balıqçılarının torları, Odlar ustalarının daş çəkicləri, Çinar bağbanlarının isə bir ovuc toxumu var.",
    "Aylin sənə köhnə idarəetmə lövhəsini verir. «Dənizdə hələ insanlar var. Bizi tapa bilmələri üçün sahildə bir mayak tik.»",
    "Tikinti bölməsindən Mayak seç və suya bitişik sahilə toxun. Krallıqlar düyməsi ilə hökmdarları, orduları və diplomatiyanı idarə et."
  ],[["Sahilə çıx",()=>selectTool(20)]]);
}
function cell(){
  const x=floor((mouse.x-36)/14.4),y=floor((mouse.y-84)/14.4);
  return x<0||x>=60||y<0||y>=40?-1:y*60+x;
}
function paint(){
  const i=cell();
  if(i<0||i===lastCell)return;
  lastCell=i;
  const w=world,t=w.tiles,k=w.active;
  if(tool===21||tool===22)return;
  if(tool===23){
    const people=w.units.filter(u=>u.i===i);
    $("hint").textContent=regions[t[i]]+" · "+(clans[w.claim[i]]||"Sərbəst")+" · Canlı sayı "+people.length+" · "+(i%60+1)+", "+(floor(i/60)+1);
    return;
  }
  if(tool>=8&&tool<=14){
    if(tool===13?t[i]!==0:!walkable(t[i]))return toast(tool===13?"Dəniz seç.":"Quru ərazi seç.");
    if(w.units.length>=(tool===14?420:400))return toast("Canlı sayı həddə çatdı.");
    addUnit(i,["human","human","human","animal","wolf","fish","bug"][tool-8],k);
    return;
  }
  if(tool>=17&&tool<=20){
    if(!walkable(t[i])||tool===20&&!around[i].some(j=>!t[j]))return toast("Uyğun quru sahə seç. Mayak suyun yanında olmalıdır.");
    setTile(i,[5,12,13,14][tool-17],k);
    if(tool===17)addUnit(i,"human",k);
    return;
  }
  const area=disk(i,tool===27?radius+2:tool===29?radius+1:radius);
  for(const j of area){
    const v=t[j];
    if(tool<8)setTile(j,[0,1,2,3,4,7,8,15][tool]);
    if(tool===15&&[6,9,10].includes(v))setTile(j,1);
    if(tool===16&&walkable(v))setTile(j,11);
    if(tool===24&&[1,6,7,9,10].includes(v))setTile(j,v===9?3:v===10?1:4);
    if(tool===25&&[8,0,4].includes(v))setTile(j,v===8?0:v===0?7:15);
    if(tool===26&&walkable(v))setTile(j,10);
    if(tool===27)setTile(j,disk(i,radius+1).includes(j)?0:10);
    if(tool===28)setTile(j,j===i?9:10);
    if(tool===29)setTile(j,0);
    if(tool===30)setTile(j,6);
    if(tool===31&&[1,6,7,10].includes(v))setTile(j,15);
  }
  if(tool===31)w.stock.forEach(s=>s.food+=4);
  w.pollution=clamp(w.pollution+({15:-5,24:-4,26:3,27:12,28:9,30:17,31:-2}[tool]||0),0,100);
  w.units=w.units.filter(u=>(u.kind==="fish"?t[u.i]===0:walkable(t[u.i]))&&!(area.includes(u.i)&&(tool===30||tool===15&&u.kind==="bug")));
  if(tool>=24||tool===15){
    fx.push({i,tool,life:.55});
    if(tool>=26&&tool<=30)pulse(81,.18,.5);
  }
}
// Four turns per year. Apply vegetation changes from a snapshot before moving actors.
function simulate(){
  const w=world,t=w.tiles,old=t.slice(),nextYear=(w.turn=(w.turn||0)+1)%4===0;
  if(nextYear)w.year++;
  const season=w.turn%4,dead=new Set(),land=[];
  const oldHasBugs=w.units.some(u=>u.kind==="bug");
  let woods=0,houses=0;
  old.forEach((v,i)=>{
    const near=around[i];
    if(walkable(v))land.push(i);
    if(v===2)woods++;
    if(v===5)houses++;
    if(v===1&&season!==3&&random()<.03){
      if(near.some(j=>old[j]===2))setTile(i,2);
      else if(near.some(j=>[0,4,12].includes(old[j])))setTile(i,4);
    }
    if(v===10){
      if(random()<.65)setTile(i,6);
      for(const j of near)if([2,4,5,15].includes(old[j])&&random()<(season===1?.38:.12))setTile(j,10);
    }
    if(v===9){
      if(random()<.19)setTile(i,3);
      else setTile(pick(near),10);
    }
    if(v===6&&season===0&&random()<.09)setTile(i,1);
    if(v===12&&nextYear){
      w.stock[w.claim[i]].food+=5;
      for(const j of near)if(t[j]===1)setTile(j,4);
    }
    if(v===13){
      if(!w.war&&!oldHasBugs)return;
      const reach=disk(i,3);
      const enemy=w.units.find(u=>reach.includes(u.i)&&(u.kind==="bug"||u.kind==="soldier"&&hostile(w.claim[i],u.clan)));
      if(enemy)dead.add(enemy);
    }
  });
  const positions=new Map();
  for(const u of w.units){
    if(!positions.has(u.i))positions.set(u.i,[]);
    positions.get(u.i).push(u);
  }
  for(const u of [...w.units]){
    if(dead.has(u))continue;
    if(u.kind==="soldier")continue;
    const human=u.kind==="human",fish=u.kind==="fish",k=u.clan,s=w.stock[k];
    u.age++;
    if(fish?t[u.i]!==0:!walkable(t[u.i])){dead.add(u);continue}
    const choices=around[u.i].filter(j=>fish?!t[j]:walkable(t[j]));
    const meals=choices.filter(j=>[4,15].includes(t[j])||human&&t[j]===2);
    if(choices.length)u.i=pick((human||u.kind==="animal")&&meals.length?meals:choices);
    if(human&&t[u.i]===11)u.i=pick(around[u.i].filter(j=>walkable(t[j])))??u.i;
    const i=u.i,v=t[i];
    const nearby=[i,...around[i]].flatMap(j=>positions.get(j)||[]).filter(a=>!dead.has(a)&&a!==u);
    if(human){
      if(v===2){s.wood+=k===2?3:2;setTile(i,1)}
      if(v===4||v===15){s.food+=3;if(v===4)setTile(i,1)}
      if(around[i].some(j=>t[j]===3))s.stone+=k===1?2:1;
      const catchFish=nearby.find(a=>a.kind==="fish");
      if(catchFish&&random()<(k===0?.9:.35)){dead.add(catchFish);s.food+=5}
      if(nextYear){
        if(u.age>320){dead.add(u);continue}
        if(s.food>0){s.food--;u.food=0}
        else if(++u.food>=6){dead.add(u);continue}
      }
      if(t[i]===1&&s.wood>=4&&s.food>=4&&random()<.32){
        const building=s.stone>=4&&w.war?13:houses>=3&&random()<.3?12:5;
        setTile(i,building,k);s.wood-=4;s.food-=3;
        if(building===13)s.stone-=4;
        if(building===5){addUnit(i,"human",k);houses++;if([1,5,15,40].includes(houses))record(clans[k]+" tayfası yeni kənd saldı. Kənd sayı "+houses+".")}
      }
    }else if(u.kind==="animal"){
      if(v===4||v===15){if(v===4)setTile(i,1);if(++u.food>=5){addUnit(i,"animal");u.food=0}}
      if(u.age>120)dead.add(u);
    }else if(u.kind==="wolf"){
      const prey=nearby.find(a=>a.kind==="animal");
      if(prey){dead.add(prey);u.food+=5}
      if(--u.food< -36)dead.add(u);
    }else if(u.kind==="bug"){
      const prey=nearby.find(a=>a.kind==="human"||a.kind==="animal");
      if(prey)dead.add(prey);
      if(random()<.28)setTile(i,6);
      if(u.age>18)dead.add(u);
    }else if(fish&&nextYear&&random()<.08&&w.units.length<150)addUnit(i,"fish");
  }
  w.units=w.units.filter(u=>!dead.has(u));
  march(nextYear);
  if(nextYear&&!w.war){
    const sorted=[...w.stock].sort((a,b)=>a.food-b.food);
    if(sorted[2].food-sorted[0].food>5){sorted[2].food-=3;sorted[0].food+=3}
  }
  w.pollution=clamp(w.pollution+houses*.045-woods*.0012,0,100);
  if(w.pollution>45&&land.length&&random()<w.pollution/560){
    for(let n=0;n<6;n++)addUnit(pick(land),"bug");
    w.pollution-=12;
    record("Tunellər açıldı! Mutantlara qarşı Şəfa və Qala istifadə et.");
  }
  const light=t.indexOf(14);
  if(w.quest===0&&light>=0){
    w.quest=1;reportEvent("boat");
    for(let k=0;k<3;k++)addUnit(light,"human",k);
    record("Aylin son qayığı gətirdi. İndi üç ailəyə ev lazımdır.");
  }else if(w.quest===1&&houses>=3){
    w.quest=2;reportEvent("poison");record("Üç ocaq yandı. Aylin köhnə zavodun zəhər çənlərini tapdı.");
    w.pollution=max(55,w.pollution);
  }else if(w.quest===2){
    w.peace=!w.war&&w.pollution<25&&houses>=3&&light>=0&&w.units.some(u=>u.kind==="human")?w.peace+1:0;
    if(w.peace>=12){
      w.quest=3;record("Yeni Bakı yarandı. Radioda ilk dəfə uşaq gülüşü eşidilir.");
      modal("Epilog  /  Yeni Bakı",["Üç il sonra Aylin ilk toxumun cücərdiyi yerdə radionu işə saldı. Bu dəfə cavab tək bir səsdən gəlmədi. Sahil boyu evlər bir-bir işıqlandı.","Hekayə bitdi. Tayfalar yaşayır və dünyanın gələcəyini hələ də sən seçirsən."],[["Sərbəst davam et",()=>{}]]);
    }
  }
}
function stats(){
  const w=world,people=w.units.filter(u=>u.kind==="human").length,n=w.tiles.filter(v=>v===5).length;
  $("stats").textContent="İl "+w.year+" · "+seasons[(w.turn||0)%4]+" · "+(w.war?"Döyüş":"Sülh")+"\nƏhali "+people+" · Kənd "+n+"\nÇirklənmə "+Math.round(w.pollution)+"% · "+clans[w.active];
  $("missions").textContent=["I  /  Sahildə mayak tik","II  /  Üç kənd qur · "+min(3,n)+"/3","III  /  3 kənd, mayak, sülh, çirklənmə <25% · "+w.peace+"/12 fəsil","✧ Yeni Bakı · Sərbəst dünya"][w.quest];
}
$("journal").onclick=()=>{
  const w=world;
  modal("Dünya salnaməsi",clans.map((name,k)=>{
    const s=w.stock[k];
    return name+"  ·  "+w.units.filter(u=>u.kind==="human"&&u.clan===k).length+" sakin · "+s.food+" ərzaq · "+s.wood+" odun · "+s.stone+" daş";
  }).concat(w.log.slice(0,8)),[back]);
};
$("brush").onclick=()=>{radius=({0:1,1:2,2:4,4:0})[radius];$("brush").textContent="Fırça · "+radius};
$("speed").onclick=()=>{rate=rate===4?1:rate*2;$("speed").textContent="Sürət · "+rate+"×"};
$("freeze").onclick=()=>{frozen=!frozen;$("freeze").textContent=frozen?"▶":"Ⅱ"};
// Draw at logical 12px per cell and scale the complete map once.
function terrain(v,i){
  const x=i%60*12,y=floor(i/60)*12,season=(world.turn||0)%4;
  const color=v===1?["#88b969","#a8b757","#be974d","#dbe3ce"][season]:palette[v];
  rect(x,y,12.1,12.1,color);
  if(i*37%11<5)rect(x,y,12,12,"#00272215");
  if(v===0){
    if(around[i].some(j=>world.tiles[j]))rect(x,y,12,12,"#62d8ce66");
    if(i%3===0)rect(x+3+sin(time+i)*2,y+6,6,1,"#a6ede777");
  }else if(v===2||v===15){
    rect(x+5,y+5,2,7,"#583923");
    oval(x+6,y+5,5,5,"#1e503c");
    oval(x+5,y+3,4,4,["#58a248","#417f41","#d48436","#b7dac4"][season]);
    if(v===15)rect(x+5,y+3,3,3,"#ff5740");
  }else if(v===3){
    line([[x+1,y+11],[x+6,y+1],[x+11,y+11]],"#454857",3);
    line([[x+4,y+5],[x+6,y+1],[x+8,y+5]],"#edf1ec",2);
  }else if(v===4){
    for(let j=1;j<11;j+=3)rect(x+j,y+1,1,9,"#fae56b");
  }else if(structure(v)){
    rect(x+1,y+5,10,7,v===13?"#969dae":"#f3ddaa");
    rect(x+5,y+8,2,4,"#462d28");
    line([[x,y+6],[x+6,y+1],[x+12,y+6]],"#a14326",3);
    if(v===13)for(let j=1;j<12;j+=4)rect(x+j,y+1,3,6,"#c4d2d5");
    if(v===12)for(let j=0;j<4;j++){
      const a=time+j*PI/2;
      line([[x+6,y+5],[x+6+cos(a)*7,y+5+sin(a)*7]],"#fbf1c6",2);
    }
    if(v===14){
      rect(x+3,y-6,6,17,"#fff5c9");rect(x+3,y-2,6,4,"#dd4936");
      glow(x+6,y-6,30+sin(time*3)*8,"#ffec79");
    }
    rect(x+1,y-3,2,8,"#473832");rect(x+2,y-3,7,4,flags[world.claim[i]]);
  }else if(v===9||v===10){
    oval(x+6,y+5,4,5+sin(i+time*7)*2,"#ffbc39");
    oval(x+6,y+7,2,3,"#fff49c");
  }else if(v===11)rect(x+2,y+4,8,3,"#bdb199");
}
function planet(dt){
  if(down)paint();
  if(!frozen)clock+=dt*rate;
  if(clock>=.6){simulate();clock-=.6;stats()}
  if(down||frozen)stats();
  rect(0,0,1200,720,"#081517");
  glow(520,320,740,"#295251");
  rect(33,81,870,582,"#647d72");
  c.save();c.translate(36,84);c.scale(1.2,1.2);
  world.tiles.forEach(terrain);
  for(const u of world.units){
    const x=u.i%60*12+6,y=floor(u.i/60)*12+6;
    if(u.kind==="soldier")drawSoldier(u,x,y);
    else if(u.kind==="bug")insect(x,y,time,.43,time*7);
    else if(u.kind==="human"){
      rect(x-4,y-2,8,9,"#213341");rect(x-3,y-1,6,6,flags[u.clan]);oval(x,y-3,3,3,"#ffdbaf");
    }else if(u.kind==="fish"){
      oval(x,y,4,1.7,"#91ddea");rect(x-5,y-2,2,4,"#e6fffc");
    }else{
      oval(x,y,5,3,u.kind==="wolf"?"#2b2733":"#8e4828");
      oval(x+4,y-2,2.5,2.5,u.kind==="wolf"?"#5f6063":"#ffd191");
    }
  }
  drawCrowns();
  for(const e of fx){
    e.life-=dt;
    const x=e.i%60*12+6,y=floor(e.i/60)*12+6;
    if(e.tool===26)line([[x-28,0],[x+5,y/2],[x-7,y*.59],[x,y]],"#fff8c4",3);
    c.strokeStyle=e.tool===24?"#7edfff":"#ffdb86";c.lineWidth=1.3;
    c.beginPath();c.arc(x,y,4+(.55-e.life)*68,0,tau);c.stroke();
  }
  fx=fx.filter(e=>e.life>0);
  const i=cell();
  if(i>=0){
    c.strokeStyle="#fffbe8";c.lineWidth=.9;
    for(const j of disk(i,tool>=8&&tool<=14||tool>=17&&tool<=23?0:radius))c.strokeRect(j%60*12,floor(j/60)*12,12,12);
  }
  c.restore();
}
