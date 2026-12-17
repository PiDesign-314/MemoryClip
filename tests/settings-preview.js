const results={};
window.addEventListener('message',event=>{
  if(event.data?.type!=='settings-preview')return;
  const {width,contentWidth,hash}=event.data;
  const view=hash==='#model'?'模型子页面':hash==='#appearance'?'外观子页面':hash==='#shortcuts'?'快捷键子页面':'设置列表';
  results[view]=(width===375 && contentWidth<=width?'PASS':'FAIL')+' '+view+' 375px: '+width+'/'+contentWidth;
  document.getElementById('results').textContent=Object.values(results).join('\n');
});
