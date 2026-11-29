// 坦克岛派对主城系统：模式 / 赛季 / 景点 / 排位 / 联机 / 背包
const PARTY_HUB_STORAGE_KEY = "tankBattlePartyHub_v1";

function partyHubDefault() {
  return {
    rankPoints: 0,
    rankWins: 0,
    rankedActive: false,
    lastMode: "story",
    teamSize: 1,
  };
}

function loadPartyHubData() {
  try {
    return Object.assign(partyHubDefault(), JSON.parse(localStorage.getItem(PARTY_HUB_STORAGE_KEY) || "null") || {});
  } catch (_) {
    return partyHubDefault();
  }
}

let partyHubData = loadPartyHubData();

function savePartyHubData() {
  try { localStorage.setItem(PARTY_HUB_STORAGE_KEY, JSON.stringify(partyHubData)); } catch (_) {}
}

function partyRankInfo(points = partyHubData.rankPoints) {
  if (points >= 1200) return { name:"坦克王者", icon:"👑", next:null };
  if (points >= 800) return { name:"钻石装甲", icon:"💎", next:1200 };
  if (points >= 500) return { name:"黄金炮手", icon:"🥇", next:800 };
  if (points >= 250) return { name:"白银车长", icon:"🥈", next:500 };
  if (points >= 100) return { name:"青铜先锋", icon:"🥉", next:250 };
  return { name:"新兵", icon:"🎖️", next:100 };
}

const PARTY_LOCAL_CHAT_KEY = "tankPartyLocalChat_v1";
const PARTY_CREATION_KEY = "tankPartyCreation_v1";
let partyTeamPanelContext = null;
let partyModResultCache = [];

const PARTY_MODE_INFO = {
  story:["💥","经典闯关"],
  survival:["🛡️","生存挑战"],
  bossrush:["👑","首领挑战"],
  soccer:["⚽","坦克足球"],
  range:["🎯","射击靶场"],
  race:["🏁","坦克竞速"],
  parkour:["🗼","跑酷挑战"],
  treasure:["🗺️","寻宝争夺"],
  capture:["🚩","据点抢占"],
  chaos:["⚡","技能大乱斗"],
  amusement:["🎪","游乐园巡游"],
  giantmaze:["🧩","巨型剧情迷宫"],
};

function escapePartyHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[ch]);
}

function loadPartyLocalChat() {
  try {
    const rows = JSON.parse(localStorage.getItem(PARTY_LOCAL_CHAT_KEY) || "[]");
    return Array.isArray(rows) ? rows.slice(-30) : [];
  } catch (_) { return []; }
}

function savePartyLocalChat(rows) {
  try { localStorage.setItem(PARTY_LOCAL_CHAT_KEY, JSON.stringify(rows.slice(-30))); } catch (_) {}
}

function loadPartyCreation() {
  try {
    return Object.assign({name:"我的坦克地图",theme:"欢乐岛",size:"中型"}, JSON.parse(localStorage.getItem(PARTY_CREATION_KEY) || "null") || {});
  } catch (_) {
    return {name:"我的坦克地图",theme:"欢乐岛",size:"中型"};
  }
}

function partyModeLabel(mode = partyHubData.lastMode) {
  const info = PARTY_MODE_INFO[mode] || PARTY_MODE_INFO.story;
  return `${info[0]} ${info[1]}`;
}

function ensurePartyCommandDock() {
  let dock = document.getElementById("party-command-dock");
  if (dock) return dock;
  dock = document.createElement("div");
  dock.id = "party-command-dock";
  dock.className = "party-command-dock hidden";
  dock.innerHTML = `
    <button data-party-command="arsenal">🔧<span>炮台商店</span></button>
    <button data-party-command="friends">🤝<span>好友</span></button>
    <button data-party-command="profile">👤<span>主页</span></button>
    <button data-party-command="chat">💬<span>聊天</span></button>
    <button data-party-command="team">👥<span>组队</span></button>
    <button data-party-command="modes">🎮<span>模式选择</span></button>
    <button data-party-command="start" class="party-command-start">▶<span>开始游戏</span></button>
    <button data-party-command="create">🛠<span>创作</span></button>
    <button data-party-command="mods">🧩<span>模组</span></button>
    <button data-party-command="map">🗺️<span>地图</span></button>
  `;
  document.getElementById("canvas-wrap")?.appendChild(dock);
  dock.addEventListener("click", e => {
    const btn = e.target.closest("[data-party-command]");
    if (!btn) return;
    const cmd = btn.dataset.partyCommand;
    if (cmd === "start") startSelectedPartyMode();
    else openMetaPanel(cmd);
  });
  return dock;
}

function setPartyDockVisible(visible) {
  const dock = ensurePartyCommandDock();
  dock?.classList.toggle("hidden", !visible);
  const start = dock?.querySelector(".party-command-start span");
  if (start) start.textContent = `开始 · ${partyModeLabel().replace(/^..\s?/u,"")}`;
}

