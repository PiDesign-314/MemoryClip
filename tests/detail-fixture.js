(async()=>{
  const pause=()=>new Promise(resolve=>setTimeout(resolve,5));
  const until=async fn=>{for(let i=0;i<1000;i++){if(fn())return;await pause();}throw Error('Timed out');};
  const get=id=>document.getElementById(id),results=[];
  const assert=(ok,text)=>{if(!ok)throw Error(text);};
  const query=new URLSearchParams(location.search),id=query.get('id');
  try{
    if(query.has('preview')){
      await until(()=>!get('detail-layout').hidden);
      parent.postMessage({type:'detail-preview',width:innerWidth,contentWidth:document.documentElement.scrollWidth},'*');return;
    }
    if(id==='missing'){
      await until(()=>get('page-error').textContent.includes('不存在'));
      assert(get('detail-layout').hidden,'missing memory exposed content');results.push('PASS missing memory');
    }else{
      await until(()=>!get('detail-layout').hidden);
      assert(get('memory-title').textContent && get('memory-time').textContent.includes('保存于'),'missing metadata');results.push('PASS title source and time');
      assert(get('saved-content-section').open===false && get('summary-origin').textContent.startsWith('本地'),'raw text is collapsed and local summary identified');
      assert(get('source-logo').getAttribute('src').includes('/extension/icons/sites/website.svg'),'local website icon URL');
      get('source-logo').src='data:image/png;base64,AAAA';
      get('source-logo').dispatchEvent(new Event('error'));
      assert(get('source-logo').src.includes('/extension/icons/sites/website.svg'),'missing favicon fallback');results.push('PASS source favicon and fallback');
      assert(getComputedStyle(get('memory-summary')).backgroundColor==='rgb(245, 245, 247)','summary not grey');
      const previewRect=document.querySelector('.preview-panel').getBoundingClientRect(),articleRect=document.querySelector('.memory-article').getBoundingClientRect();
      assert(previewRect.bottom<=articleRect.top+1 && Math.abs(previewRect.left-articleRect.left)<1,'not single column');results.push('PASS Apple grey summary and single column');
      if(id==='legacy'){
        assert(!get('web-preview').hidden && get('web-preview-cover').hidden && get('preview-enlarge').hidden && get('preview-empty').hidden && get('preview-legacy').hidden,'legacy preview');
        assert(get('saved-content').textContent.includes('旧记忆'),'legacy content');results.push('PASS old text-only record');
      }else{
        assert(!get('web-preview').hidden && !get('web-preview-cover').hidden && get('web-preview-image').src.startsWith('data:image/png'),'link cover preview');results.push('PASS Notion-style link preview');
        assert(get('preview-enlarge').hidden,'page still shows a screenshot panel');
        assert(get('web-preview-host').textContent==='example.org' && get('web-preview-title').textContent.length>0 && get('web-preview-desc').textContent.length>0,'link preview metadata');results.push('PASS link preview metadata');
        const pageMemory=memory;
        memory={...pageMemory,points:['要点一','要点二','要点三']};renderSummary();
        assert(get('memory-summary').hidden&&!get('memory-points').hidden&&get('memory-points').children.length===3,'AI points missing');
        memory=pageMemory;renderSummary();
        results.push('PASS AI points render as a list');
        assert(get('memory-media').getAttribute('aria-label')==='网页','page media icon');
        memory={...pageMemory,mediaKind:'video'};render();
        assert(get('memory-media').getAttribute('aria-label')==='视频','video media icon');
        memory={...pageMemory,mediaKind:undefined,url:'https://www.bilibili.com/video/BV1xx411c7mD'};render();
        assert(get('memory-media').getAttribute('aria-label')==='视频','legacy video link should look like a video');
        memory={...pageMemory,mediaKind:undefined,url:'https://www.xiaohongshu.com/explore/66f'};render();
        assert(get('memory-media').getAttribute('aria-label')==='图片','legacy picture post should look like an image');
        memory={...pageMemory,mediaKind:undefined,url:'https://www.zhihu.com/question/1'};render();
        assert(get('memory-media').getAttribute('aria-label')==='网页','article page keeps the page icon');
        results.push('PASS legacy records follow the link content type');
        memory=pageMemory;render();
        memory={...pageMemory,url:'https://127.0.0.1:9/embed-check'};previewMode='card';renderPreview();
        get('preview-mode').querySelector('button[data-mode="embed"]').click();
        await new Promise(resolve=>setTimeout(resolve,20));
        assert(!get('web-embed').hidden && get('web-preview').hidden,'embed mode not shown');
        assert(get('web-embed-frame').getAttribute('src')==='https://127.0.0.1:9/embed-check','wrong embed source');
        assert(detailMock.data.previewSettings.embed===true,'embed preference not persisted');
        get('preview-mode').querySelector('button[data-mode="card"]').click();
        await new Promise(resolve=>setTimeout(resolve,20));
        assert(get('web-embed').hidden && !get('web-preview').hidden,'card mode not restored');
        assert(detailMock.data.previewSettings.embed===false,'card preference not persisted');
        results.push('PASS inline embed toggle and preference');
        memory=pageMemory;previewMode='card';renderPreview();
        memory={...pageMemory,previewOrigin:'capture'};renderPreview();
        assert(!get('preview-legacy').hidden && get('web-preview-cover').hidden,'old screenshot should not be the hero');
        get('preview-legacy').click();assert(get('preview-dialog').open,'screenshot dialog');get('close-preview').click();results.push('PASS legacy screenshot behind explicit action');
        memory={...pageMemory,type:'region',image:pageMemory.previewImage,previewImage:null};renderPreview();
        assert(!get('preview-enlarge').hidden && get('web-preview').hidden && get('preview-mode').hidden,'region lost its image panel');results.push('PASS region keeps its own image panel');
        memory=pageMemory;renderPreview();
        const original=get('saved-content-section');
        assert(!original.hidden&&!original.open,'saved content should be collapsed');
        original.querySelector('summary').click();
        assert(original.open,'saved content did not open');
        memory={...pageMemory,analysisDetail:'先说明关键机制。\n\n再介绍使用场景。',analysisSource:'live'};
        renderAnalysis();
        assert(get('analysis-detail').children.length===2&&get('detail-origin').textContent==='基于原网页','AI detail or provenance missing');
        memory=pageMemory;renderAnalysis();results.push('PASS generated detail and on-demand original text');
        const links=[...get('related-list').querySelectorAll('a')];
        assert(links.some(link=>link.href.includes('related'))&&!links.some(link=>link.href.includes('unrelated')),'unrelated recommendation');results.push('PASS relevant memories only');
        assert(links.every(link=>link.classList.contains('memory-card')&&link.querySelector('.memory-preview')&&link.querySelector('.memory-source-name')&&link.querySelector('time')),'related card missing shared content');results.push('PASS related cards include preview source and time');
      }
      const note='测试新备注\n保留第二行';get('memory-note').value=note;get('memory-note').dispatchEvent(new Event('input'));
      get('save-note').click();await until(()=>get('note-status').textContent==='备注已保存。');
      assert(detailMock.data.memories.find(m=>m.id===id).note===note,'note not persisted');results.push('PASS persist multiline note');
      detailMock.fail=true;get('memory-note').value='本次失败的备注';get('memory-note').dispatchEvent(new Event('input'));get('save-note').click();
      await until(()=>get('note-status').textContent.includes('失败'));assert(get('memory-note').value==='本次失败的备注','lost draft');results.push('PASS failed note keeps draft');
      detailMock.fail=false;get('save-note').click();await until(()=>get('note-status').textContent==='备注已保存。');
      assert(!get('preview-kind')&&!get('preview-caption')&&!get('add-preview')&&!get('preview-file'),'manual preview UI still present');results.push('PASS automatic preview UI without extra labels');
      const originalMemory=memory;memory={...memory,previewImage:null,image:null,previewUrl:'https://example.org/post-cover.jpg'};renderPreview();
      assert(get('preview-enlarge').hidden,'remote cover should not load when viewing');
      assert(get('web-preview-cover').hidden,'remote cover must not appear in the link card');
      memory=originalMemory;renderPreview();results.push('PASS no remote cover or screenshot at view time');
      get('collection-select').value='work';get('collection-select').dispatchEvent(new Event('change'));await until(()=>get('collection-tags').textContent.includes('项目资料'));results.push('PASS collection toggle');
      get('copy-link').click();await until(()=>detailMock.copied.length===1);assert(detailMock.copied[0].startsWith('https://example.org/'),'wrong share link');results.push('PASS copy source link');
      detailMock.clipboardFails=true;get('copy-link').click();await until(()=>!get('copy-fallback').hidden);results.push('PASS clipboard fallback');
      assert(document.documentElement.scrollWidth<=innerWidth,'horizontal overflow');results.push('PASS detail layout width');
      const stored=detailMock.data.memories.find(item=>item.id===id);
      if(stored.previewImage){detailMock.data.memoryAssets={[id]:{previewImage:stored.previewImage}};delete stored.previewImage;detailMock.change({memoryAssets:{newValue:detailMock.data.memoryAssets}},'local');await new Promise(r=>setTimeout(r,10));assert(!get('web-preview-cover').hidden,'split asset disappeared on storage event');results.push('PASS split local images survive live storage refresh');}
      detailMock.data.memories=detailMock.data.memories.filter(item=>item.id!==id);
      detailMock.change({memories:{newValue:detailMock.data.memories}},'local');await until(()=>get('detail-layout').hidden);
      assert(get('detail-layout').hidden&&get('page-error').textContent.includes('已被移除'),'removed memory remains visible');results.push('PASS live removal reflected in detail');
    }
    get('test-results').hidden=false;get('test-results').textContent='PASS '+results.length+' detail cases\n'+results.join('\n');
  }catch(error){get('test-results').hidden=false;get('test-results').textContent='FAIL '+error.message+'\n'+results.join('\n');}
})();
