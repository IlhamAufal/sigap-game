// SIGAP multiplayer tahap 1: satu room global Team Deathmatch 5v5.
// Durable Object otoritatif: posisi tervalidasi, hit/HP/mati/skor/respawn
// ditentukan server. Bot mengisi slot kosong; manusia yang join di tengah
// match menggantikan bot pada saat itu juga.
const COLLIDERS = __COLLIDERS__;
const ARENA = 48, ROUND_TIME = 180, TICK = 1/30;
const BOT_NAMES = ['Sinta','Dewi','Intan','Putri','Ayu','Raka','Bimo','Fajar','Galih','Dimas'];
const SPAWNS = {
  ally:  [[-36,41.5],[-18,43],[0,41.5],[18,43],[36,41.5]],
  enemy: [[-36,-41.5],[-18,-43],[0,-41.5],[18,-43],[36,-41.5]],
};
const WEAPONS = {
  'M4':{dmg:34,head:100,interval:0.10,reload:1.5,mag:30,reserve:90},
  'AK':{dmg:42,head:100,interval:0.13,reload:1.8,mag:30,reserve:90},
  'MP7':{dmg:21,head:55,interval:0.06,reload:1.35,mag:40,reserve:120},
  'AWP':{dmg:88,head:150,interval:1.25,reload:2.6,mag:5,reserve:15},
  'Desert Eagle':{dmg:52,head:100,interval:0.29,reload:1.4,mag:7,reserve:28},
};
const PRIMARY = ['M4','AK','MP7','AWP'];
// Profil senjata bot server (ringkas, sejajar klien offline):
// AWP jarak jauh jeda bolt damage besar, MP7 agresif dekat burst
// panjang, AK burst pendek, M4 seimbang, Desert Eagle sidearm.
const BOT_WPN = {
  'M4':{mag:20,reload:1.5,burst:[3,5],interval:0.12,pause:[0.75,1.35],
        dmg:[8,12],fav:[9,15],hitK:0.88},
  'AK':{mag:20,reload:1.8,burst:[2,3],interval:0.17,pause:[0.85,1.5],
        dmg:[10,15],fav:[10,16],hitK:0.95},
  'MP7':{mag:28,reload:1.35,burst:[5,8],interval:0.078,pause:[0.55,1.05],
        dmg:[5,8],fav:[5,9],hitK:0.82},
  'AWP':{mag:5,reload:2.6,burst:[1,1],interval:1.7,pause:[0.2,0.5],
        dmg:[58,78],fav:[22,33],hitK:1.0},
  'Desert Eagle':{mag:7,reload:1.4,burst:[1,2],interval:0.4,pause:[0.7,1.2],
        dmg:[14,20],fav:[7,12],hitK:0.95},
};
const BOT_ROSTER = { ally:['M4','AK','MP7','AWP','M4'],
                     enemy:['AK','M4','MP7','AWP','AK'] };
const GROUND_WEAPON_TTL = 30;
// State aksi kosmetik untuk animasi klien (klip Mixamo): kode yang
// dikirim di ekor array snapshot. Hanya visual; tidak mengubah
// gameplay dan tidak bisa dieksploitasi (server yang menentukan
// kapan aksi terjadi, reload manusia dibatasi durasi senjata).
const ACT = { TEMBAK:1, RELOAD:2, KENA:3, LOMPAT:4, LEMPAR:5,
              MATI_DEPAN:6, MATI_BELAKANG:7 };
const ACT_PRIO = {1:1, 4:2, 2:3, 5:4, 3:5, 6:9, 7:9};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist2d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function cleanName(raw){
  const n = String(raw||'').replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,16);
  return n || 'Pemain';
}
// Ray vs AABB (slab), kembalikan jarak masuk atau Infinity.
function rayBox(ox,oy,oz,dx,dy,dz,c){
  let tmin=0, tmax=Infinity;
  const axes=[[ox,dx,c[0],c[1]],[oy,dy,c[4],c[5]],[oz,dz,c[2],c[3]]];
  for (const [o,d,lo,hi] of axes){
    if (Math.abs(d)<1e-9){ if (o<lo||o>hi) return Infinity; }
    else {
      let t1=(lo-o)/d, t2=(hi-o)/d;
      if (t1>t2){ const t=t1; t1=t2; t2=t; }
      tmin=Math.max(tmin,t1); tmax=Math.min(tmax,t2);
      if (tmin>tmax) return Infinity;
    }
  }
  return tmin;
}
function obstacleDist(ox,oy,oz,dx,dy,dz,maxD){
  let best=Infinity;
  for (const c of COLLIDERS){
    const t=rayBox(ox,oy,oz,dx,dy,dz,c);
    if (t<best && t>0.01) best=t;
  }
  return Math.min(best,maxD);
}
function losClear(a,b){
  const dx=b.x-a.x, dy=(b.y+1.3)-(a.y+1.5), dz=b.z-a.z;
  const d=Math.hypot(dx,dy,dz); if (d<0.01) return true;
  return obstacleDist(a.x,a.y+1.5,a.z,dx/d,dy/d,dz/d,d) >= d-0.4;
}
function groundHeight(p){
  let g=0;
  for (const c of COLLIDERS){
    if (p.x>=c[0]&&p.x<=c[1]&&p.z>=c[2]&&p.z<=c[3]&&c[5]<=p.y+0.65&&c[5]>g) g=c[5];
  }
  return g;
}
function collide(p, radius, height){
  p.x=clamp(p.x,-ARENA+radius,ARENA-radius);
  p.z=clamp(p.z,-ARENA+radius,ARENA-radius);
  for (const c of COLLIDERS){
    if (c[5]<=p.y+0.55 || c[4]>=p.y+height) continue; // bisa diinjak / di atas kepala
    const nx=clamp(p.x,c[0],c[1]), nz=clamp(p.z,c[2],c[3]);
    const dx=p.x-nx, dz=p.z-nz, d2=dx*dx+dz*dz;
    if (d2>=radius*radius) continue;
    if (d2>1e-8){
      const d=Math.sqrt(d2); p.x=nx+dx/d*radius; p.z=nz+dz/d*radius;
    } else {
      const pens=[p.x-c[0],c[1]-p.x,p.z-c[2],c[3]-p.z];
      const mi=pens.indexOf(Math.min(...pens));
      if (mi===0)p.x=c[0]-radius; else if(mi===1)p.x=c[1]+radius;
      else if(mi===2)p.z=c[2]-radius; else p.z=c[3]+radius;
    }
  }
}