function teleportPartyMap(x, y, label) {
  if (!islandWorldState) return;
  const mover = islandWorldState.mounted ? islandWorldState.player : islandWorldState.human;
  if (!mover) return;
  mover.x = x; mover.y = y; mover.z = 0; mover.vz = 0;
  if (typeof clampPlayerToIsland === "function") clampPlayerToIsland(mover);
  document.getElementById("meta-modal")?.classList.add("hidden");
  metaToast(`🗺️ 已定位：${label}`);
}

function startSelectedPartyMode() {
  const mode = partyHubData.lastMode || "story";
  document.getElementById("meta-modal")?.classList.add("hidden");
  if (mode === "story") return globalThis.startSoloArena?.(mode,partyHubData.selectedMap||0);
  if (["survival","bossrush"].includes(mode))return globalThis.startSoloArena?.(mode,partyHubData.selectedMap||0);
  if (mode === "amusement") {
    if (islandWorldState) {
      const mover = islandWorldState.mounted ? islandWorldState.player : islandWorldState.human;
      if (mover) { mover.x=450; mover.y=535; mover.z=0; mover.vz=0; }
    }
    metaToast("🎪 已进入游乐园巡游区");
    return;
  }
  if (mode === "giantmaze") {
    if (islandWorldState) {
      const mover = islandWorldState.mounted ? islandWorldState.player : islandWorldState.human;
      if (mover) { mover.x=485; mover.y=245; mover.z=0; mover.vz=0; }
    }
    metaToast("🧩 已来到巨型剧情迷宫入口");
    return;
  }
  if (mode === "parkour") {
    if (islandWorldState) {
      const mover = islandWorldState.mounted ? islandWorldState.player : islandWorldState.human;
      const target = ISLAND_WORLD_BUILDINGS.find(b => b.id === "parkour");
      if (mover && target) {
        mover.x = target.x - 70; mover.y = target.y + 20;
        clampPlayerToIsland(mover);
      }
    }
    metaToast("🗼 已来到跑酷塔附近");
    return;
  }
  if (["treasure","capture","chaos"].includes(mode)) {
    if (typeof closeIslandWorld === "function") closeIslandWorld();
    if (typeof openPartySpecialMode === "function") openPartySpecialMode(mode);
    return;
  }
  startPartyMiniMode(mode, false);
}

function renderPartyChat(title, body) {
  title.textContent = "💬 坦克岛聊天";
  const rows = loadPartyLocalChat();
  body.innerHTML = `
    <div class="party-chat-note">当前是本机大厅聊天记录；接入多人服务器后可升级为真实世界/队伍频道。</div>
    <div id="party-chat-log" class="party-chat-log">
      ${rows.length ? rows.map(row => `<div><b>${escapePartyHtml(row.name || "我")}</b><span>${escapePartyHtml(row.text)}</span><small>${escapePartyHtml(row.time || "")}</small></div>`).join("") : '<p>还没有消息，先说句话吧。</p>'}
    </div>
    <div class="party-chat-compose">
      <input id="party-chat-input" maxlength="80" placeholder="输入消息…">
      <button id="party-chat-send">发送</button>
    </div>`;
  const input = body.querySelector("#party-chat-input");
  const send = () => {
    const text = input?.value.trim();
    if (!text) return;
    const next = loadPartyLocalChat();
    next.push({name:"我",text,time:new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})});
    savePartyLocalChat(next);
    renderPartyChat(title, body);
  };
  body.querySelector("#party-chat-send")?.addEventListener("click", send);
  input?.addEventListener("keydown", e => { if (e.key === "Enter") send(); });
}

