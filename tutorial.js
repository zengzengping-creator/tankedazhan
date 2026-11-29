// Optional first-run training; skipped training forfeits the starter reward.
(function(){
  const key="tankPartyTutorial_v1";
  const profile=getCommunityPlayer();
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(key)||"{}")||{};}catch(_){}
  const rewardFlag="tutorialStarterReward_v1";
  const guestKey="tankPartyGuest_v1";
  let guestId="";try{guestId=localStorage.getItem(guestKey)||"";}catch(_){}
  const guest=guestId===profile.id;
  function grantTutorialReward(){
    if(islandData[rewardFlag])return false;
    const next={...islandData,[rewardFlag]:true,
      tankCoins:(Number(islandData.tankCoins)||0)+20,
      coins:(Number(islandData.coins)||0)+120,
      highTankCoins:(Number(islandData.highTankCoins)||0)+2,
      midTankCoins:(Number(islandData.midTankCoins)||0)+5};
    localStorage.setItem(TANK_ISLAND_STORAGE_KEY,JSON.stringify(next));
    Object.assign(islandData,next);
    if(typeof refreshTankLockUI==="function")refreshTankLockUI();
    if(typeof metaToast==="function")metaToast("新手奖励：20坦克币、120金币、2高级坦克币、5中级坦克币");
    return true;
  }
  if(saved[profile.id]==="skipped"&&(profile.nameRegistered===true||guest))return;
  if(saved[profile.id]===true&&(profile.nameRegistered===true||guest)){
    try{grantTutorialReward();}catch(err){console.warn("Tutorial reward pending",err);}
    return;
  }
  const root=document.createElement("div");
  root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");
  root.style.cssText="position:fixed;inset:0;z-index:2147483647;background:#101b25;color:#eef6fa;display:grid;place-items:center;padding:12px;overflow:auto;box-sizing:border-box;font:16px system-ui";
  root.innerHTML='<section style="width:min(100%,460px);text-align:center"><h2>新手训练营</h2><p id="training-instruction" aria-live="polite"></p><canvas width="320" height="180" style="width:100%;max-width:320px;background:#233b40;border:1px solid #789;border-radius:8px"></canvas><div id="training-controls" style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:12px 0"></div><button type="button" id="training-skip" style="margin:8px;padding:10px">跳过教程（不获得奖励）</button><form hidden><label>选择你的车长名字 <input required maxlength="18" placeholder="1–18个字符" style="width:90%;padding:10px;margin:8px 0;color:#111;background:white"></label><button type="submit">注册名字并进入游戏</button><button type="button" id="training-guest" style="margin:8px;padding:10px">不取名，游客进入（不可组队）</button><p id="training-error" role="alert"></p></form></section>';
  const gameRoot=document.getElementById("game-container");
  if(gameRoot)gameRoot.inert=true;
  document.body.appendChild(root);
  const canvas=root.querySelector("canvas"),ctx=canvas.getContext("2d"),hint=root.querySelector("#training-instruction"),controls=root.querySelector("#training-controls"),form=root.querySelector("form");
  let skipped=saved[profile.id]==="skipped";
  const skipButton=root.querySelector("#training-skip");
  let step=(saved[profile.id]===true||skipped)?2:0,x=50,y=90,dir=[1,0],shots=[],target=true,shield=0,frame=0,seen=new Set();
  const directions={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
  const labels={ArrowUp:"↑",ArrowDown:"↓",ArrowLeft:"←",ArrowRight:"→",Space:"开火",KeyQ:"护盾"};
  function prompt(){if(step===3&&skipped){hint.textContent="已跳过新手教程，不发放新手奖励。可以取名或以游客身份进入。";return;}hint.textContent=["1/3 移动训练：向四个方向各移动一次。","2/3 射击训练：对准右边的靶子并开火。","3/3 技能训练：按 Q 或护盾按钮。","训练完成！获得20坦克币、120金币、2高级坦克币、5中级坦克币。可取名或以游客身份进入。"][step];}
  function advance(){step++;if(step===1){x=50;y=90;dir=[1,0];}if(step===3){skipButton.hidden=true;controls.hidden=true;controls.style.display="none";form.hidden=false;canvas.hidden=true;form.querySelector("input").focus();}prompt();}
  skipButton.addEventListener("click",()=>{if(step>=3)return;if(!confirm("跳过新手教程将永久放弃本次新手奖励，确定跳过？"))return;skipped=true;try{saved[profile.id]="skipped";localStorage.setItem(key,JSON.stringify(saved));}catch(err){skipped=false;root.querySelector("#training-error").textContent="无法保存，请开启本地存储后重试。";alert("无法保存跳过记录，请重试。");return;}step=2;advance();});
  function action(code){
    if(step>=3)return;
    if(directions[code]){dir=directions[code];x=Math.max(13,Math.min(307,x+dir[0]*12));y=Math.max(13,Math.min(167,y+dir[1]*12));if(step===0){seen.add(code);if(seen.size===4)advance();}}
    else if(code==="Space"&&step===1){shots.push({x:x+dir[0]*14,y:y+dir[1]*14,dx:dir[0]*5,dy:dir[1]*5});}
    else if(code==="KeyQ"&&step===2){shield=45;advance();}
  }
  for(const code of Object.keys(labels)){const b=document.createElement("button");b.type="button";b.textContent=labels[code];b.style.cssText="min-width:52px;min-height:44px;padding:8px;touch-action:manipulation";b.addEventListener("click",()=>action(code));controls.appendChild(b);}
  function keydown(e){if(step>=3){e.stopImmediatePropagation();return;}e.stopImmediatePropagation();if(e.code in labels){e.preventDefault();action(e.code);}}
  function keyup(e){e.stopImmediatePropagation();}
  window.addEventListener("keydown",keydown,true);window.addEventListener("keyup",keyup,true);
  function draw(){
    ctx.clearRect(0,0,320,180);
    ctx.fillStyle="#afce64";ctx.fillRect(x-10,y-10,20,20);
    ctx.strokeStyle="#e8f1d0";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dir[0]*17,y+dir[1]*17);ctx.stroke();
    if(target&&step===1){ctx.fillStyle="#ef765e";ctx.fillRect(250,77,26,26);}
    shots=shots.filter(b=>{b.x+=b.dx;b.y+=b.dy;ctx.fillStyle="#fff";ctx.fillRect(b.x-2,b.y-2,4,4);if(target&&step===1&&b.x>=250&&b.x<=276&&b.y>=77&&b.y<=103){target=false;advance();return false;}return b.x>=0&&b.x<=320&&b.y>=0&&b.y<=180;});
    if(shield>0){shield--;ctx.strokeStyle="#72e7ff";ctx.beginPath();ctx.arc(x,y,19,0,Math.PI*2);ctx.stroke();}
    frame=requestAnimationFrame(draw);
  }
  function finishTraining(){cancelAnimationFrame(frame);window.removeEventListener("keydown",keydown,true);window.removeEventListener("keyup",keyup,true);if(gameRoot)gameRoot.inert=false;root.remove();}
  form.querySelector("#training-guest").addEventListener("click",()=>{const button=form.querySelector("button");if(step!==3||button.disabled)return;button.disabled=true;try{if(!skipped)grantTutorialReward();saved[profile.id]=skipped?"skipped":true;localStorage.setItem(key,JSON.stringify(saved));localStorage.setItem(guestKey,profile.id);finishTraining();}catch(err){root.querySelector("#training-error").textContent="无法保存，请重试。";button.disabled=false;}});
  form.addEventListener("submit",async e=>{e.preventDefault();const name=form.querySelector("input").value.trim();if(!name||name.length>18)return;const button=form.querySelector("button");if(button.disabled)return;button.disabled=true;try{await setCommunityPlayerName(name);localStorage.removeItem(guestKey);if(!skipped)grantTutorialReward();saved[profile.id]=skipped?"skipped":true;localStorage.setItem(key,JSON.stringify(saved));}catch(err){root.querySelector("#training-error").textContent=err.message||"昵称验证失败，请重试。";button.disabled=false;return;}finishTraining();});
  if(saved[profile.id]===true||skipped)advance();else prompt();draw();
})();
