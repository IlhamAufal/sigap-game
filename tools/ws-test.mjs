const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function client(name){
  const ws=new WebSocket('wss://game.faalsight.web.id/api/room/ws?name='+name);
  const c={ws,msgs:[],name};
  ws.onmessage=e=>c.msgs.push(JSON.parse(e.data));
  return new Promise((res,rej)=>{ws.onopen=()=>res(c);ws.onerror=rej;});
}
const a=await client('TesSatu');
await sleep(2500);
console.log('status mid-game',JSON.stringify(await (await fetch('https://game.faalsight.web.id/api/room/status')).json()));
const b=await client('TesDua');
await sleep(1500);
const wa=a.msgs.find(m=>m.t==='welcome'), wb=b.msgs.find(m=>m.t==='welcome');
console.log('A welcome slot/team/yaw',wa.slot,wa.team,wa.yaw);
console.log('B welcome slot/team/yaw/replaced',wb.slot,wb.team,wb.yaw,wb.replaced);
console.log('A toasts',a.msgs.filter(m=>m.t==='toast').map(m=>m.text));
console.log('snaps A/B',a.msgs.filter(m=>m.t==='snap').length,b.msgs.filter(m=>m.t==='snap').length);
a.ws.send(JSON.stringify({t:'input',ix:0,iz:-1,yaw:0,pitch:0,slot:'primary',weapon:'M4'}));
await sleep(1000);
const snap=a.msgs.filter(m=>m.t==='snap').at(-1);
console.log('A pos after forward input',snap.e[wa.slot].slice(4,7),'humans',snap.humans);
a.ws.close(); b.ws.close();
await sleep(600);
console.log('status after leave',JSON.stringify(await (await fetch('https://game.faalsight.web.id/api/room/status')).json()));