function renderPartyTeam(title, body) {
  title.textContent = "👥 在线组队";
  partyTeamPanelContext = {title,body};

  const player = typeof getCommunityPlayer==="function" ? getCommunityPlayer() : {id:"",name:"车长"};
  const serverUrl = typeof getCommunityServerUrl==="function" ? getCommunityServerUrl() : "";
  const connected = typeof isTeamServerConnected==="function" && isTeamServerConnected();
  const team = typeof getOnlineTeamState==="function" ? getOnlineTeamState() : null;
  const me = team?.members?.find(m=>m.id===player.id);

  const slots = team
    ? Array.from({length:8},(_,i)=>team.members[i]||null)
    : Array.from({length:8},()=>null);

  body.innerHTML = `
    <div class="party-server-card">
      <div><b>统一服务器</b><span class="${connected?"online":"offline"}">${connected?"● 组队已连接":"● 未连接"}</span></div>
      <small class="party-server-scope">一个地址同时用于：👥组队 · 🧩模组 · 💎充值 · 👑VIP</small>
      <label>服务器地址<input id="party-server-url" placeholder="https://你的服务器地址" value="${escapePartyHtml(serverUrl)}"></label>
      <label>玩家名字<input id="party-player-name" maxlength="18" ${player.nameRegistered===true?"readonly":""} placeholder="请在个人主页注册唯一昵称" value="${escapePartyHtml(player.nameRegistered===true?player.name:"")}"></label>
      <div class="party-server-actions"><button id="party-server-save">保存并连接</button><button id="party-server-check">检查全部服务</button></div>
      <div id="party-server-health" class="party-server-health"></div>
    </div>

    ${team ? `
      <div class="party-team-summary">
        <b>队伍码：<strong>${escapePartyHtml(team.code)}</strong></b>
        <small>${team.hostId===player.id?"你是房主":"等待房主开始"} · 当前模式：${escapePartyHtml(partyModeLabel(team.mode))} · ${["城市","沙漠","雪地","军事基地"][team.map||0]}</small>
        <button id="party-copy-team">复制队伍码</button>
      </div>
      <div class="party-team-slots">
        ${slots.map(member=>member
          ? `<div class="filled"><strong>${member.host?"👑":"🪖"}</strong><b>${escapePartyHtml(member.name)}</b><small>${(member.host?"房主 · ":"")+(member.ready?"✅ 同意":"⏳ 未同意")}</small></div>`
          : `<div><strong>＋</strong><b>空位</b><small>等待玩家加入</small></div>`
        ).join("")}
      </div>
      <div class="party-team-actions">
        ${team.hostId===player.id
          ? `<label>合作模式<select id="coop-mode-select"><option value="story" ${team.mode==="story"?"selected":""}>主线合作（最多4人）</option><option value="survival" ${team.mode==="survival"?"selected":""}>生存挑战（最多8人）</option><option value="bossrush" ${team.mode==="bossrush"?"selected":""}>首领挑战（最多8人）</option></select></label><label>地图<select id="coop-map-select">${["城市","沙漠","雪地","军事基地"].map((n,i)=>`<option value="${i}" ${i===(team.map||0)?"selected":""}>${n}</option>`).join("")}</select></label><button id="party-team-start" ${team.members.every(m=>m.ready)?"":"disabled"}>▶ 全员同意后开始</button>` : ""}
        <label>出战坦克<select id="team-tank">${Object.entries(PLAYER_TANK_CLASSES).filter(([id])=>isTankUnlocked(id)).map(([id,t])=>`<option value="${escapePartyHtml(id)}" ${id===(me?.tank||arenaLoadout().tank)?"selected":""}>${escapePartyHtml(t.name)}</option>`).join("")}</select></label><label>秘密武器<select id="team-weapon">${ownedArenaWeapons().map(id=>`<option value="${id}" ${id===(me?.weapon||arenaLoadout().weapon)?"selected":""}>${escapePartyHtml(ARSENAL_WEAPONS[id].name)}</option>`).join("")}</select></label><button id="party-team-ready">${me?.ready?"撤回同意":"同意开局"}</button>
        <button data-meta-panel="friends">邀请好友</button><button id="party-team-leave">离开队伍</button>
      </div>
    ` : `
      <div class="party-team-summary">
        <b>最多8人在线组队</b>
        <small>创建后会得到6位队伍码，其他玩家输入队伍码即可加入。</small>
      </div>
      <div class="party-team-join">
        <button data-meta-panel="friends">🤝 搜索好友并邀请</button>
        <button id="party-team-create">＋ 创建队伍</button>
        <input id="party-team-code" maxlength="6" placeholder="输入6位队伍码">
        <button id="party-team-join-btn">加入队伍</button>
      </div>
    `}
  `;

  const saveSettings = async () => {
    const url=body.querySelector("#party-server-url")?.value.trim()||"";
    const name=body.querySelector("#party-player-name")?.value.trim()|| (player.nameRegistered===true?player.name:"");
    if(player.nameRegistered!==true){metaToast("游客不可组队，请先在个人主页注册名字");openMetaPanel("profile");return false;}
    if(typeof setCommunityServerUrl==="function")setCommunityServerUrl(url);
    try{
      if(typeof setCommunityPlayerName==="function"&&(player.nameRegistered!==true||name!==player.name||url!==serverUrl))await setCommunityPlayerName(name);
      if(typeof ensureTeamConnection==="function")await ensureTeamConnection();
      metaToast("🌐 组队服务器已连接");
      renderPartyTeam(title,body);
      return true;
    }catch(err){
      metaToast("服务器连接失败：" + (err?.message||"未知错误"));
      return false;
    }
  };

  body.querySelector("#party-server-save")?.addEventListener("click",saveSettings);
  body.querySelector("#party-server-check")?.addEventListener("click",async()=>{
    const el=body.querySelector("#party-server-health");
    const url=body.querySelector("#party-server-url")?.value.trim()||"";
    if(typeof setCommunityServerUrl==="function")setCommunityServerUrl(url);
    if(!url){if(el)el.textContent="请先填写服务器地址";return;}
    if(el)el.textContent="正在检查组队 / 模组 / 充值 / VIP…";
    const result=typeof checkCommunityServer==="function"?await checkCommunityServer():{ok:false,error:"检查接口未加载"};
    if(result.ok){
      const features=result.data?.features||{};
      if(el)el.textContent="✅ 服务器在线 · 👥"+(features.teams?"正常":"异常")+" · 🧩"+(features.maps?"正常":"异常")+" · 💎"+(features.recharge?"正常":"异常")+" · 👑"+(features.vip?"正常":"异常")+" · 支付"+(features.paymentConfigured?"已配置":"未配置");
    }else if(el)el.textContent="❌ "+(result.error||"服务器不可用");
  });

  body.querySelector("#party-team-create")?.addEventListener("click",async()=>{
    const ok=connected || await saveSettings();
    if(!ok)return;
    try{await createOnlineTeam();}catch(err){metaToast(err.message);}
  });

  body.querySelector("#party-team-join-btn")?.addEventListener("click",async()=>{
    const code=body.querySelector("#party-team-code")?.value.trim().toUpperCase();
    if(!code){metaToast("请输入队伍码");return;}
    const ok=connected || await saveSettings();
    if(!ok)return;
    try{await joinOnlineTeam(code);}catch(err){metaToast(err.message);}
  });

  const settingsChange=()=>{try{setOnlineTeamSettings(body.querySelector("#coop-mode-select").value,Number(body.querySelector("#coop-map-select").value));}catch(err){metaToast(err.message);}};
  body.querySelector("#coop-mode-select")?.addEventListener("change",settingsChange);
  body.querySelector("#coop-map-select")?.addEventListener("change",settingsChange);
  for(const id of ["#team-tank","#team-weapon"])body.querySelector(id)?.addEventListener("change",()=>{if(me?.ready)setOnlineTeamReady(false,{tank:body.querySelector("#team-tank").value,weapon:body.querySelector("#team-weapon").value,upgrade:0});});
  body.querySelector("#party-team-ready")?.addEventListener("click",()=>{
    try{const tank=body.querySelector("#team-tank").value,weapon=body.querySelector("#team-weapon").value;selectPlayerTank(tank);islandData.secretWeapon=weapon;saveIslandData();setOnlineTeamReady(!me?.ready,{tank,weapon,upgrade:islandData.tankUpgrades?.[tank]||0});}catch(err){metaToast(err.message);}
  });

  body.querySelector("#party-team-leave")?.addEventListener("click",()=>{
    try{leaveOnlineTeam();}catch(err){metaToast(err.message);}
  });

  body.querySelector("#party-team-start")?.addEventListener("click",()=>{
    try{startOnlineTeamGame(body.querySelector("#coop-mode-select")?.value||"story");}catch(err){metaToast(err.message);}
  });

  body.querySelector("#party-copy-team")?.addEventListener("click",async()=>{
    try{await navigator.clipboard?.writeText(team.code);metaToast("📋 队伍码已复制");}
    catch(_){metaToast("队伍码："+team.code);}
  });
}
function renderPartyCreate(title, body) {
  title.textContent = "🛠 创作";
  const draft = loadPartyCreation();
  body.innerHTML = `
    <div class="party-create-card">
      <b>地图创作</b>
      <label>地图名称<input id="party-create-name" maxlength="24" value="${escapePartyHtml(draft.name)}"></label>
      <label>主题<select id="party-create-theme">
        ${["欢乐岛","钢铁基地","海上迷宫","霓虹城市"].map(v=>`<option ${v===draft.theme?"selected":""}>${v}</option>`).join("")}
      </select></label>
      <label>地图大小<select id="party-create-size">
        ${["小型","中型","大型","超大型"].map(v=>`<option ${v===draft.size?"selected":""}>${v}</option>`).join("")}
      </select></label>
      <div class="party-create-actions">
        <button id="party-create-save">保存草稿</button>
        <button id="party-create-publish">🌐 发布到社区</button>
      </div>
      <small>发布后，其他玩家直接搜索地图名字就能找到并游玩，不再需要地图码。</small>
    </div>`;

  const readDraft=()=>({
    name:body.querySelector("#party-create-name")?.value.trim()||"我的坦克地图",
    theme:body.querySelector("#party-create-theme")?.value||"欢乐岛",
    size:body.querySelector("#party-create-size")?.value||"中型",
  });

  body.querySelector("#party-create-save")?.addEventListener("click",()=>{
    const next=readDraft();
    localStorage.setItem(PARTY_CREATION_KEY,JSON.stringify(next));
    metaToast("🛠 创作草稿已保存");
  });

  body.querySelector("#party-create-publish")?.addEventListener("click",async()=>{
    if(typeof createMapFromDraft!=="function"||typeof publishCommunityMapOnline!=="function"){
      metaToast("社区模组系统未加载");
      return;
    }
    if(!(typeof getCommunityServerUrl==="function"&&getCommunityServerUrl())){
      metaToast("请先在“模组”或“组队”里配置服务器地址");
      return;
    }
    const next=readDraft();
    localStorage.setItem(PARTY_CREATION_KEY,JSON.stringify(next));
    const map=createMapFromDraft(next);
    try{
      const published=await publishCommunityMapOnline(map,getCommunityPlayer?.().name||"玩家");
      metaToast("🌐 已发布："+(published?.name||next.name));
    }catch(err){
      metaToast("发布失败："+(err?.message||"服务器错误"));
    }
  });
}
function renderPartyMods(title, body) {
  title.textContent = "🧩 模组 · 搜索社区地图";
  const serverUrl=typeof getCommunityServerUrl==="function"?getCommunityServerUrl():"";
  body.innerHTML = `
    <div class="party-mod-intro">
      <b>直接搜索别人做的地图</b>
      <small>输入地图名字，搜到后直接点“游玩”。不需要地图码。</small>
    </div>
    <div class="party-server-card compact">
      <label>社区服务器<input id="party-mod-server-url" placeholder="https://你的服务器地址" value="${escapePartyHtml(serverUrl)}"></label>
      <button id="party-mod-server-save">保存服务器</button>
    </div>
    <div class="party-mod-search">
      <input id="party-mod-search-input" maxlength="40" placeholder="搜索地图名字，例如：霓虹迷城">
      <button id="party-mod-search-btn">🔎 搜索</button>
    </div>
    <div id="party-mod-status" class="party-mod-status"></div>
    <div id="party-mod-results" class="party-mod-grid"></div>
  `;

  const resultsEl=body.querySelector("#party-mod-results");
  const statusEl=body.querySelector("#party-mod-status");

  const drawResults=(maps)=>{
    partyModResultCache=maps;
    if(!maps.length){
      resultsEl.innerHTML='<div class="party-mod-empty">没有找到这个名字的地图</div>';
      return;
    }
    resultsEl.innerHTML=maps.map((m,i)=>`
      <button data-mod-index="${i}">
        <strong>${escapePartyHtml(m.icon||"🧩")}</strong>
        <b>${escapePartyHtml(m.name)}</b>
        <small>作者：${escapePartyHtml(m.author||"匿名")} · ${escapePartyHtml(m.difficulty||"自定义")}</small>
        <span>${escapePartyHtml(m.desc||"玩家创作地图")}</span>
        <em>▶ 直接游玩</em>
      </button>`).join("");
  };

  const search=async()=>{
    const q=body.querySelector("#party-mod-search-input")?.value.trim()||"";
    const local=(typeof getCommunityModMaps==="function"?getCommunityModMaps():[])
      .filter(m=>!q||m.name.toLowerCase().includes(q.toLowerCase())||String(m.author||"").toLowerCase().includes(q.toLowerCase()));
    let remote=[];
    if(typeof getCommunityServerUrl==="function"&&getCommunityServerUrl()){
      statusEl.textContent="正在搜索社区服务器…";
      try{
        remote=await searchCommunityMapsOnline(q);
        statusEl.textContent=`找到 ${remote.length} 张在线地图`;
      }catch(err){
        statusEl.textContent="在线搜索失败："+(err?.message||"服务器不可用")+"；已显示本地社区地图。";
      }
    }else{
      statusEl.textContent="尚未配置社区服务器；当前显示内置地图。配置后即可搜索所有玩家发布的地图。";
    }
    const merged=[];
    const seen=new Set();
    for(const m of [...remote,...local]){
      const key=(m.id||m.name+"|"+m.author);
      if(seen.has(key))continue;
      seen.add(key);merged.push(m);
    }
    drawResults(merged);
  };

  resultsEl.addEventListener("click",e=>{
    const btn=e.target.closest("[data-mod-index]");
    if(!btn)return;
    const map=partyModResultCache[Number(btn.dataset.modIndex)];
    if(map&&typeof openCommunityModMap==="function")openCommunityModMap(map);
  });

  body.querySelector("#party-mod-search-btn")?.addEventListener("click",search);
  body.querySelector("#party-mod-search-input")?.addEventListener("keydown",e=>{if(e.key==="Enter")search();});
  body.querySelector("#party-mod-server-save")?.addEventListener("click",()=>{
    const url=body.querySelector("#party-mod-server-url")?.value.trim()||"";
    if(typeof setCommunityServerUrl==="function")setCommunityServerUrl(url);
    metaToast(url?"🌐 社区服务器已保存":"已清除服务器地址");
    search();
  });

  search();
}
function renderPartyMap(title, body) {
  title.textContent = "🗺️ 坦克岛地图";
  const places = [
    ["🌳","原始坦克岛中心",250,300],
    ["🏢","坦克大楼",250,190],
    ["🛍️","原始岛商城",120,170],
    ["🎪","游乐园游乐区",450,535],
    ["🧩","巨型剧情迷宫起跳台",485,245],
    ["🗼","跑酷塔",390,285],
    ["🎯","射击靶场",350,350],
  ];
  body.innerHTML = `
    <div class="party-map-board">
      <div class="party-map-mini"><span>原始岛</span><i>游乐园</i><em>巨型迷宫</em></div>
      <small>选择地点可快速定位；巨型迷宫会把你送到入口跳台前，不会直接跳过挑战。</small>
    </div>
    <div class="party-map-grid">
      ${places.map(([icon,name,x,y])=>`<button data-map-x="${x}" data-map-y="${y}" data-map-name="${name}"><strong>${icon}</strong><b>${name}</b></button>`).join("")}
    </div>`;
  body.querySelectorAll("[data-map-x]").forEach(btn => btn.onclick = () =>
    teleportPartyMap(Number(btn.dataset.mapX), Number(btn.dataset.mapY), btn.dataset.mapName)
  );
}