export class SigapRoom {
  constructor(state, env){
    this.state=state; this.env=env;
    this.clients=new Map(); // ws -> slot
    this.timer=null; this.grenades=[]; this.history=[];
    this.groundWeapons=[]; this.groundSeq=0;
    this.resetMatch();
  }
  resetMatch(){
    this.timeLeft=ROUND_TIME; this.scores={ally:0,enemy:0};
    this.phase='playing'; this.endAt=0; this.elapsed=0;
    this.slots=Array.from({length:10},(_,i)=>{
      const team=i<5?'ally':'enemy';
      const [x,z]=SPAWNS[team][i%5];
      return { slot:i, team, name:BOT_NAMES[i], botName:BOT_NAMES[i], human:false,
        hp:100, alive:true, pos:{x,y:0,z}, yaw:team==='ally'?0:Math.PI, pitch:0,
        crouch:0, kills:0, deaths:0, headshots:0, respawnAt:0, lastShot:-9,
        weapon:BOT_ROSTER[team][i%5], input:{ix:0,iz:0,yaw:0,pitch:0,jump:false,crouch:false,slot:'primary'},
        velY:0, shootCd:1+Math.random()*1.5, strafeDir:1, strafeT:0, inputSeq:0,
        waypoint:null, retarget:0, lastHurt:-99, grenades:2,
        act:0, actSeq:0, actAt:-99, actDur:0,
        primary:BOT_ROSTER[team][i%5],
        mag:BOT_WPN[BOT_ROSTER[team][i%5]].mag, reloadUntil:0,
        pmag:WEAPONS[BOT_ROSTER[team][i%5]].mag,
        pres:WEAPONS[BOT_ROSTER[team][i%5]].reserve,
        sidearmUntil:0, sidearmMag:7, grenadeCdAt:0 };
    });
    this.grenades=[]; this.history=[]; this.groundWeapons=[];
  }
  humans(){ return this.slots.filter(s=>s.human).length; }
  status(){
    return { active:this.phase==='playing' && this.elapsed>1,
      phase:this.phase, humans:this.humans(),
      scores:this.scores, timeLeft:Math.max(0,Math.ceil(this.timeLeft)),
      players:this.slots.filter(s=>s.human).map(s=>({name:s.name,team:s.team})) };
  }
  ensureTimer(){
    if (this.timer) return;
    this.timer=setInterval(()=>this.tick(), TICK*1000);
  }
  async fetch(request){
    const url=new URL(request.url);
    if (url.pathname.endsWith('/status')){
      return Response.json(this.status());
    }
    if (request.headers.get('Upgrade')!=='websocket')
      return new Response('WebSocket saja.',{status:426});
    if (this.humans()>=10) return new Response('Room penuh.',{status:503});
    const pair=new WebSocketPair();
    const [client,server]=Object.values(pair);
    server.accept();
    const name=cleanName(url.searchParams.get('name'));
    const slot=this.joinHuman(server,name);
    if (!slot){ try{server.close(1013,'Room penuh');}catch(e){}
      return new Response(null,{status:101,webSocket:client}); }
    server.addEventListener('message',ev=>{
      try{ this.onMessage(slot, JSON.parse(ev.data)); }catch(e){}
    });
    const leave=()=>this.leaveHuman(server);
    server.addEventListener('close',leave);
    server.addEventListener('error',leave);
    this.ensureTimer();
    return new Response(null,{status:101,webSocket:client});
  }
  joinHuman(ws,name){
    // Tim dengan manusia lebih sedikit; slot bot di tim itu digantikan.
    const counts={ally:0,enemy:0};
    for (const s of this.slots) if (s.human) counts[s.team]++;
    const order=counts.ally<=counts.enemy?['ally','enemy']:['enemy','ally'];
    let slot=null;
    for (const team of order){
      slot=this.slots.find(s=>s.team===team&&!s.human);
      if (slot) break;
    }
    if (!slot) return null;
    const replaced=slot.botName;
    slot.human=true; slot.name=name; slot.hp=100; slot.alive=true;
    slot.grenades=2; slot.lastShot=-9; slot.act=0; slot.actSeq++; slot.mag=12; slot.reloadUntil=0;
    slot.primary='M4'; slot.pmag=WEAPONS.M4.mag; slot.pres=WEAPONS.M4.reserve;
    slot.input={ix:0,iz:0,yaw:slot.yaw,pitch:0,jump:false,crouch:false,slot:'primary'};
    this.clients.set(ws,slot.slot);
    this.send(ws,{t:'welcome',slot:slot.slot,team:slot.team,name,yaw:slot.yaw,
      replaced, status:this.status(), snapshot:this.snapshot()});
    // Notifikasi ke pemain yang sudah in game.
    this.broadcast({t:'toast',kind:'join',
      text:name+' masuk menggantikan bot '+replaced+' ('+
        (slot.team==='ally'?'TIM BIRU':'TIM MERAH')+')'}, ws);
    this.broadcast({t:'feed',text:name+' bergabung · menggantikan '+replaced}, ws);
    return slot;
  }
  leaveHuman(ws){
    const idx=this.clients.get(ws);
    if (idx===undefined) return;
    this.clients.delete(ws);
    const slot=this.slots[idx];
    if (slot && slot.human){
      const name=slot.name;
      slot.human=false; slot.name=slot.botName;
      slot.act=0; slot.actSeq++; slot.mag=12; slot.reloadUntil=0;
      slot.primary=PRIMARY[slot.slot%4]; slot.pmag=WEAPONS[slot.primary].mag;
      slot.pres=WEAPONS[slot.primary].reserve;
      slot.input={ix:0,iz:0,yaw:slot.yaw,pitch:0,jump:false,crouch:false,slot:'primary'};
      this.broadcast({t:'toast',kind:'leave',
        text:name+' keluar · bot '+slot.botName+' mengambil alih'});
    }
    if (!this.clients.size && this.timer){
      clearInterval(this.timer); this.timer=null;
      this.resetMatch(); // room kosong: match berikutnya mulai bersih
    }
  }
  send(ws,obj){ try{ ws.send(JSON.stringify(obj)); }catch(e){} }
  sendSlot(slot,obj){
    for (const [ws,idx] of this.clients) if (idx===slot.slot) this.send(ws,obj);
  }
  broadcast(obj,exceptWs=null){
    const data=JSON.stringify(obj);
    for (const ws of this.clients.keys()){
      if (ws===exceptWs) continue;
      try{ ws.send(data); }catch(e){}
    }
  }
  setAct(s,code,dur){
    const active=this.elapsed<s.actAt+s.actDur;
    if (active && s.act!==code &&
        (ACT_PRIO[s.act]||0)>(ACT_PRIO[code]||0)) return;
    s.act=code; s.actSeq++; s.actAt=this.elapsed; s.actDur=dur;
  }
  spawnGroundWeapon(weapon,mag,reserve,x,y,z){
    if (!PRIMARY.includes(weapon)) return null;
    if (this.groundWeapons.length>=24) this.groundWeapons.shift();
    const w=WEAPONS[weapon];
    const gw={ id:'gw'+(++this.groundSeq), weapon,
      mag:clamp(Math.round(+mag||0),0,w.mag),
      reserve:clamp(Math.round(+reserve||0),0,w.reserve),
      x:clamp(x,-ARENA+0.5,ARENA-0.5), y, z:clamp(z,-ARENA+0.5,ARENA-0.5),
      expiresAt:this.elapsed+GROUND_WEAPON_TTL };
    this.groundWeapons.push(gw);
    return gw;
  }
  dropSlotWeapon(s,x,y,z){
    if (!s.primary) return;
    this.spawnGroundWeapon(s.primary,s.pmag,s.pres,
      x??s.pos.x, y??s.pos.y, z??s.pos.z);
    s.primary=null; s.pmag=0; s.pres=0;
  }
  onMessage(slot,msg){
    if (!msg||typeof msg!=='object') return;
    if (msg.t==='input'){
      slot.input={ ix:clamp(+msg.ix||0,-1,1), iz:clamp(+msg.iz||0,-1,1),
        yaw:+msg.yaw||0, pitch:clamp(+msg.pitch||0,-1.45,1.45),
        jump:!!msg.jump, crouch:!!msg.crouch, ads:clamp(+msg.ads||0,0,1),
        slot:['primary','secondary','melee','grenade'].includes(msg.slot)?msg.slot:'primary' };
      if (Number.isFinite(+msg.seq)) slot.inputSeq=Math.max(slot.inputSeq||0,+msg.seq);
      slot.yaw=slot.input.yaw; slot.pitch=slot.input.pitch;
      if (WEAPONS[msg.weapon]) slot.weapon=msg.weapon;
      // Laporan senjata utama + sisa amunisi klien (untuk drop saat
      // mati / tukar). Dibatasi rentang senjata agar tidak bisa dikarang.
      if (msg.primary===null){ slot.primary=null; slot.pmag=0; slot.pres=0; }
      else if (PRIMARY.includes(msg.primary)){
        slot.primary=msg.primary;
        slot.pmag=clamp(Math.round(+msg.pmag||0),0,WEAPONS[msg.primary].mag);
        slot.pres=clamp(Math.round(+msg.pres||0),0,WEAPONS[msg.primary].reserve);
      }
      // Reload manusia: klien melaporkan sedang reload; server hanya
      // menyiarkan animasinya, dibatasi sekali per durasi senjata.
      if (msg.reload && slot.alive && this.elapsed>=slot.reloadUntil){
        const dur=clamp(+msg.reloadDur||WEAPONS[slot.weapon].reload,0.8,3.2);
        slot.reloadUntil=this.elapsed+dur;
        this.setAct(slot,ACT.RELOAD,dur);
      }
    } else if (msg.t==='shot'){
      this.handleShot(slot,msg);
    } else if (msg.t==='melee'){
      this.handleMelee(slot,msg);
    } else if (msg.t==='grenade'){
      this.handleGrenade(slot,msg);
    } else if (msg.t==='dropWeapon'){
      if (this.phase==='playing'&&slot.alive&&slot.primary&&
          msg.weapon===slot.primary){
        const fx=-Math.sin(slot.yaw), fz=-Math.cos(slot.yaw);
        const px=slot.pos.x+fx*1.15, pz=slot.pos.z+fz*1.15;
        this.spawnGroundWeapon(slot.primary,
          clamp(Math.round(+msg.mag||0),0,WEAPONS[slot.primary].mag),
          clamp(Math.round(+msg.reserve||0),0,WEAPONS[slot.primary].reserve),
          px, groundHeight({x:px,y:slot.pos.y,z:pz}), pz);
        slot.primary=null; slot.pmag=0; slot.pres=0;
      }
    } else if (msg.t==='pickupWeapon'){
      if (this.phase!=='playing'||!slot.alive) return;
      const i=this.groundWeapons.findIndex(g=>g.id===msg.id);
      if (i<0) return;   // sudah diambil orang lain: anti-dobel
      const gw=this.groundWeapons[i];
      if (Math.hypot(gw.x-slot.pos.x,gw.z-slot.pos.z)>2.6||
          Math.abs(gw.y-slot.pos.y)>2.4) return;
      this.groundWeapons.splice(i,1);
      // Senjata lama penukar drop menggantikan di posisi yang sama.
      if (PRIMARY.includes(msg.weapon))
        this.spawnGroundWeapon(msg.weapon,msg.mag,msg.reserve,gw.x,gw.y,gw.z);
      slot.primary=gw.weapon; slot.pmag=gw.mag; slot.pres=gw.reserve;
      this.sendSlot(slot,{t:'weaponSwap',weapon:gw.weapon,
        mag:gw.mag,reserve:gw.reserve});
    } else if (msg.t==='ping'){
      this.sendSlot(slot,{t:'pong',at:msg.at});
    }
  }
  eyePos(s){ return {x:s.pos.x,y:s.pos.y+1.62-(s.crouch?0.58:0),z:s.pos.z}; }
  historyAt(time){
    if (!this.history.length) return null;
    let lo=0,hi=this.history.length-1;
    if (time<=this.history[0].t) return this.history[0];
    if (time>=this.history[hi].t) return this.history[hi];
    while (lo<hi){
      const mid=(lo+hi)>>1;
      if (this.history[mid].t<time) lo=mid+1; else hi=mid;
    }
    const b=this.history[lo],a=this.history[lo-1];
    const f=(time-a.t)/Math.max(0.0001,b.t-a.t);
    return {t:time,e:a.e.map((x,i)=>{const y=b.e[i];return {
      x:x.x+(y.x-x.x)*f,y:x.y+(y.y-x.y)*f,z:x.z+(y.z-x.z)*f,
      crouch:x.crouch+(y.crouch-x.crouch)*f,alive:x.alive&&y.alive};})};
  }
  handleShot(shooter,msg){
    if (this.phase!=='playing'||!shooter.alive) return;
    const w=WEAPONS[msg.weapon]||WEAPONS[shooter.weapon]||WEAPONS.M4;
    if (this.elapsed-shooter.lastShot<w.interval) return;
    shooter.lastShot=this.elapsed; shooter.weapon=msg.weapon in WEAPONS?msg.weapon:shooter.weapon;
    this.setAct(shooter,ACT.TEMBAK,0.28);
    let dx=+msg.dx||0, dy=+msg.dy||0, dz=+msg.dz||0;
    const len=Math.hypot(dx,dy,dz); if (len<0.5) return;
    dx/=len; dy/=len; dz/=len;
    // Origin kamera klien dipakai agar arah yang dilihat penembak sama
    // dengan ray server, tetapi dibatasi dekat mata otoritatif server.
    const eye=this.eyePos(shooter);
    let o={x:+msg.ox,y:+msg.oy,z:+msg.oz};
    if (![o.x,o.y,o.z].every(Number.isFinite) ||
        Math.hypot(o.x-eye.x,o.y-eye.y,o.z-eye.z)>3) o=eye;
    const obs=obstacleDist(o.x,o.y,o.z,dx,dy,dz,175);
    // Lag compensation: target di-rewind ke waktu snapshot yang sedang
    // dirender penembak (maks 350 ms), bukan posisi server terbaru.
    const viewAt=clamp(Number.isFinite(+msg.viewAt)?+msg.viewAt:this.elapsed,
      this.elapsed-0.35,this.elapsed);
    const hist=this.historyAt(viewAt);
    let best=null,bestT=Infinity,head=false,bestPos=null;
    for (const s of this.slots){
      if (s===shooter||!s.alive||s.team===shooter.team) continue;
      const hp=hist?hist.e[s.slot]:null;
      if (hp&&!hp.alive) continue;
      const px=hp?hp.x:s.pos.x, py=hp?hp.y:s.pos.y, pz=hp?hp.z:s.pos.z;
      const crouch=hp?hp.crouch:s.crouch;
      const parts=[[py+1.62-crouch*0.55,0.32,true],
                   [py+1.15-crouch*0.40,0.50,false],
                   [py+0.55,0.46,false]];
      for (const [cy,r,isHead] of parts){
        const cx=px-o.x, cyy=cy-o.y, cz=pz-o.z;
        const proj=cx*dx+cyy*dy+cz*dz;
        if (proj<0) continue;
        const qx=o.x+dx*proj, qy=o.y+dy*proj, qz=o.z+dz*proj;
        const d2=(qx-px)**2+(qy-cy)**2+(qz-pz)**2;
        if (d2>r*r) continue;
        const entry=Math.max(0,proj-Math.sqrt(r*r-d2));
        if (entry<bestT){ best=s; bestT=entry; head=isHead; bestPos={x:px,y:py,z:pz}; }
      }
    }
    const endD=Math.min(obs,best?bestT:60);
    this.broadcast({t:'shotFx',slot:shooter.slot,weapon:shooter.weapon,
      from:[o.x,o.y,o.z],to:[o.x+dx*endD,o.y+dy*endD,o.z+dz*endD]},null);
    if (best && bestT<obs){
      const dmg=head?w.head:w.dmg;
      const killed=this.damage(best,dmg,head,shooter);
      if (shooter.human) this.sendSlot(shooter,
        {t:'hit',dmg,head,killed,victim:best.slot,
         x:bestPos.x,y:bestPos.y+1.2,z:bestPos.z});
    }
  }
  handleMelee(attacker,msg){
    if (this.phase!=='playing'||!attacker.alive) return;
    if (this.elapsed-attacker.lastShot<0.4) return;
    attacker.lastShot=this.elapsed;
    let best=null,bestD=2.6;
    for (const s of this.slots){
      if (s===attacker||!s.alive||s.team===attacker.team) continue;
      const d=dist2d(attacker.pos,s.pos);
      if (d<bestD && losClear(attacker.pos,s.pos)){ best=s; bestD=d; }
    }
    if (best){
      const killed=this.damage(best,55,false,attacker);
      if (attacker.human) this.sendSlot(attacker,
        {t:'hit',dmg:55,head:false,killed,victim:best.slot,
         x:best.pos.x,y:best.pos.y+1.2,z:best.pos.z});
    }
  }
  handleGrenade(thrower,msg){
    if (this.phase!=='playing'||!thrower.alive||thrower.grenades<=0) return;
    thrower.grenades--;
    this.setAct(thrower,ACT.LEMPAR,1.2);
    let dx=+msg.dx||0,dy=+msg.dy||0,dz=+msg.dz||0;
    const len=Math.hypot(dx,dy,dz); if (len<0.5) return;
    const power=clamp(+msg.power||1,0.6,1.4);
    const o=this.eyePos(thrower);
    this.grenades.push({owner:thrower.slot,
      pos:{x:o.x+dx/len*0.65,y:o.y-0.08,z:o.z+dz/len*0.65},
      vel:{x:dx/len*17.5*power,y:dy/len*17.5*power+2.4*(0.7+power*0.45),z:dz/len*17.5*power},
      fuse:1.6});
    this.broadcast({t:'grenadeFx',slot:thrower.slot,
      from:[o.x,o.y,o.z],dir:[dx/len,dy/len,dz/len],power});
  }
  damage(victim,dmg,head,attacker){
    if (!victim.alive||this.phase!=='playing') return false;
    victim.hp-=dmg; victim.lastHurt=this.elapsed;
    if (victim.hp>0) this.setAct(victim,ACT.KENA,0.42);
    if (victim.human) this.sendSlot(victim,
      {t:'hurt',dmg,from:attacker?attacker.name:'?',hp:Math.max(0,victim.hp),
       fx:attacker?attacker.pos.x:victim.pos.x,fz:attacker?attacker.pos.z:victim.pos.z});
    if (victim.hp>0) return false;
    victim.alive=false; victim.hp=0; victim.deaths++;
    if (!victim.human&&victim.primary)
      victim.pmag=Math.min(victim.mag,WEAPONS[victim.primary].mag);
    this.dropSlotWeapon(victim);
    (this.heat=this.heat||[]).push({x:victim.pos.x,z:victim.pos.z,t:this.elapsed,src:victim.slot});
    victim.respawnAt=this.elapsed+2.2;
    // Klip death kosmetik: arah jatuh dari posisi penyerang relatif
    // hadap korban (ditembak dari depan -> jatuh ke belakang).
    let deathCode=ACT.MATI_DEPAN;
    if (attacker && attacker!==victim){
      const dx=attacker.pos.x-victim.pos.x, dz=attacker.pos.z-victim.pos.z;
      if (dx*-Math.sin(victim.yaw)+dz*-Math.cos(victim.yaw)>0)
        deathCode=ACT.MATI_BELAKANG;
    }
    this.setAct(victim,deathCode,2.2);
    if (attacker && attacker!==victim){
      attacker.kills++; if (head) attacker.headshots++;
      this.scores[attacker.team]++;
    }
    this.broadcast({t:'kill',
      attacker:attacker?attacker.name:'Arena', attackerSlot:attacker?attacker.slot:-1,
      attackerTeam:attacker?attacker.team:null,
      victim:victim.name, victimSlot:victim.slot, victimTeam:victim.team, head:!!head});
    return true;
  }
  respawn(s){
    const pts=SPAWNS[s.team];
    let best=pts[0],bestScore=-1;
    for (const [x,z] of pts){
      let nearest=999;
      for (const o of this.slots)
        if (o.alive&&o.team!==s.team)
          nearest=Math.min(nearest,Math.hypot(x-o.pos.x,z-o.pos.z));
      const score=Math.min(nearest,70)+Math.random()*18;
      if (score>bestScore){bestScore=score;best=[x,z];}
    }
    s.pos={x:best[0],y:0,z:best[1]};
    s.yaw=s.team==='ally'?0:Math.PI; s.pitch=0;
    s.hp=100; s.alive=true; s.grenades=2; s.velY=0;
    s.act=0; s.actSeq++; s.reloadUntil=0; s.ai=null; s.crouch=0;
    s.sidearmUntil=0; s.sidearmMag=BOT_WPN['Desert Eagle'].mag;
    if (!s.primary){ s.primary=BOT_ROSTER[s.team][s.slot%5]; }
    if (!s.human){ s.weapon=s.primary; }
    s.mag=BOT_WPN[s.primary].mag;
    s.pmag=WEAPONS[s.primary].mag; s.pres=WEAPONS[s.primary].reserve;
    if (s.human) this.sendSlot(s,{t:'respawn',x:s.pos.x,z:s.pos.z,yaw:s.yaw});
  }
  moveEntity(s,wx,wz,speed,dt,jump){
    const ground=groundHeight(s.pos);
    const onGround=s.pos.y<=ground+0.02;
    s.velY-=22*dt;
    if (jump&&onGround){ s.velY=8.2; this.setAct(s,ACT.LOMPAT,0.75); }
    s.pos.x+=wx*speed*dt; s.pos.z+=wz*speed*dt; s.pos.y+=s.velY*dt;
    const g2=groundHeight(s.pos);
    if (s.pos.y<g2){ s.pos.y=g2; s.velY=0; }
    collide(s.pos,0.45,s.crouch?1.12:1.8);
  }
  // Gerak NPC v2 (port server dari gerak-npc.js kiriman user 18 Des
  // 2026): kepribadian per bot, manuver duel bervariasi, burst fire,
  // cover HP rendah, buru posisi terakhir, patroli tertarik suara.
  // Server tidak punya pathfinding/cover-point seperti klien, jadi
  // cover = mundur dari musuh + jongkok + reload; patroli waypoint.
  npcInit(s){
    const aggr=Math.random();
    const fav=BOT_WPN[s.primary]||BOT_WPN.M4;
    return { aggr, favDist:fav.fav[0]+Math.random()*(fav.fav[1]-fav.fav[0]),
      react:s.primary==='AWP'?0.5+Math.random()*0.35
           :s.primary==='MP7'?0.12+Math.random()*0.18
           :0.25+Math.random()*0.45,
      maneuver:'strafe', manT:0, strafeDir:Math.random()<0.5?-1:1,
      vx:0, vz:0, burst:0, burstPause:0, seesT:0, lastKnown:null,
      coverUntil:0, pauseT:0, scanDir:1 };
  }
  tickBot(s,dt){
    if (!s.alive) return;
    const ai=s.ai||(s.ai=this.npcInit(s));
    let target=null,bestD=Infinity;
    for (const o of this.slots){
      if (!o.alive||o.team===s.team) continue;
      const d=dist2d(s.pos,o.pos);
      if (d<bestD){bestD=d;target=o;}
    }
    if (!target) return;
    const sees=bestD<58&&losClear(s.pos,target.pos);
    let mx=0,mz=0,wantCrouch=false,speedMul=1;
    if (sees){
      ai.seesT+=dt;
      ai.lastKnown={x:target.pos.x,z:target.pos.z,t:this.elapsed};
      s.yaw=Math.atan2(-(target.pos.x-s.pos.x),-(target.pos.z-s.pos.z));
      const dx=target.pos.x-s.pos.x, dz=target.pos.z-s.pos.z;
      const dl=Math.hypot(dx,dz)||1, ux=dx/dl, uz=dz/dl;
      const px=-uz, pz=ux;
      // Cover: HP rendah -> mundur, jongkok, reload, lalu balas.
      if (s.hp<35 && this.elapsed>=ai.coverUntil && Math.random()<dt*0.7)
        ai.coverUntil=this.elapsed+1.6+Math.random()*1.2;
      const covering=this.elapsed<ai.coverUntil;
      ai.manT-=dt;
      if (ai.manT<=0){
        ai.manT=0.7+Math.random()*1.1;
        const opts=[['strafe',3],['stop',2],['diag',2.4],['back',1.1],
                    ['orbit',1.6],['crouch',1.5]];
        let tot=0; for (const o of opts) tot+=o[1];
        let r=Math.random()*tot; ai.maneuver='strafe';
        for (const o of opts){ r-=o[1]; if (r<=0){ ai.maneuver=o[0]; break; } }
        if (Math.random()<0.55) ai.strafeDir*=-1;
      }
      if (covering){
        mx=-ux+px*ai.strafeDir*0.4; mz=-uz+pz*ai.strafeDir*0.4;
        wantCrouch=bestD>8; speedMul=0.85;
        const profC=BOT_WPN[s.primary]||BOT_WPN.M4;
        if (this.elapsed>=s.reloadUntil && s.mag<=Math.max(1,profC.mag*0.2)
            && this.elapsed>=s.sidearmUntil){
          s.mag=profC.mag; s.reloadUntil=this.elapsed+profC.reload;
          this.setAct(s,ACT.RELOAD,profC.reload);
        }
      } else if (ai.maneuver==='stop'){
        wantCrouch=Math.random()<0.4;
      } else if (ai.maneuver==='crouch'){
        wantCrouch=true;
        mx=px*ai.strafeDir*0.35; mz=pz*ai.strafeDir*0.35; speedMul=0.5;
      } else if (ai.maneuver==='back'){
        mx=-ux+px*ai.strafeDir*0.5; mz=-uz+pz*ai.strafeDir*0.5;
      } else if (ai.maneuver==='diag'){
        const fwd=bestD>ai.favDist?1:-0.4;
        mx=ux*fwd+px*ai.strafeDir; mz=uz*fwd+pz*ai.strafeDir;
      } else if (ai.maneuver==='orbit'){
        mx=px*ai.strafeDir+ux*(bestD>ai.favDist?0.45:-0.45);
        mz=pz*ai.strafeDir+uz*(bestD>ai.favDist?0.45:-0.45);
      } else { // strafe, jarak dijaga ke favDist
        mx=px*ai.strafeDir+ux*(bestD>ai.favDist+2?0.6:bestD<ai.favDist-3?-0.6:0);
        mz=pz*ai.strafeDir+uz*(bestD>ai.favDist+2?0.6:bestD<ai.favDist-3?-0.6:0);
      }
      // Burst fire mengikuti profil senjata; AWP harus membidik
      // berhenti dulu (seesT) lalu jeda bolt antar-tembakan.
      ai.burstPause-=dt;
      s.shootCd-=dt;
      const sidearm=this.elapsed<s.sidearmUntil;
      const wname=sidearm?'Desert Eagle':s.primary;
      const prof=BOT_WPN[wname]||BOT_WPN.M4;
      if (!sidearm) s.weapon=s.primary;
      const aimReady=s.primary!=='AWP'||sidearm||ai.seesT>ai.react+0.65;
      if (s.shootCd<=0 && bestD<55 &&
          (sidearm||this.elapsed>=s.reloadUntil) &&
          ai.seesT>ai.react && aimReady && ai.burstPause<=0){
        if (ai.burst<=0)
          ai.burst=prof.burst[0]+Math.floor(Math.random()*
            (prof.burst[1]-prof.burst[0]+1));
        ai.burst--;
        s.shootCd=prof.interval*(0.9+Math.random()*0.25);
        if (ai.burst<=0)
          ai.burstPause=prof.pause[0]+Math.random()*(prof.pause[1]-prof.pause[0]);
        this.setAct(s,ACT.TEMBAK,0.28);
        (this.heat=this.heat||[]).push({x:s.pos.x,z:s.pos.z,t:this.elapsed,src:s.slot});
        if (this.heat.length>24) this.heat.splice(0,this.heat.length-24);
        if (sidearm){
          if (--s.sidearmMag<=0){
            s.sidearmUntil=0; s.weapon=s.primary;
            s.mag=BOT_WPN[s.primary].mag; s.reloadUntil=0;
          }
        } else if (--s.mag<=0){
          const pp=BOT_WPN[s.primary];
          s.mag=pp.mag; s.reloadUntil=this.elapsed+pp.reload;
          this.setAct(s,ACT.RELOAD,pp.reload);
          if (Math.random()<0.55 && s.primary!=='AWP'){
            s.sidearmUntil=this.elapsed+pp.reload+0.5;
            s.sidearmMag=BOT_WPN['Desert Eagle'].mag;
            s.weapon='Desert Eagle';
            s.shootCd=Math.max(s.shootCd,0.35);
          } else s.shootCd=Math.max(s.shootCd,pp.reload);
        }
        const moving=Math.hypot(ai.vx,ai.vz)>1.2;
        let distK=1;
        if (wname==='MP7') distK=bestD<10?1.05:bestD<18?0.72:0.42;
        else if (wname==='AWP')
          distK=(bestD<9?0.3:bestD<16?0.65:1.05)*(moving?0.35:1.15);
        else if (wname==='AK') distK=bestD>26?0.78:1;
        else if (wname==='Desert Eagle') distK=bestD>20?0.55:1;
        let hitP=clamp(0.52-bestD*0.007,0.10,0.48)*prof.hitK*distK;
        hitP*=moving?0.82:1.12;
        if (wantCrouch) hitP*=1.15;
        hitP=clamp(hitP,0.04,0.55);
        const o=this.eyePos(s);
        this.broadcast({t:'shotFx',slot:s.slot,weapon:wname,from:[o.x,o.y,o.z],
          to:[target.pos.x+(Math.random()-0.5)*2,target.pos.y+1.1,target.pos.z+(Math.random()-0.5)*2]});
        if (Math.random()<hitP){
          const head=wname!=='AWP'&&Math.random()<0.08;
          const dmg=head?100:Math.round(prof.dmg[0]+
            Math.random()*(prof.dmg[1]-prof.dmg[0]));
          this.damage(target,dmg,head,s);
        }
      }
      // Pisau server: musuh menempel.
      if (bestD<2.3 && this.elapsed-(s.knifeAt||0)>0.85){
        s.knifeAt=this.elapsed;
        this.setAct(s,ACT.TEMBAK,0.28);
        if (Math.random()<0.78)
          this.damage(target,30+Math.round(Math.random()*10),false,s);
      }
    } else {
      ai.seesT=0;
      // Buru posisi terakhir musuh sebelum kembali patroli.
      const lk=ai.lastKnown;
      // Granat sesekali ke posisi terakhir musuh di balik cover.
      if (lk && this.elapsed-lk.t>0.8 && this.elapsed-lk.t<3.5 &&
          this.elapsed>=(s.grenadeCdAt||0) && s.grenades>0){
        const gd=Math.hypot(lk.x-s.pos.x,lk.z-s.pos.z);
        if (gd>=11 && gd<=27 && !losClear(s.pos,{x:lk.x,y:0,z:lk.z})){
          s.grenadeCdAt=this.elapsed+20+Math.random()*14;
          s.grenades--;
          this.setAct(s,ACT.LEMPAR,1.2);
          const T=clamp(gd/16,0.8,1.45);
          const o=this.eyePos(s);
          const vel={x:(lk.x-s.pos.x)/T,
            y:(0.3-(o.y-0.08)+0.5*20*T*T)/T, z:(lk.z-s.pos.z)/T};
          this.grenades.push({owner:s.slot,
            pos:{x:o.x,y:o.y-0.08,z:o.z}, vel, fuse:1.6});
          const vl=Math.hypot(vel.x,vel.y,vel.z)||1;
          this.broadcast({t:'grenadeFx',slot:s.slot,from:[o.x,o.y,o.z],
            dir:[vel.x/vl,vel.y/vl,vel.z/vl],power:vl/17.5});
        }
      }
      if (lk && this.elapsed-lk.t<6 &&
          Math.hypot(lk.x-s.pos.x,lk.z-s.pos.z)>3){
        mx=lk.x-s.pos.x; mz=lk.z-s.pos.z;
        s.yaw=Math.atan2(-mx,-mz); speedMul=1.05;
      } else {
        ai.lastKnown=null;
        ai.pauseT-=dt;
        s.retarget-=dt;
        if (!s.waypoint||s.retarget<=0||
            Math.hypot(s.waypoint[0]-s.pos.x,s.waypoint[1]-s.pos.z)<2.5){
          s.retarget=4+Math.random()*4;
          if (Math.random()<0.25) ai.pauseT=0.8+Math.random()*1.4;
          // Tertarik suara tembakan/kematian terbaru bila ada.
          const heat=(this.heat||[]).filter(h=>h.src!==s.slot &&
            this.elapsed-h.t<8 && Math.hypot(h.x-s.pos.x,h.z-s.pos.z)>10);
          if (heat.length && Math.random()<0.6){
            const h=heat[heat.length-1];
            s.waypoint=[h.x+(Math.random()-0.5)*10,h.z+(Math.random()-0.5)*10];
          } else {
            const lane=[-24,-12,0,12,24][Math.floor(Math.random()*5)];
            s.waypoint=[lane+(Math.random()-0.5)*8,
              (s.team==='ally'?-1:1)*(8+Math.random()*30)];
          }
        }
        if (ai.pauseT>0){
          // Jeda patroli: menoleh kiri-kanan.
          s.yaw+=Math.sin(this.elapsed*1.7+s.slot)*0.9*dt;
        } else {
          mx=s.waypoint[0]-s.pos.x; mz=s.waypoint[1]-s.pos.z;
          if (Math.hypot(mx,mz)>0.5) s.yaw=Math.atan2(-mx,-mz);
          speedMul=0.75+ai.aggr*0.35;
        }
      }
    }
    s.crouch=wantCrouch?1:0;
    // Akselerasi/perhalusan arah: berhenti dulu sebelum berbalik.
    const len=Math.hypot(mx,mz);
    const tx=len>0.1?mx/len:0, tz=len>0.1?mz/len:0;
    const k=Math.min(1,dt*5);
    ai.vx+=(tx-ai.vx)*k; ai.vz+=(tz-ai.vz)*k;
    const vl=Math.hypot(ai.vx,ai.vz);
    if (vl>0.08)
      this.moveEntity(s,ai.vx/vl,ai.vz/vl,
        5.3*speedMul*Math.min(1,vl)*(wantCrouch?0.55:1),dt,false);
    if (this.elapsed-s.lastHurt>5&&s.hp<100) s.hp=Math.min(100,s.hp+14*dt);
  }
  tickHuman(s,dt){
    if (!s.alive) return;
    const inp=s.input;
    s.crouch=inp.crouch?1:0;
    let ix=inp.ix,iz=inp.iz;
    const len=Math.hypot(ix,iz);
    if (len>1){ix/=len;iz/=len;}
    const sin=Math.sin(inp.yaw),cos=Math.cos(inp.yaw);
    const wx=ix*cos+iz*sin, wz=-ix*sin+iz*cos;
    const speed=6.8*(inp.slot==='melee'?1.25:1)*(inp.crouch?0.55:1)*(1-(inp.ads||0)*0.45);
    this.moveEntity(s,wx,wz,speed,dt,inp.jump);
    if (this.elapsed-s.lastHurt>5&&s.hp<100) s.hp=Math.min(100,s.hp+14*dt);
  }
  tick(){
    if (!this.clients.size) return;
    const dt=TICK;
    this.elapsed+=dt;
    if (this.phase==='playing'){
      this.timeLeft-=dt;
      if (this.timeLeft<=0){
        this.timeLeft=0; this.phase='over'; this.endAt=this.elapsed+8;
        this.broadcast({t:'matchEnd',scores:this.scores,
          players:this.slots.map(s=>({slot:s.slot,name:s.name,team:s.team,
            human:s.human,kills:s.kills,deaths:s.deaths}))});
      }
    } else if (this.phase==='over'&&this.elapsed>=this.endAt){
      const humans=this.slots.filter(s=>s.human)
        .map(s=>({slot:s.slot,name:s.name}));
      this.resetMatch();
      for (const h of humans){
        const s=this.slots[h.slot];
        s.human=true; s.name=h.name;
      }
      this.broadcast({t:'matchStart',status:this.status()});
    }
    for (const s of this.slots){
      if (!s.alive){
        if (this.phase==='playing'&&this.elapsed>=s.respawnAt) this.respawn(s);
        continue;
      }
      if (this.phase!=='playing') continue;
      if (s.human) this.tickHuman(s,dt); else this.tickBot(s,dt);
    }
    // granat server
    for (let i=this.grenades.length-1;i>=0;i--){
      const g=this.grenades[i];
      g.fuse-=dt; g.vel.y-=20*dt;
      g.pos.x+=g.vel.x*dt; g.pos.y+=g.vel.y*dt; g.pos.z+=g.vel.z*dt;
      const ground=groundHeight(g.pos)+0.13;
      if (g.pos.y<ground){ g.pos.y=ground; g.vel.y=Math.abs(g.vel.y)>1.6?-g.vel.y*0.45:0;
        g.vel.x*=0.72; g.vel.z*=0.72; }
      g.pos.x=clamp(g.pos.x,-ARENA+0.13,ARENA-0.13);
      g.pos.z=clamp(g.pos.z,-ARENA+0.13,ARENA-0.13);
      if (g.fuse<=0){
        this.grenades.splice(i,1);
        const owner=this.slots[g.owner];
        this.broadcast({t:'explodeFx',x:g.pos.x,y:g.pos.y,z:g.pos.z});
        for (const s of this.slots){
          if (!s.alive) continue;
          if (owner&&s!==owner&&s.team===owner.team) continue;
          const d=Math.hypot(g.pos.x-s.pos.x,g.pos.y-(s.pos.y+1),g.pos.z-s.pos.z);
          if (d>6.5) continue;
          if (!losClear({x:g.pos.x,y:g.pos.y-1.5,z:g.pos.z},s.pos)) continue;
          const dmg=Math.round(88+(14-88)*Math.pow(clamp(d/6.5,0,1),1.25));
          this.damage(s,dmg,false,s===owner?null:owner);
        }
      }
    }
    this.groundWeapons=this.groundWeapons.filter(g=>g.expiresAt>this.elapsed);
    this.history.push({t:this.elapsed,e:this.slots.map(s=>({
      x:s.pos.x,y:s.pos.y,z:s.pos.z,crouch:s.crouch,alive:s.alive}))});
    while (this.history.length&&this.history[0].t<this.elapsed-1) this.history.shift();
    this.broadcast(this.snapshot());
  }
  snapshot(){
    return { t:'snap', st:+this.elapsed.toFixed(3),
      timeLeft:Math.max(0,this.timeLeft),
      scores:this.scores, phase:this.phase, humans:this.humans(),
      gw:this.groundWeapons.map(g=>[g.id,g.weapon,g.mag,g.reserve,
        +g.x.toFixed(2),+g.y.toFixed(2),+g.z.toFixed(2)]),
      e:this.slots.map(s=>[s.slot,s.team,s.name,s.human?1:0,
        +s.pos.x.toFixed(3),+s.pos.y.toFixed(3),+s.pos.z.toFixed(3),
        +s.yaw.toFixed(3),Math.ceil(s.hp),s.alive?1:0,
        s.kills,s.deaths,s.crouch?1:0,s.weapon,s.inputSeq||0,
        s.act||0,s.actSeq||0,
        +Math.max(0,this.elapsed-(s.actAt||0)).toFixed(3),
        +(s.actDur||0).toFixed(3)]) };
  }
}
