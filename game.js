import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const socket = io();
const menu = document.getElementById("menu");
const hud = document.getElementById("hud");
const msg = document.getElementById("message");
const loading = document.getElementById("loading");
const codeLabel = document.getElementById("codeLabel");
const playersList = document.getElementById("playersList");
const notice = document.getElementById("notice");
let scene, camera, renderer, clock, myId, roomCode;
let myPlayer, players = new Map(), crystals = new Map();
let moveX = 0, moveZ = 0, yaw = 0, lastSend = 0, collected = 0;
const keys = {};
const playerName = () => document.getElementById("playerName").value.trim() || "مغامر";

document.getElementById("createBtn").onclick = () => {
  msg.textContent = "جارٍ إنشاء الغرفة...";
  socket.emit("createRoom", {name: playerName()});
};
document.getElementById("joinBtn").onclick = () => {
  const code = document.getElementById("roomCode").value.trim().toUpperCase();
  if (!code) { msg.textContent = "اكتب رمز الغرفة أولاً."; return; }
  msg.textContent = "جارٍ الدخول...";
  socket.emit("joinRoom", {code, name: playerName()});
};
document.getElementById("copyBtn").onclick = async () => {
  try { await navigator.clipboard.writeText(roomCode); notice.textContent = "تم نسخ الرمز!"; }
  catch { notice.textContent = "رمز الغرفة: " + roomCode; }
  setTimeout(() => notice.textContent = "", 2500);
};
document.getElementById("leaveBtn").onclick = () => location.reload();
socket.on("joinError", text => msg.textContent = text);
socket.on("joined", data => {
  myId = socket.id; roomCode = data.code;
  menu.classList.add("hidden"); hud.classList.remove("hidden");
  loading.classList.remove("hidden");
  codeLabel.textContent = roomCode;
  initWorld(data);
});
socket.on("playerJoined", p => {
  addPlayer(p);
  showNotice(`${p.name} انضم إلى المغامرة`);
});
socket.on("playerLeft", p => {
  removePlayer(p.id);
  showNotice(`${p.name} غادر اللعبة`);
});
socket.on("playerMoved", p => {
  const obj = players.get(p.id);
  if (obj) { obj.target.set(p.x, 0, p.z); obj.mesh.rotation.y = p.yaw; }
});
socket.on("crystalCollected", data => {
  const c = crystals.get(data.id);
  if (c) { scene.remove(c); crystals.delete(data.id); }
  collected++;
  showNotice(`${data.by} جمع بلورة! (${collected}/8)`);
  if (collected >= 8) showNotice("🏆 أحسنتم! جمعتم كل البلورات!");
});
function showNotice(t) { notice.textContent = t; setTimeout(() => { if (notice.textContent === t) notice.textContent = ""; }, 2600); }