function addPartyHubButtons() {
  // 主功能已经统一放到底部快捷栏；顶部只保留宠物/皮肤商城，右侧只保留表情动作。
  ensurePartyCommandDock();
}

function startStoryMode() {
  if (typeof closeIslandWorld === "function") closeIslandWorld();
  level = 1;
  lives = 3;
  score = 0;
  startLevel(level);
  state = "playing";
  overlay.classList.add("hidden");
  partyHubData.lastMode = "story";
  savePartyHubData();
}

function startPartyMiniMode(mode, ranked = false) {
  partyHubData.rankedActive = ranked;
  partyHubData.lastMode = ranked ? `ranked-${mode}` : mode;
  savePartyHubData();
  if (typeof closeIslandWorld === "function") closeIslandWorld();
  if (typeof openIslandGame === "function") openIslandGame(mode);
}

function renderPartyModes(title, body) {
  title.textContent = "🎮 坦克岛模式大厅";
  body.innerHTML = `
    <div class="party-mode-hero">
      <b>选择玩法</b>
      <small>从坦克岛直接进入各种模式 · 每个任务首通150金币，重复通关50金币。</small>
    </div>
    <div class="party-mode-grid">
      <button data-party-mode="story"><strong>💥</strong><b>经典闯关</b><small>主线坦克战斗</small></button>
      <button data-party-mode="survival"><strong>🛡️</strong><b>生存挑战</b><small>持续波次与战斗成长</small></button>
      <button data-party-mode="bossrush"><strong>👑</strong><b>首领挑战</b><small>连续首领战</small></button>
      <button data-party-mode="soccer"><strong>⚽</strong><b>坦克足球</b><small>推球进门</small></button>
      <button data-party-mode="range"><strong>🎯</strong><b>射击靶场</b><small>命中10个靶</small></button>
      <button data-party-mode="race"><strong>🏁</strong><b>坦克竞速</b><small>检查点竞速</small></button>
      <button data-party-mode="parkour"><strong>🗼</strong><b>跑酷挑战</b><small>前往跑酷塔</small></button>
      <button data-party-mode="treasure"><strong>🗺️</strong><b>寻宝争夺</b><small>抢夺地图宝箱</small></button>
      <button data-party-mode="capture"><strong>🚩</strong><b>据点抢占</b><small>占领中央据点</small></button>
      <button data-party-mode="chaos"><strong>⚡</strong><b>技能大乱斗</b><small>随机技能混战</small></button>
      <button data-party-mode="amusement"><strong>🎪</strong><b>游乐园巡游</b><small>7项坦克游乐设施</small></button>
      <button data-party-mode="giantmaze"><strong>🧩</strong><b>巨型剧情迷宫</b><small>跳跃、剧情节点、找出口</small></button>
      <button data-meta-panel="rank"><strong>🏅</strong><b>排位模式</b><small>排位足球 / 靶场 / 竞速</small></button>
    </div>`;

  body.querySelectorAll("[data-party-mode]").forEach(btn => {
    const mode = btn.dataset.partyMode;
    btn.classList.toggle("selected", mode === partyHubData.lastMode);
    btn.onclick = () => {
      partyHubData.lastMode = mode;
      savePartyHubData();
      renderPartyModes(title, body);
      setPartyDockVisible(!!islandWorldActive);
      metaToast(`🎮 已选择：${partyModeLabel(mode)}`);
    };
  });
  const mapPicker=document.createElement("label");mapPicker.textContent="战场地图：";const mapSelect=document.createElement("select");["城市","沙漠","雪地","军事基地"].forEach((n,i)=>{const o=document.createElement("option");o.value=i;o.textContent=n;mapSelect.appendChild(o);});mapSelect.value=partyHubData.selectedMap||0;mapSelect.onchange=()=>{partyHubData.selectedMap=Number(mapSelect.value);savePartyHubData();};mapPicker.appendChild(mapSelect);body.appendChild(mapPicker);
  const start = document.createElement("button");
  start.className = "party-mode-start";
  start.textContent = `▶ 开始游戏 · ${partyModeLabel()}`;
  start.onclick = startSelectedPartyMode;
  body.appendChild(start);
}

