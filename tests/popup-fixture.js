const scenarios = ['missing','invalidated','old','healthy','race-extract','race-region','quota','refresh-fail','switch-tab','unsupported','preview-updated','preview-quota'];
const results = new Map();
function report() {
  const complete=results.size===scenarios.length;
  document.getElementById('results').textContent =
    (complete ? ([...results.values()].every(r=>r.ok)?'PASS':'FAIL') : 'RUNNING') + ` ${results.size}/${scenarios.length} popup cases\n` +
    [...results.values()].map(r=>(r.ok?'PASS ':'FAIL ')+r.scenario+(r.error?': '+r.error:'')).join('\n');
}
window.addEventListener('message',event=>{
  if(event.data?.type!=='popup-test' || !scenarios.includes(event.data.scenario))return;
  results.set(event.data.scenario,event.data);report();
});
for (const name of scenarios) {
  const frame=document.createElement('iframe');frame.src='popup-case.html?case='+name;
  frame.width='360';frame.height='700';document.getElementById('cases').append(frame);
}
setTimeout(()=>{
  for(const name of scenarios)if(!results.has(name))results.set(name,{scenario:name,ok:false,error:'No result'});
  report();
},5000);
