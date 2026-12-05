const $ = id => document.getElementById(id);
const weapons = [
 {id:"sword",name:"鉄の剣",eng:"IRON SWORD",icon:"⚔️",desc:"扱いやすい標準武器",atk:12,rate:1},
 {id:"axe",name:"バトルアックス",eng:"BATTLE AXE",icon:"🪓",desc:"一撃が重いが少し隙が大きい",atk:19,rate:1.35},
 {id:"staff",name:"魔法の杖",eng:"ARCANE STAFF",icon:"🪄",desc:"魔力で敵を攻撃する",atk:10,rate:.9},
 {id:"dagger",name:"双短剣",eng:"DUAL DAGGERS",icon:"🗡️",desc:"素早い連続攻撃が得意",atk:8,rate:.65}
];
const roomTypes = [
 {type:"battle",name:"魔物の部屋",icon:"⚔️",sub:"敵を倒してゴールドを獲得"},
 {type:"slot",name:"スロット部屋",icon:"🎰",sub:"3つの強化候補から選択"},
 {type:"chest",name:"宝箱の部屋",icon:"💎",sub:"ランダムな報酬"},
 {type:"shop",name:"ショップ",icon:"🛒",sub:"ゴールドで回復"},
 {type:"forge",name:"鍛冶場",icon:"🔥",sub:"武器の強化候補を選択"}
];
const upgrades = [
 {name:"鋭い刃",icon:"🗡️",desc:"武器攻撃力 +5",kind:"atk",value:5},
 {name:"重量強化",icon:"🔨",desc:"武器攻撃力 +9",kind:"atk",value:9},
 {name:"炎の刃",icon:"🔥",desc:"攻撃時に炎ダメージ +4",kind:"fire",value:4},
 {name:"雷の刻印",icon:"⚡",desc:"攻撃時に雷ダメージ +3",kind:"thunder",value:3},
 {name:"吸血の刃",icon:"🩸",desc:"攻撃するたびHPを3回復",kind:"heal",value:3}
];
const passives = [
 {name:"剣士の心得",icon:"⚔️",desc:"攻撃力 +4",kind:"atk",value:4},
 {name:"生命の石",icon:"❤️",desc:"最大HP +20、HPも回復",kind:"hp",value:20},
 {name:"幸運のお守り",icon:"🍀",desc:"獲得ゴールド +30%",kind:"gold",value:1.3},
 {name:"守護の盾",icon:"🛡️",desc:"受けるダメージを3軽減",kind:"def",value:3},
 {name:"俊足",icon:"💨",desc:"攻撃時の追加ダメージ +2",kind:"speed",value:2}
];
let state;
function freshState(){
 return {run:1,hp:100,maxHp:100,gold:0,room:1,maxRooms:5,weapon:weapons[0],baseAtk:0,passives:[],weaponUps:[],def:0,goldMult:1,fire:0,thunder:0,heal:0,speed:0,enemy:null,turn:0,skillCooldown:0,roomChoices:[],lastRoom:null};
}
function show(id){["mapScreen","battleScreen","slotScreen","eventScreen"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
function updateHUD(){
 $("hpText").textContent=`${state.hp} / ${state.maxHp}`;$("hpBar").style.width=`${Math.max(0,state.hp/state.maxHp*100)}%`;
 $("goldText").textContent=`${state.gold} G`;$("weaponText").textContent=state.weapon.eng;$("roomText").textContent=`${state.room} / ${state.maxRooms}`;
 $("runNo").textContent=String(state.run).padStart(2,"0");$("attackText").textContent=attackPower();
 $("buildWeapon").textContent=state.weapon.name;$("weaponDesc").textContent=state.weapon.desc;
 $("passiveList").textContent=state.passives.length?state.passives.map(x=>x.name).join("・"):"なし";
 $("upgradeList").textContent=state.weaponUps.length?state.weaponUps.map(x=>x.name).join("・"):"なし";
}
function attackPower(){return state.weapon.atk+state.baseAtk+state.speed;}
function buildMap(){
 show("mapScreen");const root=$("mapNodes");root.innerHTML="";
 const picks=state.room===state.maxRooms?[{type:"boss",name:"ボスの間",icon:"👹",sub:"最終決戦"}]:Array.from({length:3},()=>roomTypes[Math.floor(Math.random()*roomTypes.length)]);
 state.roomChoices=picks;
 picks.forEach((p,i)=>{const b=document.createElement("button");b.className="node";b.innerHTML=`<span class="icon">${p.icon}</span><b>${p.name}</b><small>${p.sub}</small>`;b.addEventListener("click",()=>enterRoom(p));root.appendChild(b);});
}
function enterRoom(room){
 state.lastRoom=room.type;
 if(room.type==="battle"||room.type==="boss"){startBattle(room.type==="boss");return;}
 if(room.type==="slot"||room.type==="forge"){openSlot(room.type);return;}
 if(room.type==="chest"){show("eventScreen");$("eventTitle").textContent="宝箱を発見！";$("eventChip").textContent="宝箱";$("eventIcon").textContent="💎";$("eventText").textContent="宝箱の中からゴールドと回復薬を見つけた！";$("eventBtn").textContent="報酬を受け取る";$("eventBtn").onclick=()=>{state.gold+=Math.round(20*state.goldMult);state.hp=Math.min(state.maxHp,state.hp+15);nextRoom();};return;}
 if(room.type==="shop"){show("eventScreen");$("eventTitle").textContent="旅の商人";$("eventChip").textContent="ショップ";$("eventIcon").textContent="🛒";$("eventText").textContent=`30GでHPを25回復できる。現在の所持金：${state.gold}G`;$("eventBtn").textContent=state.gold>=30?"30Gで回復する":"無料で通り過ぎる";$("eventBtn").onclick=()=>{if(state.gold>=30){state.gold-=30;state.hp=Math.min(state.maxHp,state.hp+25);}nextRoom();};return;}
}
function startBattle(boss=false){
 show("battleScreen");$("roomTypeLabel").textContent=boss?"FINAL BOSS":"BATTLE ROOM";$("roomTitle").textContent=boss?"ダンジョンボス":"魔物の部屋";$("roomChip").textContent=boss?"ボス":"戦闘";
 const pool=boss?{name:"ダンジョンナイト",icon:"👹",hp:115,atk:15}:{name:["スライム","ゴブリン","コウモリ","骸骨兵"][Math.floor(Math.random()*4)],icon:["🟢","👺","🦇","💀"][Math.floor(Math.random()*4)],hp:30+state.room*9,atk:7+state.room*2};
 state.enemy={...pool,maxHp:pool.hp,boss};state.turn=0;state.skillCooldown=0;$("enemyName").textContent=pool.name;$("enemySprite").textContent=pool.icon;$("battleLog").textContent="敵が現れた！攻撃してみよう。";$("rewardArea").classList.add("hidden");$("attackBtn").disabled=false;$("specialBtn").disabled=false;updateEnemy();
}
function updateEnemy(){$("enemyHp").textContent=Math.max(0,state.enemy.hp);$("enemyBar").style.width=`${Math.max(0,state.enemy.hp/state.enemy.maxHp*100)}%`;}
function playerAttack(special=false){
 if(!state.enemy||state.enemy.hp<=0)return;
 let damage=attackPower();
 if(special)damage=Math.round(damage*2.2);
 damage+=state.fire+state.thunder;
 state.enemy.hp-=damage;state.turn++;
 let msg=`${state.weapon.name}で${damage}ダメージ！`;
 if(state.fire)msg+=` 炎が${state.fire}ダメージ！`;
 if(state.thunder)msg+=` 雷が${state.thunder}ダメージ！`;
 if(state.heal){state.hp=Math.min(state.maxHp,state.hp+state.heal);msg+=` HPが${state.heal}回復！`;}
 $("battleLog").textContent=msg;updateEnemy();
 if(state.enemy.hp<=0){winBattle();return;}
 enemyTurn();
 if(special)state.skillCooldown=3;
}
function enemyTurn(){
 if(state.enemy.hp<=0)return;
 if(state.skillCooldown>0)state.skillCooldown--;
 const damage=Math.max(1,state.enemy.atk-state.def);state.hp-=damage;
 $("battleLog").textContent+=` 敵の反撃！ ${damage}ダメージを受けた。`;updateHUD();
 if(state.hp<=0)gameOver();
}
function winBattle(){
 $("attackBtn").disabled=true;$("specialBtn").disabled=true;
 const reward=Math.round((15+state.room*5)*state.goldMult);state.gold+=reward;
 $("battleLog").textContent=`敵を倒した！ ${reward}Gを獲得！`;
 $("rewardArea").classList.remove("hidden");$("rewardArea").innerHTML=`<b>勝利！</b><p>${reward}Gを獲得した。</p><button class="primary" id="continueBtn">次へ進む</button>`;
 $("continueBtn").onclick=nextRoom;updateHUD();
}
function openSlot(mode){
 show("slotScreen");$("slotChoices").innerHTML="";$("spinBtn").disabled=false;$("spinBtn").textContent=mode==="forge"?"武器強化スロットを回す":"スロットを回す";
 $("spinBtn").onclick=()=>spin(mode);
}
function spin(mode){
 $("spinBtn").disabled=true;$("spinBtn").textContent="抽選中…";
 const symbols=["⚔️","🔥","❤️","⚡","🍀","🛡️","💎"];
 let count=0;const timer=setInterval(()=>{for(let i=1;i<=3;i++)$(`reel${i}`).textContent=symbols[Math.floor(Math.random()*symbols.length)];if(++count>9){clearInterval(timer);showChoices(mode);}},75);
}
function showChoices(mode){
 const pool=mode==="forge"?upgrades:passives;const choices=[...pool].sort(()=>Math.random()-.5).slice(0,3);const root=$("slotChoices");root.innerHTML="<p class='hint'>獲得する強化を1つ選んでください。</p>";
 choices.forEach(item=>{const b=document.createElement("button");b.className="choice";b.innerHTML=`<div class="icon">${item.icon}</div><b>${item.name}</b><p>${item.desc}</p>`;b.onclick=()=>{applyChoice(item,mode);nextRoom();};root.appendChild(b);});
}
function applyChoice(item,mode){
 if(mode==="forge"){state.weaponUps.push(item);if(item.kind==="atk")state.baseAtk+=item.value;if(item.kind==="fire")state.fire+=item.value;if(item.kind==="thunder")state.thunder+=item.value;if(item.kind==="heal")state.heal+=item.value;}
 else{state.passives.push(item);if(item.kind==="atk")state.baseAtk+=item.value;if(item.kind==="hp"){state.maxHp+=item.value;state.hp=Math.min(state.maxHp,state.hp+item.value);}if(item.kind==="gold")state.goldMult*=item.value;if(item.kind==="def")state.def+=item.value;if(item.kind==="speed")state.speed+=item.value;}
 updateHUD();
}
function nextRoom(){
 if(state.room>=state.maxRooms){show("eventScreen");$("eventTitle").textContent="ダンジョン制覇！";$("eventChip").textContent="CLEAR";$("eventIcon").textContent="🏆";$("eventText").textContent="ボスを撃破した！今回の冒険は大成功だ。";$("eventBtn").textContent="もう一度挑戦";$("eventBtn").onclick=()=>restart();return;}
 state.room++;updateHUD();buildMap();
}
function gameOver(){$("gameOverText").textContent=`${state.room}階層で力尽きた。獲得ゴールド ${state.gold}G`; $("gameOver").classList.remove("hidden");}
function restart(){state=freshState();$("gameOver").classList.add("hidden");updateHUD();buildMap();}
function initWeaponChoice(){
 const options=weapons.slice(1).map(w=>({...w}));
 const chosen=options[Math.floor(Math.random()*options.length)];
 // Start with a randomly selected weapon to demonstrate multiple weapon choices.
 state.weapon=chosen;
}
$("attackBtn").onclick=()=>playerAttack(false);
$("specialBtn").onclick=()=>{if(state.skillCooldown>0){$("battleLog").textContent=`スキルはあと${state.skillCooldown}ターンで使える。`;return;}playerAttack(true);};
$("restartBtn").onclick=restart;
document.addEventListener("keydown",e=>{if(e.code==="Space"&&!$("battleScreen").classList.contains("hidden")){e.preventDefault();playerAttack(false);}});
state=freshState();initWeaponChoice();updateHUD();buildMap();