function renderPartyRank(title, body) {
  title.textContent = "🏅 坦克排位";
  const rank = partyRankInfo();
  const prevFloor = partyHubData.rankPoints >= 800 ? 800 :
    partyHubData.rankPoints >= 500 ? 500 :
    partyHubData.rankPoints >= 250 ? 250 :
    partyHubData.rankPoints >= 100 ? 100 : 0;
  const span = rank.next ? rank.next - prevFloor : 1;
  const pct = rank.next ? Math.min(100, ((partyHubData.rankPoints - prevFloor) / span) * 100) : 100;

  body.innerHTML = `
    <div class="party-rank-card">
      <div class="party-rank-icon">${rank.icon}</div>
      <b>${rank.name}</b>
      <strong>${partyHubData.rankPoints} 排位分</strong>
      <small>排位胜场：${partyHubData.rankWins}</small>
      <div class="meta-progress"><i style="width:${pct}%"></i></div>
      <small>${rank.next ? "距离下一段位还差 " + Math.max(0, rank.next-partyHubData.rankPoints) + " 分" : "已达到当前最高段位"}</small>
    </div>
    <div class="party-ranked-grid">
      <button data-ranked-mode="soccer">⚽ 排位足球<small>胜利 +25分</small></button>
      <button data-ranked-mode="range">🎯 排位靶场<small>完成 +25分</small></button>
      <button data-ranked-mode="race">🏁 排位竞速<small>完成 +25分</small></button>
    </div>
    <div class="party-info-note">当前排位为单人积分制。以后接入多人服务器后，可以升级成实时PVP匹配。</div>`;

  body.querySelectorAll("[data-ranked-mode]").forEach(btn => {
    btn.onclick = () => startPartyMiniMode(btn.dataset.rankedMode, true);
  });
}

