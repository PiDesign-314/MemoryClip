(async()=>{
  const get=id=>document.getElementById(id),results=[];
  const assert=(ok,text)=>{if(!ok)throw Error(text);};
  const until=async fn=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('Timed out');};
  const query=new URLSearchParams(location.search);
  if(query.has('preview'))return;
  try{
    await until(()=>get('export-help').textContent!=='正在读取内容…');
    assert(!get('include-note').checked && !get('print-document').textContent.includes('仅用于测试的个人备注'),'private note exported by default');results.push('PASS note private by default');
    assert(get('markdown-text').value.includes('保存的内容')&&get('markdown-text').value.includes('https://example.org/'),'missing source or content');results.push('PASS Markdown metadata and body');
    get('include-note').checked=true;get('include-note').dispatchEvent(new Event('change'));
    assert(get('markdown-text').value.includes('仅用于测试的个人备注')&&get('print-document').textContent.includes('仅用于测试的个人备注'),'include note option');results.push('PASS opt-in note');
    get('include-note').checked=false;get('include-note').dispatchEvent(new Event('change'));
    if(query.get('format')==='markdown'){
      assert(!get('download-markdown').hidden && get('print-document').hidden,'wrong mode');
      get('copy-markdown').click();await until(()=>detailMock.copied.length===1);assert(detailMock.copied[0].startsWith('# '),'wrong copied Markdown');results.push('PASS Markdown copy');
      detailMock.clipboardFails=true;get('copy-markdown').click();await until(()=>get('export-status').textContent.includes('手动复制'));results.push('PASS Markdown copy fallback');
      get('download-markdown').click();await until(()=>detailMock.downloaded.length===1);
      const download=detailMock.downloaded[0],body=await (await fetch(download.url)).text();
      assert(download.name.endsWith('.md')&&body===get('markdown-text').value,'downloaded file differs from preview');
      assert(!body.includes('仅用于测试的个人备注'),'private note leaked into download');results.push('PASS Markdown download bytes and filename');
    }else{
      assert(!get('print-memory').hidden && !get('print-document').hidden,'missing PDF preview');
      get('print-memory').click();assert(detailMock.printed===1,'print not invoked');results.push('PASS native print action');
      assert(get('print-document').querySelector('img'),'PDF preview image missing');results.push('PASS PDF snapshot included');
    }
    get('test-results').hidden=false;get('test-results').textContent='PASS '+results.length+' export cases\n'+results.join('\n');
  }catch(error){get('test-results').hidden=false;get('test-results').textContent='FAIL '+error.message+'\n'+results.join('\n');}
})();
