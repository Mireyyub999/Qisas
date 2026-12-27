"use strict";
// Pair IDs are stable in saved games. Crowns belong to living citizens.
const pairs=[[0,1],[0,2],[1,2]];
const treatyNames={peace:"Sülh",trade:"Ticarət",alliance:"İttifaq",war:"Müharibə"};
const dynasties=[["Dəniz","Tural","Aysu","Sahil"],["Alp","Günel","Aslan","Ülkər"],["Turan","Lalə","Eldar","Nərgiz"]];
function setupRealms(){
  const w=world;
  w.pacts??=pairs.map(()=>w.war?"war":"peace");
  w.houses??=clans.map(()=>({generation:0,empire:false,guard:false}));
  refreshCrowns(false);
}
function relation(a,b){
  if(a===b)return "self";
  return world.pacts[pairs.findIndex(pair=>pair.includes(a)&&pair.includes(b))];
}
function hostile(a,b){return relation(a,b)==="war"}
function census(k){
  const w=world,army=w.units.filter(u=>u.clan===k&&u.kind==="soldier");
  const citizens=w.units.filter(u=>u.kind==="human"&&u.clan===k);
  const forts=[],towns=[];
  w.claim.forEach((owner,i)=>{
    if(owner!==k)return;
    if(w.tiles[i]===5)towns.push(i);
    if(w.tiles[i]===13)forts.push(i);
  });
  return {army,citizens,forts,towns,king:citizens.find(u=>u.crown)};
}
function regent(k){
  const h=world.houses[k];
  return dynasties[k][(h.generation-1)%4]+" "+h.generation;
}
function refreshCrowns(announce=true){
  world.houses.forEach((h,k)=>{
    const info=census(k);
    if(!info.king&&info.citizens.length){
      info.citizens[0].crown=true;
      h.generation++;
      if(announce)record(clans[k]+" taxtına "+regent(k)+" çıxdı.");
    }
    const empire=info.towns.length>=4&&info.forts.length>=1&&!!info.citizens.length;
    if(announce&&empire!==h.empire)record(clans[k]+(empire?" imperiyaya çevrildi.":" imperiya statusunu itirdi."));
    h.empire=empire;
  });
}
function negotiate(a,b,kind){
  const index=pairs.findIndex(pair=>pair.includes(a)&&pair.includes(b));
  if(a===b||index<0)return;
  world.pacts[index]=kind;
  world.war=world.pacts.includes("war");
  record(clans[a]+" və "+clans[b]+" · "+treatyNames[kind]);
}
function raiseArmy(k,paid=true){
  const info=census(k),s=world.stock[k];
  if(!info.king)return "Əvvəl bu tayfadan bir sakin yarat.";
  if(!info.forts.length&&!info.towns.length)return "Əvvəl kənd və ya qala tik.";
  const maxArmy=world.houses[k].empire?24:12;
  const count=min(3,maxArmy-info.army.length,400-world.units.length);
  if(count<=0)return "Ordu və ya dünya əhali həddinə çatıb.";
  if(paid&&(s.food<3||s.wood<1))return "3 ərzaq və 1 odun lazımdır. Zəmi və meşə sal.";
  if(paid){s.food-=3;s.wood--}
  const home=info.forts[0]??info.towns[0];
  const sites=disk(home,2).filter(i=>walkable(world.tiles[i]));
  for(let j=0;j<count;j++){
    world.units.push({kind:"soldier",i:sites[j%sites.length],food:0,clan:k,hp:6,age:0});
  }
  return count+" əsgər xidmətə başladı.";
}
// Multi-source routing allows a formation to find the nearest reachable target.
function routes(goals){
  const next=new Int16Array(2400).fill(-1),queue=[...new Set(goals)];
  for(const i of queue)next[i]=i;
  for(let j=0;j<queue.length;j++){
    const i=queue[j];
    for(const n of around[i]){
      if(next[n]!==-1||!walkable(world.tiles[n]))continue;
      next[n]=i;queue.push(n);
    }
  }
  return next;
}
function march(annual){
  const w=world;
  if(annual){
    pairs.forEach(([a,b],i)=>{
      if(["trade","alliance"].includes(w.pacts[i])){
        for(const k of [a,b]){w.stock[k].food+=2;w.stock[k].wood++}
      }
    });
    w.houses.forEach((h,k)=>{
      if(h.empire){w.stock[k].food+=4;w.stock[k].stone+=2}
      if(census(k).army.length<3&&clans.some((_,b)=>hostile(k,b)))raiseArmy(k);
    });
  }
  const reports=clans.map((_,k)=>census(k));
  const casualties=new Set();
  for(let k=0;k<3;k++){
    const {army,towns,forts,king}=reports[k];
    if(!army.length)continue;
    const enemies=[],allies=[];
    for(let b=0;b<3;b++){
      if(hostile(k,b))enemies.push(b);
      if(relation(k,b)==="alliance")allies.push(b);
    }
    const aids=b=>allies.some(a=>hostile(a,b))&&relation(k,b)==="peace";
    const foes=w.units.filter(u=>u.kind==="bug"||u.kind==="soldier"&&(enemies.includes(u.clan)||aids(u.clan)));
    const def=w.houses[k].guard;
    const targets=def?[]:enemies.flatMap(b=>[...reports[b].towns,...reports[b].forts]);
    const home=[...forts,...towns];
    if(!home.length&&king)home.push(king.i);
    const goals=targets.length?targets:!def&&foes.length?foes.map(u=>u.i):home;
    const next=routes(goals);
    for(const u of army){
      if(casualties.has(u))continue;
      u.age++;
      if(!walkable(w.tiles[u.i])){casualties.add(u);continue}
      if(annual&&u.age%4===0){
        if(w.stock[k].food)w.stock[k].food--;
        else u.hp--;
      }
      if(u.hp<=0){casualties.add(u);continue}
      const nearby=disk(u.i,1);
      const foe=foes.find(f=>!casualties.has(f)&&nearby.includes(f.i));
      if(foe){
        foe.hp=(foe.hp??3)-(w.houses[k].empire?3:2);
        if(foe.hp<=0)casualties.add(foe);
        continue;
      }
      const step=next[u.i];
      if(step>=0&&step!==u.i)u.i=step;
      else if(step===u.i&&!targets.length){
        const choices=around[u.i].filter(j=>walkable(w.tiles[j]));
        if(choices.length)u.i=pick(choices);
      }
      const owner=w.claim[u.i];
      if(!def&&owner>=0&&hostile(k,owner)){
        w.claim[u.i]=k;
        record(clans[k]+" ordusu "+clans[owner]+" torpağında "+regions[w.tiles[u.i]].toLocaleLowerCase("az")+" ələ keçirdi.");
      }
    }
  }
  w.units=w.units.filter(u=>!casualties.has(u));
  refreshCrowns();
}
function drawSoldier(u,x,y){
  rect(x-3,y-3,7,8,"#16212c");
  rect(x-4,y-1,6,6,flags[u.clan]);rect(x-2,y-6,5,4,"#dad8ca");
  line([[x+4,y+5],[x+4,y-7]],"#faf0cf",1.4);
}
function drawCrowns(){
  for(const u of world.units){
    if(!u.crown)continue;
    const x=u.i%60*12+6,y=floor(u.i/60)*12;
    glow(x,y,14,"#ffde7280");
    line([[x-5,y-6],[x-4,y-1],[x,y-5],[x+4,y-1],[x+5,y-6]],"#ffdf73",2);
  }
}
let counterpart=1;
function showCouncil(message=""){
  if(state!==3)return;
  release();
  refreshCrowns(false);
  const k=world.active,h=world.houses[k],s=world.stock[k];
  if(k===counterpart)counterpart=(k+1)%3;
  const b=counterpart;
  panel.replaceChildren();
  function element(parent,tag,txt="",cls=""){
    const e=document.createElement(tag);
    e.className=cls;e.textContent=txt;parent.append(e);return e;
  }
  function button(parent,txt,fn,cls=""){
    const btn=element(parent,"button",txt,cls);btn.onclick=fn;return btn;
  }
  const court=element(panel,"div","","court");
  element(court,"h2","♛  Hökmdarlar şurası");
  const cards=element(court,"section");
  clans.forEach((name,i)=>{
    const info=census(i);
    const title=world.houses[i].empire?"imperiyası":"krallığı";
    const leader=info.king?regent(i):"Taxt boşdur";
    button(cards,name+" "+title+"\n"+leader+"\n"+info.towns.length+" kənd · "+info.forts.length+" qala\n"+info.army.length+" əsgər",()=>{
      world.active=i;showCouncil();
    },"banner"+(k===i?" selected":""));
  });
  element(court,"div",clans[k]+"  ·  "+s.food+" ərzaq  ·  "+s.wood+" odun  ·  "+s.stone+" daş","gold");
  element(court,"div","4 kənd və 1 qala imperiya yaradır. İmperiya daha güclü əsgərlər və illik əlavə ehtiyat qazanır.");
  const recruit=element(court,"section","","sides");
  button(recruit,"Əsgər topla · 3 ərzaq, 1 odun",()=>showCouncil(raiseArmy(k)));
  button(recruit,h.guard?"Müdafiə → Hücuma keç":"Hücum → Müdafiəyə keç",()=>{
    h.guard=!h.guard;showCouncil(h.guard?"Ordu yaşayış məntəqələrini qoruyur.":"Ordu müharibədə rəqibin torpaqlarına yürüş edir.");
  });
  element(court,"div","Diplomatiya · Qarşı tərəfi seç");
  const sides=element(court,"section","","sides");
  clans.forEach((name,i)=>{
    if(i!==k)button(sides,name+" · "+treatyNames[relation(k,i)],()=>{
      counterpart=i;showCouncil();
    },b===i?"selected":"");
  });
  const deals=element(court,"section","","treaties");
  for(const [kind,name] of Object.entries(treatyNames)){
    button(deals,name,()=>{negotiate(k,b,kind);showCouncil()},relation(k,b)===kind?"selected":"");
  }
  const notes={peace:"Ordular bir-birinə hücum etmir.",trade:"Hər il hər iki tərəfə 2 ərzaq və 1 odun gəlir.",alliance:"Ticarət davam edir. Müttəfiqlər düşmən ordularına qarşı birgə döyüşür.",war:"Əsgərlər rəqibin kənd və qalalarını ələ keçirir."};
  element(court,"div",message||notes[relation(k,b)],"gold");
  button(court,"Xəritəyə qayıt",()=>{panel.close();stats()},"dismiss");
  if(!panel.open)panel.showModal();
}
$("council").onclick=()=>showCouncil();