function renderPartyScenic(title, body) {
  title.textContent = "📍 坦克岛景点";
  const scenic = [
    ["🎡","摩天轮","原始坦克岛全景地标"],
    ["🏛️","坦克博物馆","收藏与历史展示"],
    ["☕","海景咖啡馆","休闲区域"],
    ["🌳","中央草坪","下车散步与动作"],
    ["🗼","跑酷塔","跑酷挑战"],
    ["⚽","足球场","坦克足球"],
    ["🎯","射击靶场","射击挑战"],
    ["🎪","游乐园游乐区","独立玩法区，从模式选择进入"],
    ["🧩","巨型剧情迷宫","独立剧情迷宫，从模式选择进入"],
  ];
  body.innerHTML = `
    <div class="party-scenic-grid">
      ${scenic.map(([icon,name,desc]) => `<div><strong>${icon}</strong><b>${name}</b><small>${desc}</small></div>`).join("")}
    </div>
    <div class="party-info-note">景点都是真实布置在3D坦克岛上的区域，可以直接开坦克或下车走过去。</div>`;
}

function renderPartyOnline(title, body) {
  title.textContent = "🌐 联机中心";
  const url=typeof getCommunityServerUrl==="function"?getCommunityServerUrl():"";
  const connected=typeof isTeamServerConnected==="function"&&isTeamServerConnected();
  body.innerHTML = `
    <div class="party-online-card">
      <div class="party-online-icon">🌐</div>
      <b>组队与社区服务器</b>
      <small>${connected?"服务器已连接，可以创建/加入队伍。":url?"已保存服务器地址，进入组队页即可连接。":"尚未配置服务器地址。"}</small>
      <button id="party-online-team">进入在线组队</button>
      <button id="party-online-mods">搜索社区地图</button>
    </div>
    <div class="party-info-note">
      组队房间和社区地图搜索使用同一个服务器。支持最多8人房间、队伍码加入、准备状态与同步开局。主线最多4人，生存和首领挑战最多8人，共享房主模拟的战场。
    </div>`;
  body.querySelector("#party-online-team")?.addEventListener("click",()=>openMetaPanel("team"));
  body.querySelector("#party-online-mods")?.addEventListener("click",()=>openMetaPanel("mods"));
}

