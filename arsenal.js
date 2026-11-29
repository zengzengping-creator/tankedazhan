// Persistent local arsenal and growth, shared across lobby and arena.
(function(){
const catalog={ap:{name:"穿甲炮",price:0,speed:8,damage:2,delay:14},laser:{name:"激光炮",price:1800,speed:13,damage:2,delay:10},triangle:{name:"三角炮",price:2200,speed:7,damage:2,delay:24},smoke:{name:"烟炮",price:1600,speed:5,damage:1,delay:25},missile:{name:"导弹",price:2800,speed:5,damage:4,delay:32},flame:{name:"火焰炮",price:2000,speed:4,damage:1,delay:5}};
globalThis.ARSENAL_WEAPONS=catalog;
const rare={phantom:{name:"绝版·幽影坦克",color:"#7165ac",mark:"影",speed:3.1,maxHp:12,damage:4,shotCooldown:16,bulletSpeed:8,skillName:"幽影护盾",skillDesc:"短时护盾与强化",cooldown:900,price:100000},titan:{name:"绝版·泰坦坦克",color:"#c59a46",mark:"泰",speed:1.9,maxHp:22,damage:6,shotCooldown:25,bulletSpeed:7,skillName:"泰坦防御",skillDesc:"短时护盾与强化",cooldown:900,price:250000}};
Object.assign(PLAYER_TANK_CLASSES,rare);
islandData.arsenalWeapons={ap:true,...islandData.arsenalWeapons};
islandData.arenaGrowth=islandData.arenaGrowth||{xp:0,clears:0};
globalThis.ownedArenaWeapons=()=>Object.keys(catalog).filter(id=>islandData.arsenalWeapons[id]);
globalThis.arenaGrowthLevel=()=>1+Math.floor((Number(islandData.arenaGrowth.xp)||0)/100);
globalThis.awardArenaGrowth=(xp)=>{islandData.arenaGrowth.xp+=Math.max(0,Math.floor(xp));islandData.arenaGrowth.clears++;saveIslandData();};
const base=openMetaPanel;
globalThis.openMetaPanel=openMetaPanel=function(type){
 if(type!=="arsenal")return base(type);
 const modal=document.getElementById("meta-modal"),title=document.getElementById("meta-modal-title"),body=document.getElementById("meta-modal-body");if(!modal||!body)return;modal.classList.remove("hidden");title.textContent="主炮台商店";
 const tanks=Object.entries(PLAYER_TANK_CLASSES).filter(([id])=>!isTankUnlocked(id));
 body.innerHTML='<div class="meta-recharge-rate"><b>炮台商店 · 坦克币 '+(islandData.tankCoins||0)+'</b><small>金币与坦克币不可兑换 · 武器用于新战场</small></div><h4>主炮武器</h4><div class="meta-list">'+Object.entries(catalog).map(([id,w])=>'<div class="meta-row"><span><b>'+w.name+'</b><small>伤害 '+w.damage+' · 射击间隔 '+w.delay+'</small></span><button data-buy-weapon="'+id+'" '+(islandData.arsenalWeapons[id]?'disabled':'')+'>'+(islandData.arsenalWeapons[id]?'已拥有':w.price+' 坦克币')+'</button></div>').join("")+'</div><h4>未拥有坦克 · 高价购买</h4><div class="meta-list">'+tanks.map(([id,c])=>'<div class="meta-row"><span><b>'+c.name+'</b><small>生命 '+c.maxHp+' · 伤害 '+c.damage+'</small></span><button data-buy-tank="'+id+'">'+price(id)+' 坦克币</button></div>').join("")+'</div>';
 function price(id){return rare[id]?.price||Math.max(5000,(getTankShopPriceInfo(id)?.amount||1000)*5);}
 function buy(cost,apply){if((islandData.tankCoins||0)<cost){metaToast("坦克币不足");return;}if(!confirm("确认花费 "+cost+" 坦克币购买？"))return;islandData.tankCoins-=cost;apply();saveIslandData();refreshTankLockUI();refreshMetaHud();openMetaPanel("arsenal");}
 body.querySelectorAll("[data-buy-weapon]").forEach(b=>b.onclick=()=>{const id=b.dataset.buyWeapon;if(!islandData.arsenalWeapons[id])buy(catalog[id].price,()=>islandData.arsenalWeapons[id]=true);});
 body.querySelectorAll("[data-buy-tank]").forEach(b=>b.onclick=()=>{const id=b.dataset.buyTank;if(!isTankUnlocked(id))buy(price(id),()=>{islandData.unlocked[id]=true;addRareChoice(id);});});
};
function addRareChoice(id){if(!rare[id]||!isTankUnlocked(id)||document.querySelector('[data-player-tank="'+id+'"]'))return;const c=rare[id],b=document.createElement("button");b.type="button";b.className="tank-choice";b.dataset.playerTank=id;b.textContent=c.name+" · "+c.maxHp+"血 · "+c.damage+"伤害";b.onclick=()=>selectPlayerTank(id);document.getElementById("tank-select")?.appendChild(b);tankChoiceButtons.push(b);}
for(const id of Object.keys(rare))addRareChoice(id);
saveIslandData();
})();