function initWorld(data) {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8ed7e8);
  scene.fog = new THREE.Fog(0x8ed7e8, 24, 65);
  camera = new THREE.PerspectiveCamera(65, innerWidth/innerHeight, 0.1, 100);
  renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  document.body.appendChild(renderer.domElement);
  clock = new THREE.Clock();

  scene.add(new THREE.HemisphereLight(0xc8efff, 0x466044, 2));
  const sun = new THREE.DirectionalLight(0xfff0cf, 2.2);
  sun.position.set(-10, 22, 12); sun.castShadow = true; scene.add(sun);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(22, 64), new THREE.MeshStandardMaterial({color:0x55ad68, roughness:1}));
  ground.rotation.x = -Math.PI/2; ground.position.y = -0.12; ground.receiveShadow = true; scene.add(ground);
  const sand = new THREE.Mesh(new THREE.CircleGeometry(24, 64), new THREE.MeshStandardMaterial({color:0xe5cf8b}));
  sand.rotation.x=-Math.PI/2; sand.position.y=-0.22; scene.add(sand);
  const water = new THREE.Mesh(new THREE.CircleGeometry(80, 64), new THREE.MeshStandardMaterial({color:0x239fca, roughness:.3}));
  water.rotation.x=-Math.PI/2; water.position.y=-0.45; scene.add(water);

  // Hills and palm-like trees make a small explorable island.
  for(let i=0;i<9;i++){
    const a=i*Math.PI*2/9, r=13+(i%3);
    const hill=new THREE.Mesh(new THREE.ConeGeometry(3.2,5.5,7),new THREE.MeshStandardMaterial({color:i%2?0x4b9259:0x628d50}));
    hill.position.set(Math.cos(a)*r,2.4,Math.sin(a)*r); hill.castShadow=true; scene.add(hill);
  }
  for(let i=0;i<22;i++){
    const a=i*2.399, r=5+(i%5)*2.5, x=Math.cos(a)*r, z=Math.sin(a)*r;
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.28,2.2,7),new THREE.MeshStandardMaterial({color:0x8c6039}));
    trunk.position.set(x,1,z); trunk.castShadow=true; scene.add(trunk);
    const leaves=new THREE.Mesh(new THREE.SphereGeometry(1.15,8,7),new THREE.MeshStandardMaterial({color:0x237b4b}));
    leaves.scale.set(1.35,.7,1.2); leaves.position.set(x,2.4,z); leaves.castShadow=true; scene.add(leaves);
  }
  // Ancient stone ruin in the center.
  const stoneMat=new THREE.MeshStandardMaterial({color:0x9b9a83});
  for(let i=0;i<4;i++){
    const pillar=new THREE.Mesh(new THREE.BoxGeometry(.7,3,.7),stoneMat);
    const a=i*Math.PI/2; pillar.position.set(Math.cos(a)*2,1.5,Math.sin(a)*2); scene.add(pillar);
  }
  const lintel=new THREE.Mesh(new THREE.BoxGeometry(5,.55,.8),stoneMat);
  lintel.position.y=3.1; scene.add(lintel);

  data.crystals.forEach(c => { if(!c.taken) addCrystal(c); });
  data.players.forEach(p => addPlayer(p));
  myPlayer=players.get(myId);
  loading.classList.add("hidden");
  updatePlayersList();
  bindControls();
  addEventListener("resize", onResize);
  animate();
}
function addCrystal(c){
  const g=new THREE.Group();
  const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.65),new THREE.MeshStandardMaterial({color:0x55f2ff,emissive:0x087d9a,emissiveIntensity:1.4,metalness:.25,roughness:.2}));
  gem.position.y=.9; gem.castShadow=true; g.add(gem);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.85,.06,8,24),new THREE.MeshStandardMaterial({color:0xb9ffff,emissive:0x258caa}));
  ring.rotation.x=Math.PI/2; ring.position.y=.15; g.add(ring);
  g.position.set(c.x,0,c.z); scene.add(g); crystals.set(c.id,g);
}
function makeAvatar(p){
  const group=new THREE.Group();
  const mat=new THREE.MeshStandardMaterial({color:p.color});
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.42,.85,4,8),mat); body.position.y=1; body.castShadow=true; group.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.28,12,10),new THREE.MeshStandardMaterial({color:0xffd7b0}));
  head.position.y=1.78; group.add(head);
  const marker=new THREE.Mesh(new THREE.ConeGeometry(.16,.3,8),new THREE.MeshStandardMaterial({color:0xffffff}));
  marker.position.set(0,2.2,0); group.add(marker);
  const labelCanvas=document.createElement("canvas"); labelCanvas.width=256; labelCanvas.height=64;
  const ctx=labelCanvas.getContext("2d"); ctx.fillStyle="#102b3ecc"; ctx.fillRect(0,0,256,64);
  ctx.fillStyle="#fff"; ctx.font="bold 28px Arial"; ctx.textAlign="center"; ctx.fillText(p.name,128,42);
  const tex=new THREE.CanvasTexture(labelCanvas);
  const label=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true}));
  label.scale.set(2.2,.55,1); label.position.y=2.65; group.add(label);
  group.position.set(p.x,0,p.z); group.rotation.y=p.yaw||0; scene.add(group);
  return group;
}
function addPlayer(p){
  if(players.has(p.id)) return;
  const mesh=makeAvatar(p);
  players.set(p.id,{mesh,target:new THREE.Vector3(p.x,0,p.z),data:p});
  updatePlayersList();
}
function removePlayer(id){
  const p=players.get(id); if(p){scene.remove(p.mesh);players.delete(id);updatePlayersList();}
}
function updatePlayersList(){
  if(!playersList) return;
  playersList.innerHTML="<b>اللاعبون</b><br>"+[...players.values()].map(p=>"• "+p.data.name).join("<br>");
}
function bindControls(){
  addEventListener("keydown",e=>keys[e.key.toLowerCase()]=true);
  addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);
  const joy=document.getElementById("joystick"), stick=document.getElementById("stick");
  let active=false;
  function setJoy(e){
    const r=joy.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2;
    const dx=e.clientX-cx, dy=e.clientY-cy, max=39, len=Math.hypot(dx,dy)||1;
    const scale=Math.min(1,max/len);
    stick.style.left=(r.width/2-24+dx*scale)+"px";
    stick.style.top=(r.height/2-24+dy*scale)+"px";
    moveX=dx/ max*scale; moveZ=dy/max*scale;
  }
  joy.addEventListener("pointerdown",e=>{active=true;joy.setPointerCapture(e.pointerId);setJoy(e);});
  joy.addEventListener("pointermove",e=>{if(active)setJoy(e);});
  const reset=()=>{active=false;moveX=0;moveZ=0;stick.style.left="33px";stick.style.top="33px";};
  joy.addEventListener("pointerup",reset);joy.addEventListener("pointercancel",reset);
}
function onResize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.05);
  if(myPlayer){
    let x=moveX, z=moveZ;
    if(keys["w"]||keys["arrowup"])z-=1;
    if(keys["s"]||keys["arrowdown"])z+=1;
    if(keys["a"]||keys["arrowleft"])x-=1;
    if(keys["d"]||keys["arrowright"])x+=1;
    const len=Math.hypot(x,z);
    if(len>.08){
      x/=Math.max(1,len);z/=Math.max(1,len);
      myPlayer.mesh.position.x+=x*6*dt;
      myPlayer.mesh.position.z+=z*6*dt;
      myPlayer.mesh.position.x=THREE.MathUtils.clamp(myPlayer.mesh.position.x,-14,14);
      myPlayer.mesh.position.z=THREE.MathUtils.clamp(myPlayer.mesh.position.z,-14,14);
      yaw=Math.atan2(x,z); myPlayer.mesh.rotation.y=yaw;
    }
    const pos=myPlayer.mesh.position;
    camera.position.lerp(new THREE.Vector3(pos.x,7,pos.z+9),.08);
    camera.lookAt(pos.x,1,pos.z);
    const now=performance.now();
    if(now-lastSend>65){socket.emit("move",{x:pos.x,z:pos.z,yaw});lastSend=now;}
    for(const [id,c] of crystals){
      c.rotation.y+=dt*1.2;c.position.y=.12+Math.sin(now*.002+id)*.12;
      if(Math.hypot(pos.x-c.position.x,pos.z-c.position.z)<1.5)socket.emit("collectCrystal",{id});
    }
  }
  for(const [id,p] of players){if(id!==myId)p.mesh.position.lerp(p.target,.22);}
  renderer.render(scene,camera);
}