function renderPartyBackpack(title, body) {
  title.textContent = "🎒 我的背包";
  islandData.supplies = islandData.supplies || {};
  islandData.skins = islandData.skins || {};
  islandData.clothes = islandData.clothes || {};

  const supplies = typeof ISLAND_TANK_FOOD !== "undefined" ? ISLAND_TANK_FOOD : [];
  const skins = typeof ISLAND_SKINS !== "undefined" ? ISLAND_SKINS : [];
  const clothes = typeof ISLAND_CLOTHES !== "undefined" ? ISLAND_CLOTHES : [];

  body.innerHTML = `
    <div class="party-tabs">
      <button data-bag-tab="props">📦 道具</button>
      <button data-bag-tab="skins">🎨 坦克皮肤</button>
      <button data-bag-tab="clothes">👕 衣服</button>
    </div>
    <div id="party-bag-content"></div>`;

  function drawTab(tab) {
    const area = body.querySelector("#party-bag-content");
    if (tab === "skins") {
      area.innerHTML = `<div class="party-bag-grid">${skins.map(s => {
        const owned = !!islandData.skins[s.id];
        const equipped = islandData.equippedSkin === s.id;
        return `<button data-bag-skin="${s.id}" ${owned ? "" : "disabled"}><i style="background:${s.color}"></i><b>${owned ? s.name : "未获得"}</b><small>${equipped ? "✅ 已装备" : s.rarity}</small></button>`;
      }).join("")}</div>`;
      area.querySelectorAll("[data-bag-skin]").forEach(btn => btn.onclick = () => {
        if (!islandData.skins[btn.dataset.bagSkin]) return;
        islandData.equippedSkin = btn.dataset.bagSkin;
        saveIslandData();
        drawTab("skins");
      });
    } else if (tab === "clothes") {
      area.innerHTML = `<div class="party-bag-grid">${clothes.map(item => {
        const owned=!!islandData.clothes[item.id];
        const equipped=islandData.equippedClothes===item.id;
        return `<button data-bag-clothes="${item.id}" ${owned ? "" : "disabled"}><i style="background:${item.color}"></i><b>${owned ? item.name : "未拥有"}</b><small>${equipped ? "✅ 已穿着" : ""}</small></button>`;
      }).join("")}</div>`;
      area.querySelectorAll("[data-bag-clothes]").forEach(btn => btn.onclick = () => {
        if (!islandData.clothes[btn.dataset.bagClothes]) return;
        islandData.equippedClothes = btn.dataset.bagClothes;
        saveIslandData();
        drawTab("clothes");
      });
    } else {
      area.innerHTML = `<div class="party-bag-grid">${supplies.map(item => {
        const count=islandData.supplies[item.id]||0;
        const selected=islandData.selectedSupply===item.id;
        return `<button data-bag-prop="${item.id}" class="${selected ? "selected":""}"><strong>${item.icon}</strong><b>${item.name}</b><small>x${count}</small><small>${selected ? "F键当前道具" : item.desc || ""}</small></button>`;
      }).join("")}</div>`;
      area.querySelectorAll("[data-bag-prop]").forEach(btn => btn.onclick = () => {
        islandData.selectedSupply = btn.dataset.bagProp;
        saveIslandData();
        if (typeof renderBattleSupplyBar === "function") renderBattleSupplyBar();
        drawTab("props");
      });
    }
  }

  body.querySelectorAll("[data-bag-tab]").forEach(btn => btn.onclick = () => drawTab(btn.dataset.bagTab));
  drawTab("props");
}

