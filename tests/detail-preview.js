window.addEventListener('message',event=>{
  if(event.data?.type!=='detail-preview')return;
  const {width,contentWidth}=event.data;
  document.getElementById('results').textContent=(width===375&&contentWidth<=width?'PASS':'FAIL')+' detail 375px: '+width+'/'+contentWidth;
});
