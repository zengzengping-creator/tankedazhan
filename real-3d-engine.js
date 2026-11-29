// 真正的 Three.js / WebGL 3D 渲染层。
// 保留原游戏逻辑，主战斗和坦克岛都由 PerspectiveCamera + OrbitControls 实时呈现。
// 鼠标左键旋转、滚轮缩放、右键平移，C键重置相机。

(async function initReal3D() {
  const THREE_URL = "https://esm.sh/three@0.180.0";
  const ORBIT_URL = "https://esm.sh/three@0.180.0/examples/jsm/controls/OrbitControls.js";

  let THREE, OrbitControls;
  try {
    THREE = await import(THREE_URL);
    ({ OrbitControls } = await import(ORBIT_URL));
  } catch (err) {
    console.error("真实3D引擎加载失败，保留2D回退画面。", err);
    document.body.classList.add("real3d-failed");
    return;
  }

  document.body.classList.add("real3d-ready");

  const mainWrap = document.getElementById("canvas-wrap");
  const gameCanvas2D = document.getElementById("game");

  // ---------- 通用 ----------
  const TILE3 = 1;
  const WORLD_SIZE = GRID * TILE3;
  const centerOffset = WORLD_SIZE / 2;

  function colorValue(hex, fallback = 0x999999) {
    try { return new THREE.Color(hex || fallback); } catch (_) { return new THREE.Color(fallback); }
  }

  const qualityProfiles={smooth:{ratio:1,shadow:1024},hd:{ratio:2,shadow:2048},ultra:{ratio:3,shadow:4096}};
  function quality(){let k="hd";try{k=localStorage.getItem("tankVisualQuality_v2")||"hd";}catch(_){}return qualityProfiles[k]||qualityProfiles.hd;}
  function applyQuality(renderer,scene){const q=quality(),ratio=Math.min(q.ratio,Math.max(1,window.devicePixelRatio||1)*1.5);if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);if(scene)scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow&&o.shadow.mapSize.x!==q.shadow){o.shadow.mapSize.set(q.shadow,q.shadow);o.shadow.map?.dispose();o.shadow.map=null;o.shadow.needsUpdate=true;}});}
  function addLights(scene) {
    scene.add(new THREE.HemisphereLight(0xdaf3ff, 0x34452f, 1.95));
    const sun = new THREE.DirectionalLight(0xffffff, 2.35);
    sun.position.set(8, 15, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality().shadow,quality().shadow);
    sun.shadow.bias=-.0005;sun.shadow.normalBias=.025;
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    scene.add(sun);
  }

  function makeRenderer(parent, className) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    applyQuality(renderer);
    renderer.setSize(520, 520, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.className = className;
    renderer.domElement.tabIndex = 0;
    parent.appendChild(renderer.domElement);
    return renderer;
  }

  function makeCamera(renderer, defaultPos, target) {
    const camera = new THREE.PerspectiveCamera(52, 1, 0.05, 120);
    camera.position.copy(defaultPos);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3;
    controls.maxDistance = 26;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minPolarAngle = 0.15;
    controls.screenSpacePanning = false;
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
    controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    controls.update();

    function reset() {
      camera.position.copy(defaultPos);
      controls.target.copy(target);
      controls.update();
    }
    return { camera, controls, reset };
  }

  function setMeshShadow(obj) {
    obj.traverse?.((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  // Bevelled, layered stylised armoured vehicles; hull remains child zero for skin updates.
  function makeTankMesh(color, scale = 1, kind = "normal") {
    const group=new THREE.Group(), heavy=["armor","titan","boss"].includes(kind), scout=["fast","flight"].includes(kind), energy=["evolution","omni","phantom","assimilate"].includes(kind);
    const tone=colorValue(color),bodyMat=new THREE.MeshStandardMaterial({color:tone,roughness:.48,metalness:.38}),edgeMat=new THREE.MeshStandardMaterial({color:tone.clone().multiplyScalar(.65),roughness:.55,metalness:.48}),steel=new THREE.MeshStandardMaterial({color:0x53616b,roughness:.42,metalness:.65}),rubber=new THREE.MeshStandardMaterial({color:0x20262a,roughness:.95}),light=new THREE.MeshStandardMaterial({color:energy?0x9aeaff:0xfaf1bf,emissive:energy?0x34c8ff:0xffd18a,emissiveIntensity:energy?1.6:.65});
    const width=heavy?1.04:scout?.79:.91,length=heavy?1.18:scout?.98:1.08;
    function mesh(geo,mat,x,y,z){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);group.add(m);return m;}
    function panel(w,h,d,bevel,mat,x,y,z){const sh=new THREE.Shape(),a=w/2,b=d/2,c=Math.min(w,d)*.13;sh.moveTo(-a+c,-b);sh.lineTo(a-c,-b);sh.lineTo(a,-b+c);sh.lineTo(a,b-c);sh.lineTo(a-c,b);sh.lineTo(-a+c,b);sh.lineTo(-a,b-c);sh.lineTo(-a,-b+c);sh.closePath();const geo=new THREE.ExtrudeGeometry(sh,{depth:h,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,steps:1,curveSegments:1});geo.rotateX(-Math.PI/2);geo.translate(0,-h/2,0);return mesh(geo,mat,x,y,z);}
    panel(width*.79,.25,length*.87,.035,bodyMat,0,.30,0);
    panel(width*.74,.10,length*.73,.023,edgeMat,0,.48,.025);
    const glacis=mesh(new THREE.BoxGeometry(width*.69,.13,.25),bodyMat,0,.39,-length*.36);glacis.rotation.x=-.30;
    for(const side of [-1,1]){
      const x=side*width*.47;
      panel(.21,.22,length,.045,rubber,x,.18,0);
      for(let i=0;i<5;i++){const wheel=mesh(new THREE.CylinderGeometry(.112,.112,.08,12),steel,x+side*.105,.18,(i-2)*length*.18);wheel.rotation.z=Math.PI/2;const hub=mesh(new THREE.CylinderGeometry(.045,.045,.09,10),edgeMat,x+side*.14,.18,(i-2)*length*.18);hub.rotation.z=Math.PI/2;}
      for(let i=0;i<7;i++)mesh(new THREE.BoxGeometry(.21,.03,.068),steel,x,.327,(i-3)*length*.135);
      for(let i=0;i<3;i++)panel(.105,.13,length*.29,.015,bodyMat,side*width*.48,.40,(i-1)*length*.31);
      mesh(new THREE.BoxGeometry(.105,.06,.045),light,side*width*.25,.39,-length*.465);
      mesh(new THREE.BoxGeometry(.09,.045,.045),new THREE.MeshStandardMaterial({color:0xc34c31,emissive:0x73190d,emissiveIntensity:.5}),side*width*.25,.37,length*.46);
    }
    const tw=heavy?.64:scout?.40:.53,td=heavy?.66:.51;
    panel(tw,.22,td,.045,bodyMat,0,.65,.015);
    panel(tw*.70,.055,td*.68,.014,edgeMat,0,.81,.05);
    const mantlet=mesh(new THREE.BoxGeometry(tw*.48,.14,.15),steel,0,.64,-td*.51);
    const barrels=kind==="omni"?[-.105,.105]:[0];
    for(const x of barrels){const len=heavy?.86:scout?.54:.73,barrel=mesh(new THREE.CylinderGeometry(heavy?.062:.043,heavy?.082:.055,len,12),steel,x,.65,-td*.50-len*.48);barrel.rotation.x=Math.PI/2;const tip=mesh(new THREE.CylinderGeometry(.085,.073,.13,12),edgeMat,x,.65,-td*.50-len);tip.rotation.x=Math.PI/2;const bore=mesh(new THREE.CircleGeometry(.042,12),rubber,x,.65,-td*.50-len-.066);bore.rotation.y=Math.PI;}
    mesh(new THREE.CylinderGeometry(.093,.10,.046,12),steel,tw*.25,.875,.10);
    for(let i=0;i<4;i++)mesh(new THREE.BoxGeometry(.22,.025,.034),steel,0,.51,.28+i*.045);
    mesh(new THREE.CylinderGeometry(.011,.015,.34,8),steel,-tw*.35,.84,.20);
    if(energy){for(const side of [-1,1]){mesh(new THREE.BoxGeometry(.035,.065,td*.72),light,side*tw*.51,.68,.02);mesh(new THREE.BoxGeometry(.06,.04,length*.67),light,side*width*.32,.53,.02);}}
    if(heavy){for(const side of [-1,1])panel(.16,.11,.30,.02,edgeMat,side*tw*.55,.67,.15);}
    group.scale.setScalar(scale);setMeshShadow(group);return group;
  }

  function makeHumanMesh(clothesColor = "#56c271") {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2aa82, roughness: 0.75 });
    const clothesMat = new THREE.MeshStandardMaterial({ color: colorValue(clothesColor), roughness: 0.78 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x262b32, roughness: 0.9 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.20), clothesMat);
    body.position.y = 0.43;
    group.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 12), skinMat);
    head.position.y = 0.78;
    group.add(head);

    const legGeo = new THREE.BoxGeometry(0.10, 0.28, 0.12);
    const l = new THREE.Mesh(legGeo, darkMat);
    l.position.set(-0.08, 0.15, 0);
    group.add(l);
    const r = l.clone();
    r.position.x = 0.08;
    group.add(r);

    setMeshShadow(group);
    return group;
  }

  function mapTo3D(x, y, height = 0) {
    return new THREE.Vector3(
      x / TILE - centerOffset + 0.5,
      height,
      y / TILE - centerOffset + 0.5
    );
  }

  function dirRotation(dir) {
    // 模型炮管默认朝 -Z
    if (dir === DIR.UP) return 0;
    if (dir === DIR.RIGHT) return -Math.PI / 2;
    if (dir === DIR.DOWN) return Math.PI;
    return Math.PI / 2;
  }

  // Reusable hand-painted procedural terrain textures; no external image download required.
  function makeGroundTexture(theme){
    const canvas=document.createElement("canvas");canvas.width=canvas.height=1024;const ctx=canvas.getContext("2d");ctx.scale(2,2);
    const base=["#66747c","#c8a474","#d5e3ea","#52645a"][theme];ctx.fillStyle=base;ctx.fillRect(0,0,512,512);
    let seed=3419+theme;function rnd(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
    for(let i=0;i<20000;i++){const x=rnd()*512,y=rnd()*512,r=rnd()*2+.3;ctx.fillStyle=rnd()>.5?"rgba(255,255,255,.065)":"rgba(20,24,28,.075)";ctx.fillRect(x,y,r,r);}
    if(theme===0||theme===3){ctx.strokeStyle="rgba(20,30,35,.12)";ctx.lineWidth=2;for(let i=0;i<=512;i+=64){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,512);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(512,i);ctx.stroke();}}
    if(theme===1){ctx.strokeStyle="rgba(139,97,57,.12)";for(let i=0;i<512;i+=14){ctx.beginPath();for(let x=0;x<=512;x+=8)ctx.lineTo(x,i+Math.sin(x/34+i/18)*5);ctx.stroke();}}
    if(theme===2){ctx.fillStyle="rgba(255,255,255,.25)";for(let i=0;i<100;i++){ctx.beginPath();ctx.ellipse(rnd()*512,rnd()*512,rnd()*13+1,rnd()*5+1,rnd()*3,0,Math.PI*2);ctx.fill();}}
    const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);t.anisotropy=8;return t;
  }
  // V2 arena: render the exact host-synchronized world in 3D, with a 2D fallback.
  globalThis.createArena3D=function(fallback,options={}){
    const host=document.createElement("div");host.style.cssText=options.preview?"width:100%;aspect-ratio:16/10;position:relative;overflow:hidden;border-radius:12px":"width:min(90vw,65vh,520px);aspect-ratio:1;flex:none;position:relative";fallback.before(host);
    let renderer;
    try{renderer=makeRenderer(host,"v2-arena-canvas");}catch(e){host.remove();throw e;}
    applyQuality(renderer);renderer.domElement.style.cssText="width:100%;height:100%;display:block;touch-action:none";fallback.style.display="none";
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(43,1,.1,90);
    camera.position.set(8,26,16);camera.lookAt(0,0,0);addLights(scene);renderer.toneMappingExposure=1.13;
    const landscape=new THREE.Group(),dynamic=new THREE.Group();scene.add(landscape,dynamic);
    const tanks=new Map(),walls=new Map(),shots=new Map(),drops=new Map();let currentTheme=-1,currentStage=-1,terrainTexture=null;
    const mat=(c,metal=0)=>new THREE.MeshStandardMaterial({color:c,roughness:.65,metalness:metal});
    function box(parent,x,y,z,w,h,d,c){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(c));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
    function dispose(o){o.traverse(v=>{v.geometry?.dispose();if(Array.isArray(v.material))v.material.forEach(m=>m.dispose());else v.material?.dispose();});o.removeFromParent();}
    const pos=(x,y)=>[(x-260)/40,(y-260)/40];
    function decor(theme){
      clearGroup(landscape);const groundColors=[0x68777d,0xcda567,0xd7e7ec,0x53665a],sky=[0x879eae,0xdac19a,0xa9c8da,0x8daba2];
      scene.background=new THREE.Color(sky[theme]);scene.fog=new THREE.Fog(sky[theme],30,58);
      if(terrainTexture)terrainTexture.dispose();terrainTexture=makeGroundTexture(theme);const terrain=box(landscape,0,-.16,0,13,.3,13,0xffffff);terrain.material.map=terrainTexture;terrain.material.needsUpdate=true;
      if(theme===0){for(let i=-2;i<=2;i++){box(landscape,i*2.6,-.002,0,.66,.025,13,0x303b43);for(let j=-5;j<6;j++)box(landscape,i*2.6,.015,j, .035,.02,.45,0xf3d795);}
        for(let i=0;i<9;i++){const z=-6+i*1.5;for(const sign of [-1,1]){const h=1.3+(i%3)*.7,x=sign*(7.2+(i%2)*.5);box(landscape,x,h/2,z,1.05,h,1.1,0x8195a2);for(let k=1;k<h*3;k++)box(landscape,x-sign*.54,k*.3,z,.025,.14,.6,0xaee8f9);}}}
      if(theme===1){for(let i=0;i<14;i++){const a=i*Math.PI/7,m=new THREE.Mesh(new THREE.SphereGeometry(1.3,12,8),mat(0xd0ae78));m.scale.set(1.1,.35,.8);m.position.set(Math.cos(a)*8,0,Math.sin(a)*8);landscape.add(m);}}
      if(theme===2){for(let i=0;i<16;i++){const a=i*Math.PI/8,x=Math.cos(a)*7.5,z=Math.sin(a)*7.5;box(landscape,x,.3,z,.12,.6,.12,0x695747);for(let j=0;j<3;j++){const m=new THREE.Mesh(new THREE.ConeGeometry(.55-j*.13,.8,9),mat(j%2?0xe5f3ff:0x547b71));m.position.set(x,.7+j*.4,z);landscape.add(m);}}}
      if(theme===3){for(let i=0;i<5;i++)for(const sign of [-1,1]){box(landscape,sign*7.4,.65,-5+i*2.5,1.3,1.3,1.8,0x384e43);box(landscape,sign*7.4,1.35,-5+i*2.5,1.5,.1,2,0x87948a);}const radar=new THREE.Mesh(new THREE.SphereGeometry(.7,20,12,0,Math.PI*2,0,Math.PI/2),mat(0xc6d9d7,.4));radar.rotation.z=.7;radar.position.set(0,2,-7.7);landscape.add(radar);}
      // Detailed diorama props outside the playable collision area.
      function cylinder(x,y,z,r,h,c){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,16),mat(c));m.position.set(x,y,z);m.castShadow=true;landscape.add(m);return m;}
      function rock(x,z,r,c){const m=new THREE.Mesh(new THREE.DodecahedronGeometry(r,0),mat(c));m.position.set(x,r*.35,z);m.scale.y=.65;m.rotation.y=x;landscape.add(m);}
      if(theme===0){
        for(let j=0;j<5;j++){const z=-5+j*2.5;box(landscape,-6.12,.045,z,.42,.085,1.8,0xb9bec1);box(landscape,6.12,.045,z,.42,.085,1.8,0xb9bec1);for(const side of [-1,1]){cylinder(side*6.34,.61,z,.035,1.2,0x4c5b65);box(landscape,side*6.22,1.18,z,.32,.065,.15,0xf3e4b6);}}
        for(let i=0;i<7;i++){const x=-5.8+i*1.9;box(landscape,x,.08,0, .12,.025,.56,0xe3e3d6);box(landscape,x,.08, .72,.12,.025,.56,0xe3e3d6);}
        for(let i=0;i<9;i++)rock(-6.9+i*.22,-6.7,.14+(i%3)*.06,0x989c9b);
      }else if(theme===1){
        for(let i=0;i<18;i++){const a=i*2.4;rock(Math.cos(a)*7.0,Math.sin(a)*7.0,.18+(i%4)*.12,0x9c7957);}
        for(const x of [-7.25,7.25]){box(landscape,x,.49,-3,1.1,.98,1.2,0xb89a73);box(landscape,x,1.03,-3,1.2,.15,1.3,0x95774e);box(landscape,x,.55,-2.39,.39,.52,.035,0x4c514c);}
        for(let i=0;i<13;i++){const x=-5.6+i*.86,z=-6.27;box(landscape,x,.03,z,.42,.016,.026,0xa8875a);}
      }else if(theme===2){
        for(let i=0;i<12;i++){const a=i*2.399;rock(Math.cos(a)*6.9,Math.sin(a)*6.9,.26+(i%3)*.11,0xf3f7fa);}
        for(let i=0;i<5;i++){const x=-4.8+i*2.4;const ice=box(landscape,x,.018,-5.7,.95,.028,.62,0x9dcbdc);ice.rotation.y=i*.42;}
        for(const x of [-7.1,7.1]){box(landscape,x,.48,2.8,1,.96,1.25,0x61788b);const roof=box(landscape,x,1.05,2.8,1.24,.19,1.48,0xf4faff);roof.rotation.z=.06;}
      }else{
        for(const x of [-6.8,6.8]){for(let i=0;i<9;i++){const z=-6+i*1.45;cylinder(x,.34,z,.035,.68,0x83908c);if(i<8)box(landscape,x,.46,z+.72,.045,.07,1.45,0x95a09a);}}
        for(let i=0;i<5;i++){box(landscape,-4+i*2,.024,-5.8,.85,.02,.09,0xe9c269);}
        for(const x of [-7.2,7.2]){cylinder(x,.55,5.7,.40,1.1,0x879d93);cylinder(x,1.12,5.7,.45,.10,0xb6c0b7);}
        const pad=box(landscape,0,.045,-6.05,1.7,.035,.65,0x3e4b44);box(landscape,-.22,.07,-6.05,.085,.018,.46,0xf3dc82);box(landscape,.22,.07,-6.05,.085,.018,.46,0xf3dc82);box(landscape,0,.07,-6.05,.45,.018,.08,0xf3dc82);
      }
      box(landscape,0,.23,6,.9,.45,.9,0x687278);
      box(landscape,0,.49,6,.66,.10,.66,0xd7b85e);
      for(const x of [-.32,.32])box(landscape,x,.66,6,.10,.30,.10,0xe1cf93);
    }
    function syncMap(store,rows,key,create,move){const live=new Set();for(const row of rows){const id=key(row);live.add(id);let m=store.get(id);if(!m){m=create(row);dynamic.add(m);store.set(id,m);}move(m,row);}for(const [id,m] of store)if(!live.has(id)){dispose(m);store.delete(id);}}
    function render(w){if(currentTheme!==w.theme||currentStage!==w.stage){currentTheme=w.theme;currentStage=w.stage;decor(w.theme);for(const m of walls.values())dispose(m);walls.clear();}
      syncMap(walls,w.walls.filter(a=>a.hp>0),a=>a.x+":"+a.y,a=>{const g=new THREE.Group(),c=[0x9ba8b3,0xb9905f,0xe3eef5,0x52675d][w.theme],h=w.theme===0?1.15:w.theme===3?.85:.55;box(g,0,h/2,0,.8,h,.8,c);box(g,0,h+.025,0,.85,.05,.85,w.theme===2?0xf6faff:0xb3bfc0);if(w.theme===0){for(const y of [.30,.60,.90])for(const x of [-.22,.22])box(g,x,y,.405,.18,.14,.015,0x3d5569);}else if(w.theme===1){for(let y=.13;y<h;y+=.16)box(g,0,y,.409,.76,.025,.015,0x907149);}else if(w.theme===3){for(const x of [-.25,.25])box(g,x,h*.45,.41,.12,h*.70,.035,0x9eaa9c);}return g;},(m,a)=>{const [x,z]=pos(a.x+a.w/2,a.y+a.h/2);m.position.set(x,0,z);});
      syncMap(tanks,[...w.players,...w.enemies].filter(p=>p.hp>0),p=>p.id,p=>{const m=makeTankMesh(p.color||(p.boss?"#e09a46":"#b94e43"),p.boss?1.25:p.tank==="armor"||p.tank==="titan"?1.12:p.tank==="fast"?.75:.9,p.boss?"boss":p.tank||"normal");return m;},(m,p)=>{const [x,z]=pos(p.x,p.y);m.position.set(x,.02,z);m.rotation.y=-p.dir*Math.PI/2;});
      syncMap(drops,w.items,(a)=>a.x+":"+a.y+":"+a.type,a=>new THREE.Mesh(new THREE.OctahedronGeometry(.19),mat(({repair:0x8be8a7,shield:0x6edbff,boost:0xffca4a,base:0xf2f2e5})[a.type]||0xffd359,.3)),(m,a)=>{const [x,z]=pos(a.x,a.y);m.position.set(x,.45,z);m.rotation.y=performance.now()/650;});
      // Shots are transient; pool by slot instead of allocating each frame.
      syncMap(shots,w.shots.map((a,i)=>({...a,slot:i})),a=>a.slot,a=>new THREE.Mesh(new THREE.SphereGeometry(.065,8,6),new THREE.MeshBasicMaterial({color:0xffde8b})),(m,a)=>{const [x,z]=pos(a.x,a.y);m.position.set(x,.56,z);m.material.color.set(a.enemy?0xff704b:0xfff1ab);});
      const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight);const pr=renderer.getPixelRatio();if(renderer.domElement.width!==Math.floor(width*pr)||renderer.domElement.height!==Math.floor(height*pr)){renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();}applyQuality(renderer,scene);renderer.render(scene,camera);
    }
    return {render,dispose(){for(const o of [...scene.children])dispose(o);terrainTexture?.dispose();renderer.dispose();host.remove();fallback.style.display="";}};
  };

  // ---------- 主战斗真正3D ----------
  const mainHost = document.createElement("div");
  mainHost.id = "real3d-main";
  mainHost.className = "real3d-host real3d-main-host";
  mainWrap.insertBefore(mainHost, mainWrap.firstChild);

  const mainRenderer = makeRenderer(mainHost, "real3d-canvas");
  mainRenderer.setClearColor(0x101c24, 1);

  const mainScene = new THREE.Scene();
  mainScene.background = new THREE.Color(0x101c24);
  mainScene.fog = new THREE.Fog(0x101c24, 15, 30);
  addLights(mainScene);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_SIZE + 2, WORLD_SIZE + 2),
    new THREE.MeshStandardMaterial({ color: 0x38463d, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  mainScene.add(ground);

  const grid = new THREE.GridHelper(WORLD_SIZE, GRID, 0x718b7b, 0x4b5b50);
  grid.position.y = 0.008;
  mainScene.add(grid);

  const mainCameraSetup = makeCamera(
    mainRenderer,
    new THREE.Vector3(5.2, 5.6, 6.8),
    new THREE.Vector3(0, 0.8, 0)
  );
  const mainFollowTarget = new THREE.Vector3(0, 0.8, 0);
  const mainFollowPrev = new THREE.Vector3(0, 0.8, 0);

  const staticGroup = new THREE.Group();
  const dynamicGroup = new THREE.Group();
  mainScene.add(staticGroup, dynamicGroup);

  let lastMapSignature = "";
  let playerMesh = null;
  const enemyMeshes = new Map();
  const allyMeshes = new Map();
  const bulletMeshes = new Map();
  const powerMeshes = new Map();

  function clearGroup(group) {
    while (group.children.length) {
      const obj = group.children.pop();
      obj.traverse?.((o) => {
        o.geometry?.dispose?.();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
        else o.material?.dispose?.();
      });
    }
  }

  function obstacleHeightAt(r, c) {
    try {
      if (typeof getObstacleHeight3D === "function") return Math.max(1, getObstacleHeight3D(r, c));
    } catch (_) {}
    return 1;
  }

  function buildMainStaticScene() {
    const sig = map.map((row) => row.join("")).join("|") +
      "|" + (typeof obstacleHeights3D !== "undefined" ? JSON.stringify(obstacleHeights3D) : "");
    if (sig === lastMapSignature) return;
    lastMapSignature = sig;
    clearGroup(staticGroup);

    const brickMat = new THREE.MeshStandardMaterial({ color: 0x9b4b23, roughness: 0.92 });
    const brickTopMat = new THREE.MeshStandardMaterial({ color: 0xc9743f, roughness: 0.82 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8d9ba3, roughness: 0.48, metalness: 0.55 });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x31546c, roughness: 0.62, metalness: 0.22 });

    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const t = map[r]?.[c];
        if (t === T.EMPTY) continue;

        const worldX = c - centerOffset + 0.5;
        const worldZ = r - centerOffset + 0.5;

        if (t === T.BRICK || t === T.STEEL) {
          const layers = obstacleHeightAt(r, c);
          for (let layer = 0; layer < layers; layer++) {
            const geo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
            const mesh = new THREE.Mesh(geo, t === T.BRICK ? brickMat : steelMat);
            mesh.position.set(worldX, 0.46 + layer * 0.92, worldZ);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            staticGroup.add(mesh);

            if (t === T.BRICK) {
              const cap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.05, 0.82), brickTopMat);
              cap.position.set(worldX, 0.94 + layer * 0.92, worldZ);
              cap.castShadow = true;
              staticGroup.add(cap);
            }
          }
        } else if (t === T.BASE) {
          const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.45, 0.88), baseMat);
          plinth.position.set(worldX, 0.23, worldZ);
          plinth.castShadow = true;
          plinth.receiveShadow = true;
          staticGroup.add(plinth);

          const eagle = new THREE.Mesh(
            new THREE.ConeGeometry(0.28, 0.62, 5),
            new THREE.MeshStandardMaterial({ color: baseAlive ? 0xe1c15a : 0x5d5d5d, metalness: 0.25, roughness: 0.65 })
          );
          eagle.position.set(worldX, 0.72, worldZ);
          staticGroup.add(eagle);
        }
      }
    }
  }

  function syncTankMesh(mesh, tank, isPlayerTank) {
    const pos = mapTo3D(tank.x + tank.size / 2, tank.y + tank.size / 2);
    const flying = !!(tank.isFlying && tank.flightTimer > 0);
    pos.y = flying ? 3.25 : 0.02;
    mesh.position.copy(pos);
    mesh.rotation.y = dirRotation(tank.dir);

    if (flying) {
      mesh.rotation.z = Math.sin(performance.now() / 250) * 0.03;
    } else {
      mesh.rotation.z = 0;
    }

    let baseScale = 1;
    if (isPlayerTank && tank.playerClass === "dahu") {
      baseScale = Math.max(.68, Math.min(1.55, (tank.size || (TILE-6)) / (TILE-6)));
    } else if (!isPlayerTank && tank.type === "boss10") {
      baseScale = 1.55;
    } else if (!isPlayerTank && tank.type === "boss6") {
      baseScale = 1.35;
    }
    if (isPlayerTank && tank.shieldTimer > 0) baseScale *= 1.04;
    mesh.scale.setScalar(baseScale);
  }

  function followCameraWithTarget(setup, desiredTarget, prevTarget, smoothing = 0.16) {
    if (!setup || !desiredTarget || !prevTarget) return;

    // 让相机和观察点一起移动，保留玩家鼠标手动调整后的相机角度与距离。
    const smoothed = prevTarget.clone().lerp(desiredTarget, smoothing);
    const delta = smoothed.clone().sub(prevTarget);
    setup.camera.position.add(delta);
    setup.controls.target.add(delta);
    prevTarget.copy(smoothed);
  }

  function syncMainDynamics() {
    if (player && player.alive) {
      if (!playerMesh) {
        playerMesh = makeTankMesh(player.color || "#f1c40f",1,player.playerClass||"normal");
        dynamicGroup.add(playerMesh);
      }
      syncTankMesh(playerMesh, player, true);
      const bodyColor = player.color || "#f1c40f";
      playerMesh.children.forEach((child, idx) => {
        if (idx === 0 && child.material?.color) child.material.color.set(bodyColor);
      });
      playerMesh.visible = true;
      mainFollowTarget.copy(playerMesh.position);
      mainFollowTarget.y += player.isFlying ? 0.8 : 0.7;
    } else if (playerMesh) {
      playerMesh.visible = false;
    }

    const liveEnemies = new Set();
    for (const enemy of enemies) {
      if (!enemy?.alive) continue;
      liveEnemies.add(enemy);
      let mesh = enemyMeshes.get(enemy);
      if (!mesh) {
        const scale = enemy.type === "boss10" ? 1.55 : enemy.type === "boss6" ? 1.35 : 1;
        mesh = makeTankMesh(enemy.color || "#e74c3c", scale);
        enemyMeshes.set(enemy, mesh);
        dynamicGroup.add(mesh);
      }
      syncTankMesh(mesh, enemy, false);
      mesh.visible = true;
    }
    for (const [enemy, mesh] of enemyMeshes) {
      if (!liveEnemies.has(enemy)) {
        dynamicGroup.remove(mesh);
        enemyMeshes.delete(enemy);
      }
    }

    // 被同化的坦克使用初始界面我方坦克的颜色/样式，并增加绿色友军识别环。
    const liveAllies = new Set();
    const allies = typeof globalThis.getAssimilatedAllies === "function" ? globalThis.getAssimilatedAllies() : [];
    for (const ally of allies) {
      if (!ally?.alive) continue;
      liveAllies.add(ally);
      let mesh = allyMeshes.get(ally);
      if (!mesh) {
        mesh = makeTankMesh(ally.color || "#55d6c2", 1);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(.55,.045,8,28),
          new THREE.MeshStandardMaterial({color:0x58f0a8,emissive:0x14633f,emissiveIntensity:.85})
        );
        ring.rotation.x = Math.PI/2;
        ring.position.y = .08;
        ring.userData.friendlyRing = true;
        mesh.add(ring);
        allyMeshes.set(ally,mesh);
        dynamicGroup.add(mesh);
      }
      syncTankMesh(mesh,ally,false);
      mesh.children.forEach((child,idx)=>{
        if(idx===0&&child.material?.color)child.material.color.set(ally.color||"#55d6c2");
      });
      mesh.visible=true;
    }
    for (const [ally,mesh] of allyMeshes) {
      if (!liveAllies.has(ally)) {
        dynamicGroup.remove(mesh);
        allyMeshes.delete(ally);
      }
    }

    const liveBullets = new Set();
    for (const b of bullets) {
      if (!b?.alive) continue;
      liveBullets.add(b);
      let mesh = bulletMeshes.get(b);
      if (!mesh) {
        const bulletColor = b.assimilationShot ? 0x72ffd9
          : b.tigerEnergy ? 0x7cecff
          : b.friendlyAllyShot ? 0x66f0a0
          : b.fromPlayer ? 0xfff1a8 : 0xff6d5f;
        const bulletEmissive = b.assimilationShot ? 0x17664e
          : b.tigerEnergy ? 0x15566a
          : b.friendlyAllyShot ? 0x145c35
          : b.fromPlayer ? 0x553e00 : 0x4a0900;
        const radius = Math.max(.09, Math.min(.20,(b.size||6)/60));
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(radius, 12, 9),
          new THREE.MeshStandardMaterial({
            color: bulletColor,
            emissive: bulletEmissive,
            emissiveIntensity: 0.9,
          })
        );
        mesh.castShadow = true;
        bulletMeshes.set(b, mesh);
        dynamicGroup.add(mesh);
      }
      const p = mapTo3D(b.x, b.y, b.highShot ? 1.55 : 0.48);
      mesh.position.copy(p);
    }
    for (const [b, mesh] of bulletMeshes) {
      if (!liveBullets.has(b)) {
        dynamicGroup.remove(mesh);
        bulletMeshes.delete(b);
      }
    }

    const livePower = new Set();
    for (const p of powerUps) {
      if (!p?.alive) continue;
      livePower.add(p);
      let mesh = powerMeshes.get(p);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.24, 0),
          new THREE.MeshStandardMaterial({ color: 0x55e0ff, emissive: 0x164a59, emissiveIntensity: 0.8 })
        );
        mesh.castShadow = true;
        powerMeshes.set(p, mesh);
        dynamicGroup.add(mesh);
      }
      const pos = mapTo3D(p.x + p.size / 2, p.y + p.size / 2, 0.36);
      mesh.position.copy(pos);
      mesh.rotation.y += 0.025;
    }
    for (const [p, mesh] of powerMeshes) {
      if (!livePower.has(p)) {
        dynamicGroup.remove(mesh);
        powerMeshes.delete(p);
      }
    }
  }

  // ---------- 坦克岛真正3D ----------
  let islandRenderer = null;
  let islandScene = null;
  let islandCameraSetup = null;
  let islandHost = null;
  let islandStaticBuilt = false;
  let islandTankMesh = null;
  let islandHumanMesh = null;
  let islandEmoteSprite = null;
  let islandEmoteTexture = null;
  let islandPetMesh = null;
  let islandPetId = "";
  const islandBulletMeshes = new Map();

  function islandCoord(x, y, height = 0) {
    return new THREE.Vector3((x - 250) / 26, height, (y - 250) / 26);
  }

  function makeIslandPetMesh(pet) {
    const group = new THREE.Group();
    const colors = {
      scout:0xf0a14b, drone:0x5fcfff, bot:0x9aa8b2, fox:0xe88347, dragon:0x63c477
    };
    const mat = new THREE.MeshStandardMaterial({color:colors[pet?.id]||0xf0a14b,roughness:.58,metalness:(pet?.id==="drone"||pet?.id==="bot") ? .18 : 0});
    const dark = new THREE.MeshStandardMaterial({color:0x263039,roughness:.75});
    const body = new THREE.Mesh(new THREE.SphereGeometry(.26,16,12),mat);
    body.position.y=.28;group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.20,16,12),mat);
    head.position.set(0,.52,-.12);group.add(head);
    const eye1=new THREE.Mesh(new THREE.SphereGeometry(.035,8,6),dark);
    eye1.position.set(-.07,.57,-.29);group.add(eye1);
    const eye2=eye1.clone();eye2.position.x=.07;group.add(eye2);
    if(pet?.id==="drone"){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.36,.035,8,20),dark);
      ring.rotation.x=Math.PI/2;ring.position.y=.32;group.add(ring);
    }
    group.scale.setScalar(.95);
    setMeshShadow(group);
    return group;
  }

  function buildingHeight(id) {
    if (id === "tower") return 5.4;
    if (id === "parkour") return 5.5;
    if (id === "mall" || id === "blindbox") return 2.5;
    if (id === "range") return 1.2;
    if (id === "soccer") return 0.18;
    if (["modehall","rankhall","seasonhall","eventhall","onlinehub","backpackhub","scenic","rechargehall"].includes(id)) return 2.35;
    if (id === "carousel") return 2.2;
    if (id === "slidepark") return 2.8;
    if (id === "photozone") return 2.4;
    return 2.0;
  }

  function makeBuildingMesh(b) {
    if (b.id === "wheel") {
      const group = new THREE.Group();
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.08, 12, 40),
        new THREE.MeshStandardMaterial({ color: 0xf4c542, metalness: 0.55, roughness: 0.4 })
      );
      const rotor=new THREE.Group();rotor.position.y=1.65;rotor.userData.wheelRotor=true;group.add(rotor);
      rim.position.y=0;rotor.add(rim);
      const hub=new THREE.Mesh(new THREE.SphereGeometry(.16,16,10),rim.material);rotor.add(hub);
      for(let i=0;i<8;i++){const a=i*Math.PI/4;const spoke=new THREE.Mesh(new THREE.BoxGeometry(.035,1.15,.035),rim.material);spoke.position.set(Math.sin(a)*.575,Math.cos(a)*.575,0);spoke.rotation.z=-a;rotor.add(spoke);const cabin=new THREE.Group();cabin.position.set(Math.sin(a)*1.15,Math.cos(a)*1.15,0);cabin.userData.cabin=true;const seat=new THREE.Mesh(new THREE.BoxGeometry(.34,.25,.33),new THREE.MeshStandardMaterial({color:[0xf06d84,0x68d2e8,0xf3c65a,0x89d18c][i%4],metalness:.15,roughness:.4}));seat.position.y=-.13;cabin.add(seat);const roof=new THREE.Mesh(new THREE.BoxGeometry(.39,.06,.38),rim.material);roof.position.y=.09;cabin.add(roof);rotor.add(cabin);}
      group.userData.rotor=rotor;
      const standMat = new THREE.MeshStandardMaterial({ color: 0x6b737b, metalness: 0.5, roughness: 0.55 });
      for (const x of [-0.5, 0.5]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.4, 0.10), standMat);
        leg.position.set(x, 0.65, 0);
        leg.rotation.z = x < 0 ? -0.2 : 0.2;
        group.add(leg);
      }
      setMeshShadow(group);
      return group;
    }

    const h = buildingHeight(b.id);
    const w = Math.max(0.9, b.w / 38);
    const d = Math.max(0.9, b.h / 38);
    const group = new THREE.Group();

    if (b.id === "soccer") {
      const field = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.12, d),
        new THREE.MeshStandardMaterial({ color: 0x2d904e, roughness: 1 })
      );
      field.position.y = 0.06;
      field.receiveShadow = true;
      group.add(field);
      const lineMat = new THREE.MeshBasicMaterial({ color: 0xdfffe9 });
      const mid = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, d * 0.92), lineMat);
      mid.position.y = 0.13;
      group.add(mid);
      return group;
    }

    // 派对主城功能建筑改成更圆润、鲜艳的原创3D造型。
    if (["modehall","rankhall","seasonhall","eventhall","onlinehub","backpackhub","scenic","rechargehall"].includes(b.id)) {
      const baseMat = new THREE.MeshStandardMaterial({ color: colorValue(b.color), roughness: .48, metalness: .06 });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0xf7e38b, roughness: .42, metalness: .10 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0xa7e8ff, emissive: 0x164659, emissiveIntensity: .22, roughness: .22 });

      const base = new THREE.Mesh(new THREE.CylinderGeometry(w * .56, w * .62, h * .78, 24), baseMat);
      base.position.y = h * .39;
      group.add(base);

      const dome = new THREE.Mesh(new THREE.SphereGeometry(w * .54, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), baseMat);
      dome.scale.z = Math.max(.72, d / w);
      dome.position.y = h * .78;
      group.add(dome);

      const trim = new THREE.Mesh(new THREE.TorusGeometry(w * .48, .07, 10, 32), trimMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = h * .74;
      group.add(trim);

      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const win = new THREE.Mesh(new THREE.BoxGeometry(.30,.34,.05), glassMat);
        win.position.set(Math.cos(a) * w * .47, h * .42, Math.sin(a) * Math.max(.45,d * .44));
        win.rotation.y = -a;
        group.add(win);
      }

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(.24,16,12),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: colorValue(b.color), emissiveIntensity: .7, roughness: .18 })
      );
      orb.position.y = h + .42;
      group.add(orb);

      setMeshShadow(group);
      return group;
    }

    if (b.id === "carousel") {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.55,1.7,.30,36),
        new THREE.MeshStandardMaterial({color:0xf0c35d,roughness:.6})
      );
      base.position.y=.18; group.add(base);

      const poleMat = new THREE.MeshStandardMaterial({color:0xf5e8cf,roughness:.45});
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.09,.11,2.7,14),poleMat);
      pole.position.y=1.55; group.add(pole);

      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.75,.72,32),
        new THREE.MeshStandardMaterial({color:0xff7f9c,roughness:.5})
      );
      canopy.position.y=2.55; group.add(canopy);

      const seatColors=[0x65d8ff,0xffd75e,0x75e89a,0xb18cff];
      for(let i=0;i<8;i++){
        const a=i/8*Math.PI*2;
        const arm=new THREE.Mesh(new THREE.BoxGeometry(.05,1.1,.05),poleMat);
        arm.position.set(Math.cos(a)*1.1,1.55,Math.sin(a)*1.1);
        group.add(arm);
        const seat=makeTankMesh("#ffd23f",.38);
        seat.position.set(Math.cos(a)*1.1,.82,Math.sin(a)*1.1);
        seat.rotation.y=-a;
        seat.children?.[0]?.material?.color?.setHex?.(seatColors[i%seatColors.length]);
        group.add(seat);
      }
      setMeshShadow(group);
      return group;
    }

    if (b.id === "slidepark") {
      const pink=new THREE.MeshStandardMaterial({color:0xff7f9a,roughness:.58});
      const cyan=new THREE.MeshStandardMaterial({color:0x64d8ff,roughness:.58});
      const yellow=new THREE.MeshStandardMaterial({color:0xffd75e,roughness:.58});
      const tower=new THREE.Mesh(new THREE.CylinderGeometry(.72,.82,2.6,20),cyan);
      tower.position.set(-1.05,1.45,0); group.add(tower);
      const top=new THREE.Mesh(new THREE.CylinderGeometry(1.05,1.05,.18,24),yellow);
      top.position.set(-1.05,2.82,0); group.add(top);
      const ramp1=new THREE.Mesh(new THREE.BoxGeometry(2.4,.18,.88),pink);
      ramp1.position.set(.15,2.0,0); ramp1.rotation.z=-.34; group.add(ramp1);
      const ramp2=new THREE.Mesh(new THREE.BoxGeometry(2.5,.18,.88),cyan);
      ramp2.position.set(2.0,1.15,0); ramp2.rotation.z=-.34; group.add(ramp2);
      const landing=new THREE.Mesh(new THREE.CylinderGeometry(.95,1.08,.18,24),yellow);
      landing.position.set(3.25,.34,0); group.add(landing);
      setMeshShadow(group);
      return group;
    }

    if (b.id === "photozone") {
      const cyan=new THREE.MeshStandardMaterial({color:0x62d8ff,roughness:.48});
      const gold=new THREE.MeshStandardMaterial({color:0xffd35d,roughness:.45,metalness:.12});
      const left=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,2.5,12),cyan);
      const right=left.clone();
      left.position.set(-1.55,1.4,0); right.position.set(1.55,1.4,0);
      const arch=new THREE.Mesh(new THREE.TorusGeometry(1.55,.13,10,32,Math.PI),cyan);
      arch.rotation.z=Math.PI; arch.position.y=2.65;
      group.add(left,right,arch);
      const cannon=new THREE.Mesh(new THREE.CylinderGeometry(.18,.18,3.4,16),gold);
      cannon.rotation.z=Math.PI/2;
      cannon.position.set(0,1.25,0);
      group.add(cannon);
      const tank=makeTankMesh("#f6b82e",1.45);
      tank.position.set(0,.36,.15);
      tank.rotation.y=Math.PI/2;
      group.add(tank);
      setMeshShadow(group);
      return group;
    }

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: colorValue(b.color), roughness: 0.75, metalness: b.id === "tower" ? 0.12 : 0.03 })
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.06, 0.16, d * 1.06),
      new THREE.MeshStandardMaterial({ color: 0xd3dde3, roughness: 0.55 })
    );
    roof.position.y = h + 0.08;
    roof.castShadow = true;
    group.add(roof);

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(0.55, w * 0.35), 0.9, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x26343c, roughness: 0.85 })
    );
    door.position.set(0, 0.45, d / 2 + 0.035);
    group.add(door);

    if (b.id === "tower") {
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x80c9ef, emissive: 0x163a50, emissiveIntensity: 0.25, roughness: 0.25 });
      for (let floor = 0; floor < 6; floor++) {
        for (const side of [-1, 1]) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.30, 0.05), glassMat);
          win.position.set(side * 0.62, 1.0 + floor * 0.67, d / 2 + 0.04);
          group.add(win);
        }
      }

      // 原创派对主城风格：彩色环形屋檐 + 巨型坦克屋顶地标。
      const crownMat = new THREE.MeshStandardMaterial({ color: 0xf0c94d, roughness: 0.45, metalness: 0.18 });
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.62, w * 0.62, 0.22, 24), crownMat);
      crown.position.y = h + 0.28;
      crown.castShadow = true;
      group.add(crown);

      const giantTank = makeTankMesh("#f5b82e", 4.7);
      giantTank.position.set(0, h + 0.72, 0);
      giantTank.rotation.y = Math.PI / 2;
      giantTank.userData.giantRooftopTank = true;
      group.add(giantTank);

      const beaconMat = new THREE.MeshStandardMaterial({ color: 0x66e0ff, emissive: 0x164f68, emissiveIntensity: 0.75 });
      const beacon = new THREE.Mesh(new THREE.TorusGeometry(w * 0.72, 0.07, 10, 36), beaconMat);
      beacon.rotation.x = Math.PI / 2;
      beacon.position.y = h + 0.72;
      group.add(beacon);
    }
    return group;
  }

  let islandFountain=null;
  function ensureIsland3D() {
    const worldScreen = document.getElementById("island-world-screen");
    if (!worldScreen) return false;

    if (!islandHost) {
      islandHost = document.createElement("div");
      islandHost.id = "real3d-island";
      islandHost.className = "real3d-host real3d-island-host";
      const canvas2d = document.getElementById("island-world-canvas");
      worldScreen.insertBefore(islandHost, canvas2d);

      islandRenderer = makeRenderer(islandHost, "real3d-canvas");
      islandRenderer.setClearColor(0x5da8cf, 1);

      islandScene = new THREE.Scene();
      islandScene.background = new THREE.Color(0x6eb5d9);
      islandScene.fog = new THREE.FogExp2(0x83c4df, 0.022);
      addLights(islandScene);

      const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(150, 78),
        new THREE.MeshStandardMaterial({ color: 0x176d91, roughness: 0.55, metalness: 0.08 })
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(24, -0.16, 4);
      sea.receiveShadow = true;
      islandScene.add(sea);

      const landMat = new THREE.MeshStandardMaterial({ color: 0x55a653, roughness: 0.98 });
      const sandMat = new THREE.MeshStandardMaterial({ color: 0xe2cf89, roughness: 1 });

      // 下方旧岛保留。
      const smallCenter = islandCoord(250, 300, 0);
      const smallIsland = new THREE.Mesh(
        new THREE.CylinderGeometry(10.0, 10.35, 0.42, 72),
        landMat
      );
      smallIsland.position.set(smallCenter.x, 0, smallCenter.z);
      smallIsland.receiveShadow = true;
      smallIsland.castShadow = true;
      islandScene.add(smallIsland);

      const smallBeach = new THREE.Mesh(
        new THREE.TorusGeometry(10.2, 0.38, 10, 72),
        sandMat
      );
      smallBeach.rotation.x = Math.PI / 2;
      smallBeach.position.set(smallCenter.x, 0.17, smallCenter.z);
      islandScene.add(smallBeach);

      // 第二个大型主岛已删除，只保留原始岛主路。
      const roadMat = new THREE.MeshStandardMaterial({ color: 0xb7b8af, roughness: .9 });
      const road1 = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.05, 0.78), roadMat);
      road1.position.set(smallCenter.x, 0.25, smallCenter.z);
      islandScene.add(road1);
      const road2 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.05, 17.2), roadMat);
      road2.position.set(smallCenter.x, 0.25, smallCenter.z);
      islandScene.add(road2);

      islandCameraSetup = makeCamera(
        islandRenderer,
        new THREE.Vector3(5.2, 5.6, 7.2),
        new THREE.Vector3(0, 1.1, 0)
      );
      islandCameraSetup.followPrev = new THREE.Vector3(0, 1.1, 0);
    }

    if (!islandStaticBuilt) {
      for (const b of ISLAND_WORLD_BUILDINGS) {
        const mesh = makeBuildingMesh(b);
        const pos = islandCoord(b.x, b.y, 0.22);
        mesh.position.set(pos.x, 0.22, pos.z);
        mesh.userData.buildingId = b.id;
        setMeshShadow(mesh);
        islandScene.add(mesh);
      }

      const plaza=ISLAND_WORLD_BUILDINGS.find(b=>b.id==="grandplaza")||ISLAND_WORLD_BUILDINGS.find(b=>b.id==="park");
      if(plaza){islandFountain=new THREE.Group();const pos=islandCoord(plaza.x,plaza.y,0);islandFountain.position.set(pos.x,.23,pos.z);const basin=new THREE.Mesh(new THREE.CylinderGeometry(.93,1.02,.22,32),new THREE.MeshStandardMaterial({color:0xe4ddd0,roughness:.38}));islandFountain.add(basin);const water=new THREE.Mesh(new THREE.CylinderGeometry(.82,.82,.035,32),new THREE.MeshStandardMaterial({color:0x48bdd8,metalness:.25,roughness:.16}));water.position.y=.13;islandFountain.add(water);islandFountain.userData.drops=[];for(let i=0;i<40;i++){const d=new THREE.Mesh(new THREE.SphereGeometry(.035,6,5),new THREE.MeshStandardMaterial({color:0xb8efff,emissive:0x369dbb,emissiveIntensity:.45}));d.userData={phase:i/40,angle:i*2.399};islandFountain.add(d);islandFountain.userData.drops.push(d);}islandScene.add(islandFountain);}
      const v2GrassMat=new THREE.MeshStandardMaterial({color:0x327d42,roughness:.9}),v2TrunkMat=new THREE.MeshStandardMaterial({color:0x76523c});
      for(let i=0;i<24;i++){const a=i*Math.PI/12;const x=250+Math.cos(a)*205,y=300+Math.sin(a)*205;if(ISLAND_WORLD_BUILDINGS.some(b=>Math.hypot(b.x-x,b.y-y)<55))continue;const p=islandCoord(x,y,0),tree=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.08,.12,.65,8),v2TrunkMat);trunk.position.y=.32;tree.add(trunk);const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(.43,1),v2GrassMat);crown.position.y=.85;tree.add(crown);tree.position.set(p.x,.22,p.z);islandScene.add(tree);}
      // Waterfront park: paving, flowerbeds and promenade lighting.
      const plazaCenter=islandCoord(250,300,0);
      const pavingMat=new THREE.MeshStandardMaterial({color:0xe8dbc3,roughness:.8}),lampMat=new THREE.MeshStandardMaterial({color:0x495f67,metalness:.45,roughness:.5}),glowMat=new THREE.MeshStandardMaterial({color:0xffedc0,emissive:0xffcf78,emissiveIntensity:.65}),flowerMat=[0xff6f91,0xf8cf5f,0xbc94f6].map(color=>new THREE.MeshStandardMaterial({color,roughness:.75}));
      for(let i=0;i<24;i++){const a=i*Math.PI/12;const x=plazaCenter.x+Math.cos(a)*8.9,z=plazaCenter.z+Math.sin(a)*8.9;const slab=new THREE.Mesh(new THREE.BoxGeometry(1.9,.065,.78),pavingMat);slab.rotation.y=-a-Math.PI/2;slab.position.set(x,.24,z);slab.receiveShadow=true;islandScene.add(slab);
        if(i%3===0){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.035,.055,1.25,8),lampMat);pole.position.set(x,.88,z);islandScene.add(pole);const lamp=new THREE.Mesh(new THREE.SphereGeometry(.12,10,8),glowMat);lamp.position.set(x,1.55,z);islandScene.add(lamp);}
        else{const planter=new THREE.Mesh(new THREE.CylinderGeometry(.27,.22,.23,10),pavingMat);planter.position.set(x,.37,z);islandScene.add(planter);for(let j=0;j<5;j++){const f=new THREE.Mesh(new THREE.IcosahedronGeometry(.09,0),flowerMat[(i+j)%3]);f.position.set(x+Math.cos(j*2.4)*.16,.55,z+Math.sin(j*2.4)*.16);islandScene.add(f);}}
      }
      const plazaStone=new THREE.Mesh(new THREE.CylinderGeometry(1.7,1.7,.035,32),pavingMat);plazaStone.position.set(plazaCenter.x,.225,plazaCenter.z);plazaStone.receiveShadow=true;islandScene.add(plazaStone);
      // 跑酷塔平台真实高度
      ISLAND_PARKOUR_PADS.forEach((pad, i) => {
        const p = islandCoord(pad.x, pad.y, 0);
        const platform = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.34, 0.14, 16),
          new THREE.MeshStandardMaterial({ color: i === 0 ? 0xffd23f : 0xbcc6cb, roughness: 0.7 })
        );
        platform.position.set(p.x, 0.55 + i * 0.62, p.z);
        platform.castShadow = true;
        islandScene.add(platform);
      });

      // 原始坦克岛保留少量草坪、灌木和树木；第二大岛的广场和派对装饰全部删除。
      const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f8f45, roughness: 1 });
      const bushMat = new THREE.MeshStandardMaterial({ color: 0x2f7339, roughness: 1 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x725239, roughness: 1 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8e45, roughness: .92 });
      [
        [-7.5,-4.5,2.3,1.5],[-5.5,5.8,2.6,1.7],[5.8,-5.5,2.4,1.6],
        [7.2,4.6,2.1,1.5],[-1.6,6.6,2.8,1.5],[2.4,-6.8,2.5,1.4]
      ].forEach(([x,z,w,d])=>{
        const patch=new THREE.Mesh(new THREE.BoxGeometry(w,.05,d),grassMat);
        patch.position.set(x,.24,z);patch.receiveShadow=true;islandScene.add(patch);
      });
      [
        [-8,-1.5],[-7,3.8],[-3.5,-7],[6.8,-2],[7,6],[1.5,7.5]
      ].forEach(([x,z])=>{
        const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,.9,10),trunkMat);
        trunk.position.set(x,.68,z);trunk.castShadow=true;islandScene.add(trunk);
        const crown=new THREE.Mesh(new THREE.SphereGeometry(.55,14,10),leafMat);
        crown.position.set(x,1.35,z);crown.castShadow=true;islandScene.add(crown);
        const bush=new THREE.Mesh(new THREE.SphereGeometry(.28,12,8),bushMat);
        bush.position.set(x+.55,.46,z+.35);bush.castShadow=true;islandScene.add(bush);
      });

      // 坦克大厦附近增加大型迎宾拱门，让楼顶巨型坦克从远处就能看到。
      const towerCenter=islandCoord(250,135,0);
      const gateMat=new THREE.MeshStandardMaterial({color:0x55d0ff,roughness:.45,metalness:.06});
      const gateLeft=new THREE.Mesh(new THREE.CylinderGeometry(.16,.20,3.2,14),gateMat);
      const gateRight=gateLeft.clone();
      gateLeft.position.set(towerCenter.x-1.7,1.85,towerCenter.z+3.0);
      gateRight.position.set(towerCenter.x+1.7,1.85,towerCenter.z+3.0);
      const gateTop=new THREE.Mesh(new THREE.TorusGeometry(1.7,.16,12,36,Math.PI),gateMat);
      gateTop.rotation.z=Math.PI;
      gateTop.position.set(towerCenter.x,3.45,towerCenter.z+3.0);
      islandScene.add(gateLeft,gateRight,gateTop);

      // 游乐岛：已搬到初始岛与迷宫岛之间偏下 + 7个可驾驶游乐设施。
      if (typeof AMUSEMENT_ZONE !== "undefined") {
        const funCenter = islandCoord(AMUSEMENT_ZONE.center.x, AMUSEMENT_ZONE.center.y, 0);
        const funRadius = (AMUSEMENT_ZONE.center.r || 210) / 26;
        const funLand = new THREE.Mesh(
          new THREE.CylinderGeometry(funRadius-.12,funRadius+.18,.46,72),
          new THREE.MeshStandardMaterial({color:0x68b75c,roughness:.96})
        );
        funLand.position.set(funCenter.x,0,funCenter.z);
        funLand.castShadow=true; funLand.receiveShadow=true; islandScene.add(funLand);

        const funBeach = new THREE.Mesh(
          new THREE.TorusGeometry(funRadius+.05,.38,10,72),
          new THREE.MeshStandardMaterial({color:0xe5cd82,roughness:1})
        );
        funBeach.rotation.x=Math.PI/2;
        funBeach.position.set(funCenter.x,.18,funCenter.z);
        islandScene.add(funBeach);

        const funRoad = new THREE.Mesh(
          new THREE.BoxGeometry(7.0,.08,2.0),
          new THREE.MeshStandardMaterial({color:0xe0c78f,roughness:.9})
        );
        const funEntrance = islandCoord(AMUSEMENT_ZONE.center.x-70,AMUSEMENT_ZONE.center.y-120,0);
        funRoad.position.set(funEntrance.x,.28,funEntrance.z);
        funRoad.rotation.y=-.33;
        islandScene.add(funRoad);

        // 入口大牌“游乐园游乐区”。
        const signCanvas=document.createElement("canvas");
        signCanvas.width=512;signCanvas.height=128;
        const signCtx=signCanvas.getContext("2d");
        signCtx.fillStyle="#f6c84f";signCtx.fillRect(0,0,512,128);
        signCtx.strokeStyle="#ffffff";signCtx.lineWidth=12;signCtx.strokeRect(7,7,498,114);
        signCtx.fillStyle="#24303a";signCtx.font="bold 56px Microsoft YaHei,sans-serif";
        signCtx.textAlign="center";signCtx.textBaseline="middle";
        signCtx.fillText("游乐园游乐区",256,66);
        const signTexture=new THREE.CanvasTexture(signCanvas);
        signTexture.colorSpace=THREE.SRGBColorSpace;
        const signMat=new THREE.MeshBasicMaterial({map:signTexture,side:THREE.DoubleSide});
        const gatePos=islandCoord(AMUSEMENT_ZONE.center.x-60,AMUSEMENT_ZONE.center.y-138,0);
        const sign=new THREE.Mesh(new THREE.PlaneGeometry(4.6,1.15),signMat);
        sign.position.set(gatePos.x,3.15,gatePos.z);
        islandScene.add(sign);
        const gatePoleMat=new THREE.MeshStandardMaterial({color:0x52cbe8,roughness:.45});
        [-1.95,1.95].forEach(dx=>{
          const pole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,3.8,14),gatePoleMat);
          pole.position.set(gatePos.x+dx,1.9,gatePos.z);
          islandScene.add(pole);
        });

        const rideColor={
          slide:0xff7996,swing:0x62d6ff,trampoline:0x9b79ff,spinner:0xffd65e,
          seesaw:0x72df8b,rainbow:0xff8bcf,moving:0x60d0da,maze:0xf0a35d
        };
        const posOf=(id)=>{
          const r=AMUSEMENT_ZONE.rides.find(x=>x.id===id);
          return r ? islandCoord(r.x,r.y,0) : new THREE.Vector3();
        };

        // 1 大型滑梯
        {
          const p=posOf("slide");
          const g=new THREE.Group(); g.position.copy(p);
          const tower=new THREE.Mesh(new THREE.CylinderGeometry(.65,.78,2.8,20),new THREE.MeshStandardMaterial({color:0x63d6ff,roughness:.55}));
          tower.position.set(-1.0,1.55,0);g.add(tower);
          const ramp=new THREE.Mesh(new THREE.BoxGeometry(4.0,.22,1.0),new THREE.MeshStandardMaterial({color:rideColor.slide,roughness:.55}));
          ramp.position.set(.65,1.45,0);ramp.rotation.z=-.42;g.add(ramp);
          const landing=new THREE.Mesh(new THREE.CylinderGeometry(.9,1.0,.18,24),new THREE.MeshStandardMaterial({color:0xffd65e,roughness:.55}));
          landing.position.set(2.4,.35,0);g.add(landing);
          g.userData.amusementRide="slide";setMeshShadow(g);islandScene.add(g);
        }

        // 2 坦克秋千
        {
          const p=posOf("swing");
          const g=new THREE.Group();g.position.copy(p);g.userData.amusementRide="swing";
          const mat=new THREE.MeshStandardMaterial({color:rideColor.swing,roughness:.52});
          [-1.1,1.1].forEach(x=>{
            const leg=new THREE.Mesh(new THREE.CylinderGeometry(.09,.13,3.0,12),mat);
            leg.position.set(x,1.55,0);g.add(leg);
          });
          const top=new THREE.Mesh(new THREE.BoxGeometry(2.5,.16,.16),mat);top.position.y=3.0;g.add(top);
          const seat=new THREE.Mesh(new THREE.BoxGeometry(1.25,.18,.95),new THREE.MeshStandardMaterial({color:0xffd65e,roughness:.6}));
          seat.position.y=.75;g.add(seat);
          [-.45,.45].forEach(x=>{
            const rope=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,2.1,8),new THREE.MeshStandardMaterial({color:0xf4f0e5}));
            rope.position.set(x,1.8,0);g.add(rope);
          });
          setMeshShadow(g);islandScene.add(g);
        }

        // 3 蹦床区
        {
          const p=posOf("trampoline");
          const g=new THREE.Group();g.position.copy(p);g.userData.amusementRide="trampoline";
          [[0,0],[-1.1,.65],[1.1,.65],[-1.0,-.75],[1.0,-.75]].forEach((q,i)=>{
            const pad=new THREE.Mesh(new THREE.CylinderGeometry(.65,.72,.18,28),new THREE.MeshStandardMaterial({color:[0x9b79ff,0xff7996,0x62d6ff,0xffd65e,0x72df8b][i],roughness:.45}));
            pad.position.set(q[0],.3,q[1]);g.add(pad);
          });
          setMeshShadow(g);islandScene.add(g);
        }

        // 4 旋转娱乐盘
        {
          const p=posOf("spinner");
          const g=new THREE.Group();g.position.copy(p);g.userData.amusementRide="spinner";
          const disc=new THREE.Mesh(new THREE.CylinderGeometry(1.75,1.85,.24,40),new THREE.MeshStandardMaterial({color:rideColor.spinner,roughness:.5}));
          disc.position.y=.32;g.add(disc);
          const hub=new THREE.Mesh(new THREE.CylinderGeometry(.35,.45,.7,20),new THREE.MeshStandardMaterial({color:0xff7f9a,roughness:.5}));
          hub.position.y=.75;g.add(hub);
          setMeshShadow(g);islandScene.add(g);
        }

        // 5 跷跷板
        {
          const p=posOf("seesaw");
          const g=new THREE.Group();g.position.copy(p);g.userData.amusementRide="seesaw";
          const pivot=new THREE.Mesh(new THREE.CylinderGeometry(.28,.5,.75,18),new THREE.MeshStandardMaterial({color:0x7b8cff,roughness:.58}));
          pivot.position.y=.55;g.add(pivot);
          const board=new THREE.Mesh(new THREE.BoxGeometry(3.5,.22,.82),new THREE.MeshStandardMaterial({color:rideColor.seesaw,roughness:.55}));
          board.position.y=1.05;board.rotation.z=.12;g.add(board);
          setMeshShadow(g);islandScene.add(g);
        }

        // 6 彩虹跳台
        {
          const pads=[[648,565],[665,548],[683,533],[702,520],[720,507],[738,493]];
          const colors=[0xff6f86,0xffa84d,0xffe05b,0x6edb8a,0x61cfff,0x9a78ff];
          pads.forEach((q,i)=>{
            const p=islandCoord(q[0],q[1],0);
            const pad=new THREE.Mesh(new THREE.CylinderGeometry(.48,.55,.18,24),new THREE.MeshStandardMaterial({color:colors[i],roughness:.52}));
            pad.position.set(p.x,.32+i*.12,p.z);pad.userData.amusementRide="rainbow";islandScene.add(pad);
          });
        }

        // 7 移动平台区
        {
          const p=posOf("moving");
          const g=new THREE.Group();g.position.copy(p);g.userData.amusementRide="moving";
          const rail=new THREE.Mesh(new THREE.BoxGeometry(4.8,.10,.18),new THREE.MeshStandardMaterial({color:0xdbe7ea,roughness:.6}));
          rail.position.y=.3;g.add(rail);
          const platform=new THREE.Mesh(new THREE.BoxGeometry(1.8,.22,1.15),new THREE.MeshStandardMaterial({color:rideColor.moving,roughness:.5}));
          platform.position.y=.48;platform.userData.movingPlatform=true;g.add(platform);
          setMeshShadow(g);islandScene.add(g);
        }

        // 8 小型迷宫
        if (Array.isArray(AMUSEMENT_ZONE.mazeWalls)) {
          const wallMat=new THREE.MeshStandardMaterial({color:0x7b5942,roughness:.82});
          AMUSEMENT_ZONE.mazeWalls.forEach(w=>{
            const center=islandCoord(w.x+w.w/2,w.y+w.h/2,0);
            const wall=new THREE.Mesh(new THREE.BoxGeometry(w.w/26,.85,w.h/26),wallMat);
            wall.position.set(center.x,.68,center.z);wall.userData.amusementRide="maze";setMeshShadow(wall);islandScene.add(wall);
          });
          const goal=islandCoord(1168,728,0);
          const chest=new THREE.Mesh(new THREE.BoxGeometry(.65,.5,.55),new THREE.MeshStandardMaterial({color:0xffd65e,metalness:.08,roughness:.55}));
          chest.position.set(goal.x,.55,goal.z);islandScene.add(chest);
        }
      }

      // 超巨型剧情迷宫区：独立大平台、跳台、高墙、剧情节点和出口门。
      {
        const mazeCfg = globalThis.GIANT_STORY_MAZE;
        if (mazeCfg) {
          const b = mazeCfg.bounds;
          const cx = (b.x1 + b.x2) / 2;
          const cy = (b.y1 + b.y2) / 2;
          const center = islandCoord(cx, cy, 0);

          const beach = new THREE.Mesh(
            new THREE.BoxGeometry((b.x2-b.x1)/26 + 1.1, .34, (b.y2-b.y1)/26 + 1.1),
            new THREE.MeshStandardMaterial({color:0xe5cd82,roughness:1})
          );
          beach.position.set(center.x,.02,center.z);
          beach.receiveShadow=true;
          islandScene.add(beach);

          const platform = new THREE.Mesh(
            new THREE.BoxGeometry((b.x2-b.x1)/26, .42, (b.y2-b.y1)/26),
            new THREE.MeshStandardMaterial({color:0x557f49,roughness:.95})
          );
          platform.position.set(center.x,.18,center.z);
          platform.castShadow=true; platform.receiveShadow=true;
          islandScene.add(platform);

          // 跨海跳台。
          (mazeCfg.jumpPads||[]).forEach((q,i)=>{
            const p=islandCoord(q.x,q.y,0);
            const pad=new THREE.Mesh(
              new THREE.CylinderGeometry(.7,.78,.22,24),
              new THREE.MeshStandardMaterial({color:i===0?0xffd65e:0x61cfff,roughness:.48})
            );
            pad.position.set(p.x,.34,p.z);
            pad.castShadow=true;islandScene.add(pad);
          });

          // 入口招牌。
          const signCanvas=document.createElement("canvas");
          signCanvas.width=512;signCanvas.height=128;
          const sctx=signCanvas.getContext("2d");
          sctx.fillStyle="#f6c84f";sctx.fillRect(0,0,512,128);
          sctx.strokeStyle="#fff";sctx.lineWidth=10;sctx.strokeRect(6,6,500,116);
          sctx.fillStyle="#25313a";sctx.font="bold 52px Microsoft YaHei,sans-serif";
          sctx.textAlign="center";sctx.textBaseline="middle";sctx.fillText("巨型剧情迷宫",256,66);
          const st=new THREE.CanvasTexture(signCanvas);st.colorSpace=THREE.SRGBColorSpace;
          const sp=islandCoord(mazeCfg.entrance.x+33,mazeCfg.entrance.y-72,0);
          const sign=new THREE.Mesh(new THREE.PlaneGeometry(4.5,1.1),new THREE.MeshBasicMaterial({map:st}));
          sign.position.set(sp.x,3.2,sp.z);islandScene.add(sign);
          const poleMat=new THREE.MeshStandardMaterial({color:0x55d6ef,roughness:.45});
          [-1.85,1.85].forEach(dx=>{
            const pole=new THREE.Mesh(new THREE.CylinderGeometry(.11,.15,3.7,12),poleMat);
            pole.position.set(sp.x+dx,1.85,sp.z);islandScene.add(pole);
          });

          // 迷宫高墙。
          const wallMat=new THREE.MeshStandardMaterial({color:0x3f4c52,roughness:.78,metalness:.08});
          (mazeCfg.walls||[]).forEach(w=>{
            const p=islandCoord(w.x+w.w/2,w.y+w.h/2,0);
            const wall=new THREE.Mesh(new THREE.BoxGeometry(w.w/26,1.75,w.h/26),wallMat);
            wall.position.set(p.x,1.1,p.z);
            wall.castShadow=true;wall.receiveShadow=true;
            wall.userData.giantMazeWall=true;
            islandScene.add(wall);
          });

          // 跳跃断层。
          const pitMat=new THREE.MeshStandardMaterial({color:0x101820,emissive:0x062030,emissiveIntensity:.45,roughness:.65});
          (mazeCfg.pits||[]).forEach(q=>{
            const p=islandCoord(q.x+q.w/2,q.y+q.h/2,0);
            const pit=new THREE.Mesh(new THREE.BoxGeometry(q.w/26,.05,q.h/26),pitMat);
            pit.position.set(p.x,.42,p.z);
            islandScene.add(pit);
          });

          // 三个剧情信标。
          (mazeCfg.storyNodes||[]).forEach((n,i)=>{
            const p=islandCoord(n.x,n.y,0);
            const beacon=new THREE.Group();
            beacon.position.set(p.x,.42,p.z);
            beacon.userData.giantMazeNode=i;
            const base=new THREE.Mesh(new THREE.CylinderGeometry(.5,.58,.18,24),
              new THREE.MeshStandardMaterial({color:0x6f7b84,roughness:.55}));
            base.position.y=.1;beacon.add(base);
            const orb=new THREE.Mesh(new THREE.SphereGeometry(.28,18,12),
              new THREE.MeshStandardMaterial({color:0xffd65e,emissive:0x6e5000,emissiveIntensity:.75}));
            orb.position.y=.78;beacon.add(orb);
            islandScene.add(beacon);
          });

          // 出口门。
          const ep=islandCoord(mazeCfg.exit.x,mazeCfg.exit.y,0);
          const exitGroup=new THREE.Group();
          exitGroup.position.set(ep.x,.4,ep.z);
          exitGroup.userData.giantMazeExit=true;
          const exitMat=new THREE.MeshStandardMaterial({color:0x68727a,emissive:0x101820,emissiveIntensity:.25,roughness:.45});
          [-.75,.75].forEach(x=>{
            const pole=new THREE.Mesh(new THREE.BoxGeometry(.22,2.8,.22),exitMat);
            pole.position.set(x,1.4,0);exitGroup.add(pole);
          });
          const top=new THREE.Mesh(new THREE.BoxGeometry(1.72,.25,.25),exitMat);
          top.position.set(0,2.72,0);exitGroup.add(top);
          const portal=new THREE.Mesh(new THREE.PlaneGeometry(1.3,2.15),
            new THREE.MeshBasicMaterial({color:0x66e28a,transparent:true,opacity:.22,side:THREE.DoubleSide}));
          portal.position.set(0,1.4,.03);exitGroup.add(portal);
          islandScene.add(exitGroup);
        }
      }

      islandStaticBuilt = true;
    }

    return true;
  }

  function ensureEmoteSprite() {
    if (islandEmoteSprite) return islandEmoteSprite;
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    islandEmoteSprite = new THREE.Sprite(material);
    islandEmoteSprite.scale.set(1.4, 1.4, 1.4);
    islandEmoteSprite.visible = false;
    islandEmoteTexture = { canvas, texture };
    islandScene.add(islandEmoteSprite);
    return islandEmoteSprite;
  }

  function updateIslandSocial3D(s) {
    const social = window.islandSocialState || {};
    const now = performance.now();

    // 表情：人和坦克都可用，始终显示在当前控制对象头顶。
    const sprite = ensureEmoteSprite();
    if (social.emote && social.emoteUntil > now) {
      const ctx2 = islandEmoteTexture.canvas.getContext("2d");
      ctx2.clearRect(0,0,128,128);
      ctx2.font = "86px sans-serif";
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.fillText(social.emote,64,66);
      islandEmoteTexture.texture.needsUpdate = true;

      if (s.mounted) {
        const p = islandCoord(s.player.x, s.player.y, 0);
        sprite.position.set(p.x, 2.05 + (s.player.z || 0)/24, p.z);
      } else {
        const p = islandCoord(s.human.x, s.human.y, 0);
        sprite.position.set(p.x, 1.72 + (s.human.z || 0)/24, p.z);
      }
      sprite.visible = true;
    } else {
      sprite.visible = false;
    }

    // 动作只作用于下车人物。
    if (islandHumanMesh) {
      islandHumanMesh.rotation.set(0,0,0);
      islandHumanMesh.scale.set(1,1,1);
      if (!s.mounted && social.action && social.actionUntil > now) {
        const t = now / 250;
        if (social.action === "挥手") {
          islandHumanMesh.rotation.z = Math.sin(t*2) * 0.18;
        } else if (social.action === "跳舞") {
          islandHumanMesh.rotation.y = Math.sin(t) * 0.75;
          islandHumanMesh.position.y += Math.abs(Math.sin(t*2))*0.12;
        } else if (social.action === "敬礼") {
          islandHumanMesh.rotation.z = -0.12;
          islandHumanMesh.rotation.x = 0.06;
        } else if (social.action === "鼓掌") {
          const s2 = 1 + Math.abs(Math.sin(t*3))*0.05;
          islandHumanMesh.scale.set(s2,1,s2);
        } else if (social.action === "坐下") {
          islandHumanMesh.scale.y = 0.72;
          islandHumanMesh.position.y -= 0.12;
        }
      }
    }
  }

  const remoteIslandMeshes=new Map();
  let remoteClickBound=false;
  function syncRemoteIslandPlayers(){
    const people=globalThis.onlineIslandPeople?.()||[],live=new Set();
    for(const p of people){live.add(p.id);let mesh=remoteIslandMeshes.get(p.id);if(!mesh){mesh=makeTankMesh("#58a9ec",0.82);mesh.userData.remotePlayerId=p.id;islandScene.add(mesh);remoteIslandMeshes.set(p.id,mesh);}const pos=islandCoord(p.x,p.y,0);mesh.position.set(pos.x,.22,pos.z);}
    for(const [id,mesh] of remoteIslandMeshes)if(!live.has(id)){islandScene.remove(mesh);mesh.traverse(o=>{o.geometry?.dispose();if(o.material&&!Array.isArray(o.material))o.material.dispose();});remoteIslandMeshes.delete(id);}
    if(!remoteClickBound&&islandRenderer){remoteClickBound=true;const el=islandRenderer.domElement;let down=null;el.addEventListener("pointerdown",e=>{down={x:e.clientX,y:e.clientY};});el.addEventListener("pointerup",e=>{if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>9)return;const r=el.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),islandCameraSetup.camera);const hits=ray.intersectObjects([...remoteIslandMeshes.values()],true);for(const h of hits){let o=h.object;while(o&&!o.userData?.remotePlayerId)o=o.parent;if(o){globalThis.showIslandPlayerCard?.(o.userData.remotePlayerId);break;}}});}
  }
  function syncIsland3D() {
    if (!islandWorldActive || !islandWorldState) return;
    if (!ensureIsland3D()) return;

    syncRemoteIslandPlayers();
    const s = islandWorldState;
    const tankColor = typeof activeIslandSkin === "function" && activeIslandSkin()
      ? activeIslandSkin().color
      : (PLAYER_TANK_CLASSES[islandWorldTankType]?.color || "#ffd23f");

    if (!islandTankMesh) {
      islandTankMesh = makeTankMesh(tankColor, 0.82,islandWorldTankType);
      islandScene.add(islandTankMesh);
    }
    islandTankMesh.children.forEach((child, idx) => {
      if (idx === 0 && child.material?.color) child.material.color.set(tankColor);
    });

    const tp = islandCoord(s.player.x, s.player.y, 0);
    islandTankMesh.position.set(tp.x, 0.22 + (s.player.z || 0) / 24, tp.z);
    const dirX = s.tankDirX || 0;
    const dirY = s.tankDirY || -1;
    islandTankMesh.rotation.y = Math.atan2(-dirX, -dirY);

    if (!s.mounted) {
      if (!islandHumanMesh) {
        const clothes = typeof activeIslandClothes === "function" ? activeIslandClothes() : { color: "#56c271" };
        islandHumanMesh = makeHumanMesh(clothes.color);
        islandScene.add(islandHumanMesh);
      }
      const hp = islandCoord(s.human.x, s.human.y, 0);
      islandHumanMesh.position.set(hp.x, 0.22 + (s.human.z || 0) / 24, hp.z);
      islandHumanMesh.visible = true;
    } else if (islandHumanMesh) {
      islandHumanMesh.visible = false;
    }

    const pet = typeof activeIslandPet === "function" ? activeIslandPet() : null;
    if (pet) {
      if (!islandPetMesh || islandPetId !== pet.id) {
        if (islandPetMesh) islandScene.remove(islandPetMesh);
        islandPetMesh = makeIslandPetMesh(pet);
        islandPetId = pet.id;
        islandScene.add(islandPetMesh);
      }
      const mover = s.mounted ? s.player : s.human;
      const follow = islandCoord(mover.x - 12, mover.y + 12, 0);
      islandPetMesh.position.set(follow.x, .25 + (mover.z||0)/24 + Math.abs(Math.sin(performance.now()/260))*.12, follow.z);
      islandPetMesh.rotation.y = performance.now()/900;
      islandPetMesh.visible = true;
    } else if (islandPetMesh) {
      islandPetMesh.visible = false;
    }

    const live = new Set();
    for (const b of s.islandBullets || []) {
      live.add(b);
      let mesh = islandBulletMeshes.get(b);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0xffe36b, emissive: 0x6a4f00, emissiveIntensity: 0.9 })
        );
        islandBulletMeshes.set(b, mesh);
        islandScene.add(mesh);
      }
      const p = islandCoord(b.x, b.y);
      mesh.position.set(p.x, 0.65, p.z);
    }
    for (const [b, mesh] of islandBulletMeshes) {
      if (!live.has(b)) {
        islandScene.remove(mesh);
        islandBulletMeshes.delete(b);
      }
    }

    updateIslandSocial3D(s);
  }

  function resizeRenderer(renderer, camera, host) {
    if (!renderer || !camera || !host) return;
    applyQuality(renderer,renderer===mainRenderer?mainScene:islandScene);
    const rect = host.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  function updateVisibility() {
    // 主战场始终由WebGL呈现，菜单overlay仍在最上层。
    gameCanvas2D.classList.add("real3d-source-hidden");
    mainHost.classList.toggle("real3d-hidden", !!islandWorldActive);

    const islandCanvas = document.getElementById("island-world-canvas");
    if (islandCanvas && islandWorldActive) {
      islandCanvas.classList.add("real3d-source-hidden");
      ensureIsland3D();
      islandHost?.classList.remove("real3d-hidden");
    } else {
      islandHost?.classList.add("real3d-hidden");
    }
  }

  function render3DLoop() {
    updateVisibility();

    if (!islandWorldActive) {
      buildMainStaticScene();
      syncMainDynamics();
      resizeRenderer(mainRenderer, mainCameraSetup.camera, mainHost);
      if (player && player.alive && playerMesh) {
        followCameraWithTarget(mainCameraSetup, mainFollowTarget, mainFollowPrev, 0.18);
      }
      mainCameraSetup.controls.update();
      mainRenderer.render(mainScene, mainCameraSetup.camera);
    } else if (ensureIsland3D()) {
      syncIsland3D();
      resizeRenderer(islandRenderer, islandCameraSetup.camera, islandHost);
      if (islandWorldState) {
        const s = islandWorldState;
        const mover = s.mounted ? s.player : s.human;
        if (mover) {
          const followPos = islandCoord(mover.x, mover.y, 0);
          followPos.y = s.mounted ? 0.95 + (mover.z || 0) / 24 : 1.15 + (mover.z || 0) / 24;
          followCameraWithTarget(
            islandCameraSetup,
            followPos,
            islandCameraSetup.followPrev || (islandCameraSetup.followPrev = followPos.clone()),
            0.16
          );
        }
      }
      islandCameraSetup.controls.update();

      // 摩天轮真正3D旋转
      const wheel = islandScene.children.find((o) => o.userData?.buildingId === "wheel");
      if(wheel?.userData.rotor){const rotor=wheel.userData.rotor;rotor.rotation.z+=.006;for(const c of rotor.children)if(c.userData.cabin)c.rotation.z=-rotor.rotation.z;
        if(!wheel.userData.rider){const cabin=rotor.children.find(c=>c.userData.cabin);if(cabin){const rider=makeHumanMesh("#68b9ee");rider.scale.setScalar(.27);rider.position.y=-.15;cabin.add(rider);wheel.userData.rider=rider;}}
        if(wheel.userData.rider)wheel.userData.rider.visible=globalThis.islandWheelRideUntil>performance.now();
        if(globalThis.islandWheelRideUntil>performance.now()){const a=rotor.rotation.z;const p=new THREE.Vector3(-Math.sin(a)*1.15,1.65+Math.cos(a)*1.15,0);wheel.localToWorld(p);islandCameraSetup.controls.target.copy(p);islandCameraSetup.camera.position.set(p.x+3,p.y+1.4,p.z+4);}
      }
      if(islandFountain){const t=performance.now()/1000;for(const d of islandFountain.userData.drops){const phase=(t*(globalThis.islandFountainUntil>performance.now()?1.8:1)+d.userData.phase)%1;d.position.y=.25+Math.sin(phase*Math.PI)*1.3;d.position.x=Math.cos(d.userData.angle)*phase*.75;d.position.z=Math.sin(d.userData.angle)*phase*.75;}}

      // 游乐园动态设施。
      const funState=islandWorldState?.amusement;
      const spinner=islandScene.children.find(o=>o.userData?.amusementRide==="spinner");
      if(spinner)spinner.rotation.y+=0.018;
      const swing=islandScene.children.find(o=>o.userData?.amusementRide==="swing");
      if(swing)swing.rotation.x=Math.sin(performance.now()/430)*0.08;
      const movingRide=islandScene.children.find(o=>o.userData?.amusementRide==="moving");
      const movingPlatform=movingRide?.children?.find(o=>o.userData?.movingPlatform);
      if(movingPlatform)movingPlatform.position.x=Math.sin((funState?.phase||performance.now()/1000)*1.5)*1.62;
      const seesaw=islandScene.children.find(o=>o.userData?.amusementRide==="seesaw");
      if(seesaw)seesaw.rotation.z=Math.sin(performance.now()/520)*0.07;

      // 剧情迷宫信标和出口随进度变化。
      const mazeStage=islandWorldState?.giantMaze?.stage||0;
      islandScene.children.forEach(o=>{
        if(Number.isInteger(o.userData?.giantMazeNode)){
          const idx=o.userData.giantMazeNode;
          const orb=o.children?.[1];
          if(orb?.material?.color){
            orb.material.color.setHex(idx<mazeStage?0x68e58a:(idx===mazeStage?0xffd65e:0x78838b));
            orb.rotation.y+=0.025;
          }
        }
      });
      const mazeExit=islandScene.children.find(o=>o.userData?.giantMazeExit);
      if(mazeExit){
        const unlocked=mazeStage>=3;
        mazeExit.children?.forEach(ch=>{
          if(ch.material?.color && !ch.material.transparent) ch.material.color.setHex(unlocked?0x66e28a:0x68727a);
        });
      }

      islandRenderer.render(islandScene, islandCameraSetup.camera);
    }

    requestAnimationFrame(render3DLoop);
  }

  window.addEventListener("keydown", (e) => {
    if (e.code !== "KeyC" || e.repeat) return;
    if (islandWorldActive && islandCameraSetup) {
      const s = islandWorldState;
      const mover = s ? (s.mounted ? s.player : s.human) : null;
      if (mover) {
        const p = islandCoord(mover.x, mover.y, 0);
        p.y = s.mounted ? 0.95 : 1.15;
        islandCameraSetup.controls.target.copy(p);
        islandCameraSetup.camera.position.set(p.x + 4.4, p.y + 4.6, p.z + 5.6);
        islandCameraSetup.followPrev = p.clone();
        islandCameraSetup.controls.update();
      } else {
        islandCameraSetup.reset();
      }
    } else if (player && player.alive && playerMesh) {
      const p = playerMesh.position.clone();
      p.y += player.isFlying ? 0.8 : 0.7;
      mainCameraSetup.controls.target.copy(p);
      mainCameraSetup.camera.position.set(p.x + 4.0, p.y + 4.3, p.z + 5.2);
      mainFollowPrev.copy(p);
      mainCameraSetup.controls.update();
    } else {
      mainCameraSetup.reset();
    }
  }, true);

  // 阻止右键菜单，右键拖动专门用于相机平移。
  [mainRenderer.domElement].forEach((el) => {
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  });

  // 岛屿渲染器可能稍后才创建。
  document.addEventListener("contextmenu", (e) => {
    if (e.target?.classList?.contains("real3d-canvas")) e.preventDefault();
  });

  requestAnimationFrame(render3DLoop);
})();