// 扩展原大厅面板路由。
const openMetaPanelPartyBase = openMetaPanel;
openMetaPanel = function(type) {
  if (["modes","rank","scenic","online","backpack","chat","team","create","mods","map"].includes(type)) {
    const modal=document.getElementById("meta-modal");
    const title=document.getElementById("meta-modal-title");
    const body=document.getElementById("meta-modal-body");
    if(!modal||!title||!body)return;
    modal.classList.remove("hidden");
    if(type==="modes")renderPartyModes(title,body);
    else if(type==="rank")renderPartyRank(title,body);
    else if(type==="scenic")renderPartyScenic(title,body);
    else if(type==="online")renderPartyOnline(title,body);
    else if(type==="backpack")renderPartyBackpack(title,body);
    else if(type==="chat")renderPartyChat(title,body);
    else if(type==="team")renderPartyTeam(title,body);
    else if(type==="create")renderPartyCreate(title,body);
    else if(type==="mods")renderPartyMods(title,body);
    else renderPartyMap(title,body);
    return;
  }
  return openMetaPanelPartyBase(type);
};

// 排位小游戏完成后增加积分。
if (typeof finishIslandGame === "function") {
  const finishIslandGamePartyBase = finishIslandGame;
  finishIslandGame = function(reward, text) {
    const ranked = !!partyHubData.rankedActive;
    const result = finishIslandGamePartyBase(reward, text);
    if (ranked) {
      partyHubData.rankPoints += 25;
      partyHubData.rankWins += 1;
      partyHubData.rankedActive = false;
      savePartyHubData();
      if (typeof metaToast === "function") metaToast("🏅 排位胜利 +25分");
    }
    return result;
  };
}

if (typeof closeIslandGame === "function") {
  const closeIslandGamePartyBase = closeIslandGame;
  closeIslandGame = function() {
    partyHubData.rankedActive = false;
    savePartyHubData();
    return closeIslandGamePartyBase();
  };
}

const startIslandWorldPartyDockBase = startIslandWorld;
startIslandWorld = function() {
  const result = startIslandWorldPartyDockBase();
  setPartyDockVisible(true);
  return result;
};

const closeIslandWorldPartyDockBase = closeIslandWorld;
closeIslandWorld = function() {
  setPartyDockVisible(false);
  return closeIslandWorldPartyDockBase();
};

if (typeof onTeamServerEvent === "function") {
  onTeamServerEvent((event)=>{
    if(event?.type==="error")metaToast(event.message||"组队服务器错误");
    if(event?.type==="game_start"){
      const mode=event.mode||"story";
      partyHubData.lastMode=mode;
      savePartyHubData();
      setPartyDockVisible(!!islandWorldActive);
      metaToast("👥 房主已开始："+partyModeLabel(mode));
      if(event.match&&typeof globalThis.startSharedCoop==="function"){globalThis.startSharedCoop(event);return;}
      setTimeout(()=>startSelectedPartyMode(),180);
    }
    const ctx=partyTeamPanelContext;
    const modal=document.getElementById("meta-modal");
    if(ctx && modal && !modal.classList.contains("hidden") && ctx.title.textContent.includes("组队")){
      renderPartyTeam(ctx.title,ctx.body);
    }
  });
}

addPartyHubButtons();
ensurePartyCommandDock();
setPartyDockVisible(!!islandWorldActive);
