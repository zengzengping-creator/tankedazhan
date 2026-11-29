// V2.0 entry flow, island interaction and garage.
(function(){
const maps=["城市","沙漠","雪地","军事基地"];
const esc=escapePartyHtml;
const owned=()=>Object.entries(PLAYER_TANK_CLASSES).filter(([id])=>isTankUnlocked(id));
globalThis.arenaLoadout=()=>({tank:isTankUnlocked(selectedPlayerTank)?selectedPlayerTank:"normal",weapon:globalThis.ownedArenaWeapons().includes(islandData.secretWeapon)?islandData.secretWeapon:"ap"});
function panel(title){const m=document.getElementById("meta-modal");m.classList.remove("hidden");document.getElementById("meta-modal-title").textContent=title;return document.getElementById("meta-modal-body");}
globalThis.openBattleSetup=function(mode="story"){
 const body=panel("战斗准备 · V2.0"),load=arenaLoadout();
 body.innerHTML='<div class="meta-recharge-rate"><b>选择本局地图、坦克和秘密武器</b><small>普通攻击：空格 · 技能：Q · 秘密武器：O（整局2次）</small></div><div id="v2-map-grid" class="party-mode-grid">'+maps.map((n,i)=>'<button data-map="'+i+'" style="background:'+["#405b70","#9d794a","#7394aa","#425d49"][i]+';color:white"><strong>'+["🏙️","🏜️","❄️","🏰"][i]+'</strong><b>'+n+'</b></button>').join("")+'</div><label>出战坦克<select id="v2-tank">'+owned().map(([id,t])=>'<option value="'+esc(id)+'" '+(id===load.tank?'selected':'')+'>'+esc(t.name)+'</option>').join("")+'</select></label><label>秘密武器<select id="v2-weapon">'+ownedArenaWeapons().map(id=>'<option value="'+id+'" '+(id===load.weapon?'selected':'')+'>'+esc(ARSENAL_WEAPONS[id].name)+'</option>').join("")+'</select></label><label>画质<select id="v2-quality"><option value="smooth">流畅</option><option value="hd">高清（默认）</option><option value="ultra">极致</option></select></label><p id="v2-selected"></p><button id="v2-shop">炮台商店</button><button id="v2-fight">确认并开始战斗</button>';
 const previewLabel=document.createElement("p");previewLabel.textContent="游戏内3D实景预览 · 正在加载";previewLabel.style.cssText="font-size:12px;color:#a6cbd8;margin:8px 0 4px";
 const previewCanvas=document.createElement("canvas");previewCanvas.width=640;previewCanvas.height=400;previewCanvas.style.cssText="display:block;width:100%;border-radius:12px;aspect-ratio:16/10;background:#18232c";body.querySelector("#v2-map-grid").after(previewLabel,previewCanvas);
 let preview=null,previewTimer=null,previewObserver=null,previewStarted=performance.now(),previewDisposed=false;
 function destroyPreview(){if(previewDisposed)return;previewDisposed=true;clearInterval(previewTimer);previewObserver?.disconnect();preview?.dispose();preview=null;}
 function renderPreview(){if(previewDisposed)return;const modal=document.getElementById("meta-modal");if(!previewCanvas.isConnected||modal.classList.contains("hidden"))return destroyPreview();
   if(!globalThis.createArena3D){if(performance.now()-previewStarted>12000){previewLabel.textContent="3D暂不可用 · 保留文字地图选择";clearInterval(previewTimer);}return;}
   try{if(!preview)preview=globalThis.createArena3D(previewCanvas,{preview:true});const id=body.querySelector("#v2-tank")?.value||"normal",tank=PLAYER_TANK_CLASSES[id]||PLAYER_TANK_CLASSES.normal,walls=[];
     for(let y=120;y<=320;y+=100)for(let x=85;x<=435;x+=115)if((x+y+1+map)%(map===1?4:3)!==0&&!(map===2&&x<200))walls.push({x,y,w:32,h:32,hp:2});
     preview.render({theme:map,stage:1,walls,players:[{id:"preview-"+id,tank:id,color:tank.color||"#e8ba63",x:260,y:408,dir:0,hp:1}],enemies:[{id:"preview-enemy",x:260,y:52,dir:2,hp:1,boss:true}],shots:[],items:[]});
     previewLabel.textContent=maps[map]+" · "+tank.name+" · 游戏实际3D模型";
   }catch(e){console.warn("Map preview unavailable",e);previewLabel.textContent="3D预览暂不可用，仍可开始游戏";destroyPreview();}
 }
 previewObserver=new MutationObserver(()=>{if(!previewCanvas.isConnected||document.getElementById("meta-modal").classList.contains("hidden"))destroyPreview();});previewObserver.observe(document.getElementById("meta-modal"),{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
 let map=Number(partyHubData.selectedMap)||0;function paint(){body.querySelector("#v2-selected").textContent="已选地图："+maps[map];body.querySelectorAll("[data-map]").forEach(b=>{b.style.outline=Number(b.dataset.map)===map?"3px solid #ffe18a":"none";});renderPreview();}paint();previewTimer=setInterval(()=>{if(!preview)renderPreview();else clearInterval(previewTimer);},500);body.querySelector("#v2-tank").onchange=renderPreview;const qualitySelect=body.querySelector("#v2-quality");try{qualitySelect.value=localStorage.getItem("tankVisualQuality_v2")||"hd";}catch(_){qualitySelect.value="hd";}qualitySelect.onchange=()=>{try{localStorage.setItem("tankVisualQuality_v2",qualitySelect.value);}catch(_){}renderPreview();};body.querySelectorAll("[data-map]").forEach(b=>b.onclick=()=>{map=Number(b.dataset.map);paint();});body.querySelector("#v2-shop").onclick=()=>{destroyPreview();openMetaPanel("arsenal");};body.querySelector("#v2-fight").onclick=()=>{const tank=body.querySelector("#v2-tank").value,weapon=body.querySelector("#v2-weapon").value;if(!isTankUnlocked(tank)||!ownedArenaWeapons().includes(weapon))return;selectPlayerTank(tank);islandData.secretWeapon=weapon;partyHubData.selectedMap=map;saveIslandData();savePartyHubData();destroyPreview();startSoloArena(mode,map,weapon);};
};
startBtn.addEventListener("click",e=>{if(["menu","win","gameover"].includes(state)){e.preventDefault();e.stopImmediatePropagation();openBattleSetup("story");}},true);
const oldStart=startSelectedPartyMode;startSelectedPartyMode=function(){const mode=partyHubData.lastMode||"story";if(["story","survival","bossrush"].includes(mode))return openBattleSetup(mode);return oldStart();};
const oldPanel=openMetaPanel;openMetaPanel=function(type){if(type!=="garage-v2"&&type!=="cafe-v2")return oldPanel(type);
const body=panel(type==="garage-v2"?"坦克改装车间":"海景咖啡馆");if(type==="cafe-v2"){body.innerHTML='<p>在海边休息，和在线好友相聚。</p><button id="v2-cafe-rest">坐下休息</button><button id="v2-cafe-friends">邀请好友</button>';body.querySelector("#v2-cafe-rest").onclick=()=>{document.getElementById("meta-modal").classList.add("hidden");metaToast("☕ 正在休息");};body.querySelector("#v2-cafe-friends").onclick=()=>openMetaPanel("friends");return;}
body.innerHTML='<h4>出战坦克</h4>'+owned().map(([id,t])=>'<div class="meta-row"><span><b>'+esc(t.name)+'</b><small>生命 '+t.maxHp+' · 强化 '+(islandData.tankUpgrades?.[id]||0)+'/5</small></span><button data-equip="'+id+'">装备</button><button data-upgrade="'+id+'">强化</button></div>').join("")+'<button id="v2-armory">炮台商店</button><button id="v2-skins">皮肤商城</button>';body.querySelectorAll("[data-equip]").forEach(b=>b.onclick=()=>{selectPlayerTank(b.dataset.equip);metaToast("已装备");});body.querySelectorAll("[data-upgrade]").forEach(b=>b.onclick=()=>{const id=b.dataset.upgrade;islandData.tankUpgrades=islandData.tankUpgrades||{};const level=islandData.tankUpgrades[id]||0,cost=500*(level+1);if(level>=5)return metaToast("已满级");if(islandData.coins<cost)return metaToast("金币不足："+cost);if(!confirm("花费 "+cost+" 金币强化？"))return;islandData.coins-=cost;islandData.tankUpgrades[id]=level+1;saveIslandData();openMetaPanel("garage-v2");});body.querySelector("#v2-armory").onclick=()=>openMetaPanel("arsenal");body.querySelector("#v2-skins").onclick=()=>openMetaPanel("skinshop");};
const oldUpdate=updateIslandWorld;updateIslandWorld=function(){if(islandWorldActive&&globalThis.islandWheelRideUntil>performance.now())return;return oldUpdate();};
const oldInteract=handleIslandWorldInteraction;
handleIslandWorldInteraction=function(){const s=islandWorldState,b=s?.nearBuilding;if(!islandWorldActive||!b)return oldInteract();const hint=document.getElementById("island-world-hint");const say=t=>{if(hint)hint.textContent=t;metaToast(t);};
 if(b.id==="wheel"){if(globalThis.islandWheelRideUntil>performance.now()){globalThis.islandWheelRideUntil=0;say("已下摩天轮");return;}globalThis.islandWheelRideUntil=performance.now()+25000;say("🎡 乘坐摩天轮，25秒后返回；再次互动可下车");return;}
 if(b.id==="grandplaza"||b.id==="park"){globalThis.islandFountainUntil=performance.now()+8000;say("⛲ 喷泉喷水！");return;}
 if(b.id==="garage")return openMetaPanel("garage-v2");
 if(b.id==="museum")return openMetaPanel("profile");
 if(b.id==="cafe")return openMetaPanel("cafe-v2");
 if(b.id==="socialpark")return openMetaPanel("friends");
 if(b.id==="carousel"||b.id==="slidepark"){const m=s.mounted?s.player:s.human;if(m){const r=typeof AMUSEMENT_ZONE!=="undefined"&&AMUSEMENT_ZONE.rides.find(r=>r.id===(b.id==="carousel"?"spinner":"slide"));if(r){m.x=r.x;m.y=r.y;}}say("已前往游乐设施，靠近按E互动");return;}
 return oldInteract();
};
window.addEventListener("keydown",e=>{if(islandWorldActive&&e.code==="Escape")globalThis.islandWheelRideUntil=0;});
})();
