const results={};
window.addEventListener('message',event=>{
  if(event.data?.type!=='library-preview')return;
  const {width,contentWidth,view}=event.data;
  const label=view==='folder'?'library folder':'library';
  results[label]=(width===375&&contentWidth<=width?'PASS':'FAIL')+' '+label+' 375px: '+width+'/'+contentWidth;
  document.getElementById('results').textContent=Object.values(results).join('\n');
});
