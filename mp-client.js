
// ---------- Multiplayer satu room (tahap 1) ----------
// Server Durable Object otoritatif; klien prediksi gerakan sendiri,
// interpolasi pemain/bot lain dari snapshot 20 Hz.
const MP = { active:false, ws:null, slot:-1, team:'ally', name:'',
  botBySlot:new Map(), lastInputAt:0, joining:false, snapshots:[],
  viewAt:0, inputSeq:0, predicted:new Map(), correction:{x:0,y:0,z:0} };
const mpEsc = s => String(s).replace(/[&<>"']/g,
  c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let mpToastTimer = null;
function mpToast(text){
  const el = $('mp-toast'); if (!el) return;
  el.textContent = text; el.classList.add('show');
  clearTimeout(mpToastTimer);
  mpToastTimer = setTimeout(()=> el.classList.remove('show'), 4200);
}
function mpSend(obj){
  if (MP.ws && MP.ws.readyState === 1) MP.ws.send(JSON.stringify(obj));
}
async function mpJoinFlow(){
  if (MP.joining) return;
  const input = $('mp-name');
  let name = (input.value || '').trim().slice(0,16);
  if (!name) name = 'Pemain' + Math.floor(100 + Math.random()*900);
  input.value = name;
  try { localStorage.setItem('sigap-name', name); } catch(e) {}
  MP.name = name; MP.joining = true;
  $('btn-mp').textContent = 'MENGHUBUNGI ROOM…';
  let st = null;
  try {
    const r = await fetch('/api/room/status', {cache:'no-store'});
    if (r.ok) st = await r.json();
  } catch(e) {}
  MP.joining = false;
  $('btn-mp').textContent = 'MAIN MULTIPLAYER';
  if (!st){
    $('mp-status').textContent =
      'Server multiplayer tidak terjangkau. Mode bot offline tetap bisa dimainkan tombol MAIN.';
    return;
  }
  // Konfirmasi masuk room aktif: keadaan match ditampilkan dulu.
  const mm = Math.floor(st.timeLeft/60), ss = String(st.timeLeft%60).padStart(2,'0');
  $('mp-confirm-desc').innerHTML = st.humans > 0
    ? 'Match sedang berjalan. Kamu akan masuk <b>sekarang</b> menggantikan satu bot.'
    : 'Room kosong, match baru menunggumu. Bot mengisi slot lain sampai ada manusia lain masuk.';
  $('mp-confirm-stats').innerHTML =
    '<div><b>' + st.scores.ally + ' — ' + st.scores.enemy + '</b><small>SKOR BIRU — MERAH</small></div>' +
    '<div><b>' + mm + ':' + ss + '</b><small>SISA WAKTU</small></div>' +
    '<div><b>' + st.humans + ' / 10</b><small>MANUSIA DI ROOM</small></div>';
  $('mp-confirm-players').textContent = st.players.length
    ? 'Di dalam: ' + st.players.map(p=>p.name).join(', ') : '';
  $('mp-confirm').classList.remove('hidden');
}
function mpConnect(){
  $('mp-confirm').classList.add('hidden');
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(proto + '//' + location.host +
    '/api/room/ws?name=' + encodeURIComponent(MP.name));
  MP.ws = ws;
  ws.onmessage = ev => {
    let msg; try { msg = JSON.parse(ev.data); } catch(e) { return; }
    mpOnMessage(msg);
  };
  ws.onclose = () => {
    if (MP.active){
      MP.active = false;
      mpToast('Koneksi multiplayer terputus');
      if (state === 'playing'){
        state = 'menu'; document.body.classList.remove('playing');
        if (document.pointerLockElement) document.exitPointerLock();
        $('menu').classList.remove('hidden');
      }
    }
  };
  ws.onerror = () => {
    $('mp-status').textContent =
      'Gagal tersambung ke room. Coba lagi, atau main mode bot offline.';
  };
}
function mpDisconnect(){
  if (MP.ws){ try { MP.ws.close(); } catch(e) {} MP.ws = null; }
  MP.active = false;
}
function mpStartLocal(welcome){
  MP.slot = welcome.slot; MP.team = welcome.team; MP.active = true;
  MP.snapshots.length = 0; MP.predicted.clear();
  MP.correction = {x:0,y:0,z:0}; MP.viewAt = 0;
  selectMode('tdm');
  startRound();
  if (typeof welcome.yaw === 'number'){ player.yaw = welcome.yaw; player.pitch = 0; }
  // Petakan 9 slot lain ke 9 visual bot yang sudah ada.
  MP.botBySlot.clear();
  let bi = 0;
  for (let slot=0; slot<10; slot++){
    if (slot === MP.slot) continue;
    const visual=bots[bi++]; visual.mpSlot=slot; MP.botBySlot.set(slot, visual);
  }
  $('match-label').textContent = 'MULTIPLAYER · SATU ROOM';
  centerMsg('MULTIPLAYER — KAMU ' + (MP.team==='ally' ? 'TIM BIRU' : 'TIM MERAH'));
  mpToast('Kamu masuk menggantikan bot ' + welcome.replaced);
  if (welcome.snapshot) mpApplySnapshot(welcome.snapshot, true);
}
function mpApplySnapshot(snap, snapNow=false){
  if (!MP.active) return;
  if (typeof snap.st === 'number'){
    MP.snapshots.push(snap);
    while (MP.snapshots.length > 40 ||
           (MP.snapshots.length > 2 && MP.snapshots[0].st < snap.st - 1))
      MP.snapshots.shift();
  }
  timeLeft = snap.timeLeft;
  TEAMS.ally.score = snap.scores[MP.team];
  TEAMS.enemy.score = snap.scores[MP.team==='ally' ? 'enemy' : 'ally'];
  for (const e of snap.e){
    const [slot,team,name,human,x,y,z,yaw,hp,alive,kills,deaths,crouch,weapon,ack] = e;
    if (slot === MP.slot){
      playerStats.kills = kills; playerStats.deaths = deaths;
      const wasAlive = player.alive;
      player.hp = hp;
      if (alive && !wasAlive){ /* respawn ditangani event respawn */ }
      if (!alive && wasAlive){
        player.alive = false; gun.visible = false; firing = false;
        centerMsg('KAMU TUMBANG — respawn…');
      }
      // Rekonsiliasi berbasis ack input: bandingkan posisi server dengan
      // prediksi klien pada input yang sama, lalu serap selisihnya
      // bertahap di mpFrame (tanpa lompatan 35% tiap snapshot).
      const drift = Math.hypot(player.pos.x-x, player.pos.z-z);
      if (alive && (snapNow || drift > 3.5)){
        player.pos.set(x,y,z); MP.correction = {x:0,y:0,z:0};
      } else if (alive){
        const pred = MP.predicted.get(ack);
        const ex = pred ? x-pred.x : x-player.pos.x;
        const ey = pred ? y-pred.y : y-player.pos.y;
        const ez = pred ? z-pred.z : z-player.pos.z;
        if (Math.hypot(ex,ez) > 0.03)
          MP.correction = {x:ex,y:ey,z:ez};
        for (const seq of MP.predicted.keys())
          if (seq <= ack) MP.predicted.delete(seq);
      }
      continue;
    }
    const b = MP.botBySlot.get(slot);
    if (!b) continue;
    b.active = true;
    b.team = team === MP.team ? 'ally' : 'enemy';
    b.name = human ? name + ' ★' : name;
    b.kills = kills; b.deaths = deaths; b.hp = hp;
    b.mpHuman = !!human; b.mpCrouch = !!crouch;
    if (alive && !b.alive){
      b.alive = true; b.group.visible = true; b.group.rotation.x = 0;
      b.pos.set(x,y,z); b.yaw = yaw;
      if (b.rig && b.rig.Pinggul) b.rig.Pinggul.position.y = b.rig.tinggiAwal;
    }
    if (!alive && b.alive){ b.alive = false; b.deathT = 0; }
    b.mpTarget = {x,y,z,yaw};
    if (snapNow){ b.pos.set(x,y,z); b.yaw = yaw; }
    b.group.visible = true;
  }
  updateHUD();
}
function mpOnMessage(msg){
  if (msg.t === 'welcome'){ mpStartLocal(msg); return; }
  if (!MP.active) return;
  if (msg.t === 'snap'){ mpApplySnapshot(msg); return; }
  if (msg.t === 'toast'){ mpToast(msg.text); return; }
  if (msg.t === 'feed'){ feed(mpEsc(msg.text)); return; }
  if (msg.t === 'kill'){
    const aColor = msg.attackerTeam === MP.team ? '#6bc5f9' : '#ff7a59';
    const vColor = msg.victimTeam === MP.team ? '#6bc5f9' : '#ff7a59';
    feed('<span style="color:' + aColor + '">' + mpEsc(msg.attacker) + '</span> ▸ ' +
         '<span style="color:' + vColor + '">' + mpEsc(msg.victim) + '</span>' +
         (msg.head ? ' <span style="color:#ffd23f">HEADSHOT</span>' : ''));
    if (msg.attackerSlot === MP.slot){
      sfx.kill();
      centerMsg(msg.head ? 'HEADSHOT!' : 'MUSUH TUMBANG!');
    }
    updateHUD(); return;
  }
  if (msg.t === 'hit'){
    shotsHit++;
    const b = MP.botBySlot.get(msg.victim);
    if (b) spawnDamageText(b, new THREE.Vector3(msg.x,msg.y,msg.z),
      msg.dmg, msg.head, msg.killed);
    const hm = $('hitmarker');
    hm.style.opacity = '1';
    hm.style.transform = 'translate(-50%,-50%) rotate(45deg) scale(' +
      (msg.killed ? 1.5 : 1) + ')';
    hm.style.setProperty('--hm', msg.killed ? '#ff4030' : '#ffd23f');
    setTimeout(()=> hm.style.opacity = '0', msg.killed ? 220 : 90);
    sfx.hit(); return;
  }
  if (msg.t === 'hurt'){
    player.hp = msg.hp; player.lastHurt = elapsed;
    const dx = msg.fx - player.pos.x, dz = msg.fz - player.pos.z;
    const rel = angDiff(Math.atan2(-dx,-dz), player.yaw);
    const el = $('dmgdir');
    el.style.transition = 'none';
    el.style.transform = 'rotate(' + (-rel*180/Math.PI) + 'deg)';
    el.style.opacity = '1';
    requestAnimationFrame(()=>{ el.style.transition = 'opacity .5s';
      setTimeout(()=> el.style.opacity = '0', 120); });
    $('damage').style.opacity = '1';
    setTimeout(()=> $('damage').style.opacity = '0', 160);
    sfx.hurt(); updateHUD(); return;
  }
  if (msg.t === 'respawn'){
    player.pos.set(msg.x, 0, msg.z); player.vel.set(0,0,0);
    player.yaw = msg.yaw; player.pitch = 0;
    player.hp = 100; player.alive = true;
    MP.correction = {x:0,y:0,z:0}; MP.predicted.clear();
    player.grenades = GRENADE.countPerLife;
    resetWeaponState(); gun.visible = true;
    sfx.respawn(); centerMsg('RESPAWN!'); updateHUD(); return;
  }
  if (msg.t === 'shotFx'){
    if (msg.slot === MP.slot) return;
    const b = MP.botBySlot.get(msg.slot);
    if (b) b.lastShotAt = elapsed;
    tracer(new THREE.Vector3(...msg.from), new THREE.Vector3(...msg.to),
      b && b.team === 'ally' ? 0x6bc5f9 : 0xffd23f);
    return;
  }
  if (msg.t === 'grenadeFx'){
    if (msg.slot === MP.slot) return;
    const mesh = grenadeMesh();
    const pos = new THREE.Vector3(...msg.from);
    const dir = new THREE.Vector3(...msg.dir);
    const vel = dir.multiplyScalar(GRENADE.throwSpeed * msg.power);
    vel.y += GRENADE.upBoost * (0.7 + msg.power*0.45);
    grenades.push({mesh, pos, vel, fuse:GRENADE.fuse, bounces:0, mpVisual:true});
    return;
  }
  if (msg.t === 'explodeFx'){
    explodeGrenade(new THREE.Vector3(msg.x,msg.y,msg.z));
    return;
  }
  if (msg.t === 'matchEnd'){
    const mine = msg.scores[MP.team];
    const foe = msg.scores[MP.team==='ally' ? 'enemy' : 'ally'];
    centerMsg(mine > foe ? 'MENANG! ' + mine + '—' + foe
      : mine === foe ? 'SERI ' + mine + '—' + foe
      : 'KALAH ' + mine + '—' + foe);
    mpToast('Match selesai ' + mine + '—' + foe + ' · match baru mulai sebentar lagi');
    return;
  }
  if (msg.t === 'matchStart'){
    shotsFired = 0; shotsHit = 0;
    $('killfeed').innerHTML = '';
    centerMsg('MATCH BARU — RONDE MULAI!');
    return;
  }
}
// Dipanggil tiap frame saat MP aktif: kirim input 30 Hz, interpolasi
// visual pemain lain dari buffer snapshot, animasi jalan prosedural.
function mpFrame(dt){
  const now = performance.now();
  // Serap koreksi rekonsiliasi sedikit demi sedikit agar tidak bergetar.
  const corr = MP.correction;
  if (corr && (corr.x || corr.y || corr.z)){
    const f = 1 - Math.exp(-dt*8);
    player.pos.x += corr.x*f; player.pos.y += corr.y*f; player.pos.z += corr.z*f;
    corr.x *= 1-f; corr.y *= 1-f; corr.z *= 1-f;
    if (Math.hypot(corr.x,corr.z) < 0.005) MP.correction = {x:0,y:0,z:0};
  }
  if (now - MP.lastInputAt >= 33){
    MP.lastInputAt = now;
    let ix = 0, iz = 0;
    if (keys['KeyW'] || keys['ArrowUp']) iz -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) iz += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
    if (IS_TOUCH){ ix += touchMove.x; iz += touchMove.y; }
    const seq = ++MP.inputSeq;
    MP.predicted.set(seq,{x:player.pos.x,y:player.pos.y,z:player.pos.z});
    if (MP.predicted.size > 90)
      MP.predicted.delete(MP.predicted.keys().next().value);
    mpSend({t:'input', seq, ix, iz, yaw:player.yaw, pitch:player.pitch,
      jump:!!keys['Space'], crouch:crouchT > 0.5, ads:adsT,
      slot:activeSlot, weapon:currentWeapon.name});
  }
  // Render pemain lain 100 ms di belakang snapshot terbaru: gerakannya
  // interpolasi linear antar-snapshot, bukan mengejar target terbaru
  // secara eksponensial (sumber jitter lama).
  const snaps = MP.snapshots;
  let snapA = null, snapB = null, snapF = 0;
  if (snaps.length){
    const latest = snaps[snaps.length-1];
    MP.viewAt = Math.max(0, latest.st - 0.10);
    snapA = snaps[0]; snapB = latest;
    for (let i=1;i<snaps.length;i++){
      if (snaps[i].st >= MP.viewAt){ snapA = snaps[i-1]; snapB = snaps[i]; break; }
    }
    snapF = snapB.st > snapA.st
      ? Math.max(0,Math.min(1,(MP.viewAt-snapA.st)/(snapB.st-snapA.st))) : 1;
  }
  for (const b of MP.botBySlot.values()){
    if (!b.mpTarget) continue;
    const beforeX = b.pos.x, beforeZ = b.pos.z;
    if (!b.alive){
      b.deathT += dt;
      const fallT = Math.min(1, b.deathT / 0.55);
      b.group.rotation.x = -1.5 * (1 - Math.pow(1-fallT,3));
      if (b.deathT > 1.6) b.pos.y -= dt * 0.9;
      continue;
    }
    b.group.rotation.x = 0;
    if (snapA && snapB){
      const ea = snapA.e[b.mpSlot], eb = snapB.e[b.mpSlot];
      if (ea && eb){
        b.pos.x = ea[4] + (eb[4]-ea[4])*snapF;
        b.pos.y = ea[5] + (eb[5]-ea[5])*snapF;
        b.pos.z = ea[6] + (eb[6]-ea[6])*snapF;
        b.yaw = ea[7] + angDiff(eb[7],ea[7])*snapF;
      }
    } else {
      const k = 1 - Math.exp(-dt*14);
      b.pos.x += (b.mpTarget.x - b.pos.x) * k;
      b.pos.y += (b.mpTarget.y - b.pos.y) * k;
      b.pos.z += (b.mpTarget.z - b.pos.z) * k;
      b.yaw += angDiff(b.mpTarget.yaw, b.yaw) * (1 - Math.exp(-dt*12));
    }
    b.group.rotation.y = b.yaw;
    const moved = Math.hypot(b.pos.x-beforeX, b.pos.z-beforeZ);
    b.movedDist = moved;
    if (dt > 0 && moved > 0.0001)
      b.moveDir.set((b.pos.x-beforeX)/moved, 0, (b.pos.z-beforeZ)/moved);
    b.aimT = Math.min(1, b.aimT + dt*4);
    b.recoilT = Math.max(0, b.recoilT - dt*6);
    b.flinchT = Math.max(0, b.flinchT - dt*4.5);
    if (b.rig){
      const kecepatan = dt > 0 ? moved/dt : 0;
      b.fase += kecepatan * dt * (Math.PI*2/1.5);
      const target = Math.min(kecepatan/4, 1);
      b.bobot += (target-b.bobot) * Math.min(dt*10,1);
      const fase=b.fase, bobot=b.bobot;
      const sy=Math.sin(b.yaw), cy=Math.cos(b.yaw), halus=Math.min(dt*8,1);
      const majuKini = -(b.moveDir.x*sy + b.moveDir.z*cy);
      const sampingKini = b.moveDir.x*cy - b.moveDir.z*sy;
      b.arahMaju = (b.arahMaju||0) + (majuKini-(b.arahMaju||0))*halus;
      b.arahSamping = (b.arahSamping||0) + (sampingKini-(b.arahSamping||0))*halus;
      const r=b.rig, aim=b.aimT, fl=b.flinchT, rec=b.recoilT;
      for (const [sisi,geser] of [['Kiri',0],['Kanan',Math.PI]]){
        const p=fase+geser;
        const paha=r['Paha'+sisi], betis=r['Betis'+sisi];
        const lengan=r['Lengan'+sisi], lenganBawah=r['LenganBawah'+sisi];
        const maju=b.arahMaju, samping=Math.abs(b.arahSamping);
        const buka=(0.5+0.5*Math.sin(fase))*0.28*samping*bobot;
        if (paha){ paha.rotation.x=-Math.sin(p)*0.7*maju*bobot;
                   paha.rotation.z=sisi==='Kiri'?buka:-buka; }
        if (betis) betis.rotation.x=(0.1+Math.max(0,Math.cos(p))*(1.2-0.6*samping))*bobot;
        if (lengan){ lengan.rotation.x=(sisi==='Kiri'?-0.95:0)-rec*0.08-fl*0.2;
                     lengan.rotation.z=sisi==='Kiri'?-0.6:0.6; }
        if (lenganBawah) lenganBawah.rotation.x=(sisi==='Kiri'?-0.55:-1.7)-fl*0.15;
      }
      if (r.Pinggul){
        r.Pinggul.position.y = r.tinggiAwal + Math.abs(Math.cos(fase))*0.04*bobot;
        r.Pinggul.rotation.set(0,0,0);
      }
      const lean=0.12*bobot+aim*0.05-rec*0.05-fl*0.22+
        Math.sin(elapsed*2+b.i*1.7)*0.015*(1-bobot);
      if (r.Badan){
        r.Badan.rotation.x=lean;
        r.Badan.rotation.y=Math.sin(fase)*0.1*bobot;
        r.Badan.rotation.z=Math.sin(fase)*0.055*bobot;
      }
      if (r.Kepala){
        r.Kepala.rotation.x=-lean*0.65+fl*0.25;
        r.Kepala.rotation.z=-Math.sin(fase)*0.033*bobot;
        r.Kepala.rotation.y=aim*0.05;
      }
      r.root.position.y=-fl*0.04;
    } else if (b.group.children[0]){
      b.bobPhase += dt*9;
      b.group.children[0].position.y = 0.38 + Math.abs(Math.sin(b.bobPhase))*0.07;
    }
  }
}
(function mpInit(){
  const nameInput = $('mp-name');
  if (nameInput){
    try { nameInput.value = localStorage.getItem('sigap-name') || ''; } catch(e) {}
  }
  $('btn-mp').addEventListener('click', mpJoinFlow);
  $('mp-confirm-yes').addEventListener('click', mpConnect);
  $('mp-confirm-no').addEventListener('click', ()=>
    $('mp-confirm').classList.add('hidden'));
})();
