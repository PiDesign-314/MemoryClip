(async()=>{
  for(let i=0;i<100;i++){
    if(document.querySelectorAll('.memory-card').length===4)break;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  const query=new URLSearchParams(location.search),result=document.getElementById('test-results'),results=[];
  const cachedIcon='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf6sAAAAASUVORK5CYII=';
  const sourceMemories=[
    {id:'xhs',type:'page',url:'https://www.xiaohongshu.com/explore/abc',title:'设计参考'},
    {id:'xhs-short',type:'region',url:'https://xhslink.com/a/abc',title:'画面参考'},
    {id:'bili',type:'page',url:'https://m.bilibili.com/video/BVabc',title:'视频参考'},
    {id:'bili-short',type:'page',url:'https://b23.tv/abc',title:'视频链接'},
    {id:'reactbits-pro',type:'page',url:'https://pro.reactbits.dev/particle-chart',title:'Particle Chart'},
    {id:'reactbits-icon',type:'page',url:'https://www.reactbits.dev/swipe-row',title:'Swipe Row',sourceIcon:cachedIcon,collectionIds:['design']},
    ...['foo','bar','zoo'].map(host=>({id:host,type:'page',url:'https://'+host+'.example/',title:host}))
  ];
  if(query.has('preview')||query.has('folder-preview')){
    const folderView=query.has('folder-preview');
    if(folderView){state.librarySettings={collectionView:'folder'};state.memories.push(...sourceMemories);render();}
    const scroll=Number(query.get('scroll')||0);
    if(scroll)setTimeout(()=>scrollTo(0,scroll),80);
    parent.postMessage({type:'library-preview',view:folderView?'folder':'list',width:innerWidth,contentWidth:document.documentElement.scrollWidth},'*');return;
  }
  if(query.has('suggest-preview')){
    state.aiSettings={enabled:true,endpoint:'https://example.com/v1/chat/completions',model:'mock',apiKey:'x'};
    document.getElementById('shelf-new').click();
    parent.postMessage({type:'library-preview',view:'suggestions',width:innerWidth},'*');return;
  }
  if(query.has('chat-preview')){
    const mode=query.get('chat-preview');
    const question=document.getElementById('chat-question');
    document.getElementById('chat-launcher').click();
    if(mode!=='compose'&&mode!=='selected'){
      question.value='把最近的 AI 应用和长沙旅游整理成一份行程';
      question.dispatchEvent(new Event('input'));
    }
    if(mode==='scope'||mode==='scoped'||mode==='selected')document.getElementById('chat-scope-trigger').click();
    if(mode==='scoped'||mode==='selected'){
      for(const id of ['design','work'])document.querySelector('.chat-scope-option[data-scope="'+id+'"]')?.click();
      if(mode==='scoped'){
        document.querySelector('.chat-scope-option[data-scope="work"]')?.focus();
        document.activeElement.blur();
      } else {
        document.getElementById('chat-scope-trigger').click();
        document.getElementById('chat-scope-trigger').blur();
      }
    }
    if(mode==='scope')document.activeElement.blur();
    if(mode==='conversation'||mode==='docked'){
      document.getElementById('chat-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
      if(mode==='docked')document.getElementById('chat-dock').click();
    }
    parent.postMessage({type:'library-preview',view:'chat-'+mode,width:innerWidth},'*');return;
  }
  if(query.has('select-preview')){
    document.getElementById('select-mode').click();
    document.querySelector('[data-memory-id="sample"]')?.click();
    document.querySelector('[data-memory-id="legacy"]')?.click();
    parent.postMessage({type:'library-preview',width:innerWidth,contentWidth:document.documentElement.scrollWidth},'*');return;
  }
  if(query.has('collect-preview')){
    document.getElementById('select-mode').click();
    document.querySelector('[data-memory-id="sample"]')?.click();
    document.getElementById('batch-collect').click();
    parent.postMessage({type:'library-preview',width:innerWidth,contentWidth:document.documentElement.scrollWidth},'*');return;
  }
  const assert=(ok,label)=>{if(!ok)throw Error(label);results.push('PASS '+label);};
  const wait=async check=>{for(let i=0;i<150;i++){if(check())return;await new Promise(r=>setTimeout(r,20));}throw Error('Timed out');};
  if(query.has('ask-preview')){
    try{
      await wait(()=>document.querySelector('.home-suggestion'));
      const card=document.querySelector('.home-suggestion');
      const question=card.dataset.question || card.querySelector('.home-suggestion-title').textContent;
      card.click();
      await wait(()=>document.querySelector('.chat-question'));
      const bubble=document.querySelector('.chat-question');
      const view=document.getElementById('memory-chat').dataset.view;
      const ok=view==='open'&&bubble.textContent===question;
      result.hidden=false;result.textContent=(ok?'PASS home card opens 问一问\n':'FAIL home card did not open 问一问\n')+
        'view='+view+'\ncard='+question+'\nbubble='+bubble.textContent;
    }catch(error){result.hidden=false;result.textContent='FAIL '+error.message;}
    return;
  }
  if(query.has('chat-test')){
    let step='start';
    (async()=>{
      const chatAssert=(ok,label)=>{if(!ok)throw Error(label);results.push('PASS '+label);};
      const root=document.getElementById('memory-chat'),reveal=document.getElementById('chat-composer-reveal');
      const input=document.getElementById('chat-question'),trigger=document.getElementById('chat-scope-trigger');
      const composer=document.getElementById('chat-composer');
      const scopePanel=document.getElementById('chat-scope-panel'),scopeOptions=document.getElementById('chat-scope-options');
      const options=()=>[...scopeOptions.querySelectorAll('.chat-scope-option')];
      const selected=()=>options().filter(row=>row.getAttribute('aria-pressed')==='true');
      const pointerDown=target=>target.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}));
      chatAssert(root.dataset.view==='collapsed'&&getComputedStyle(reveal).opacity==='0','chat starts as a single collapsed entry');
      chatAssert(document.querySelector('.chat-launcher-logo')?.src.includes('/icons/icon48.png'),'the entry uses the memory-clip logo');
      chatAssert(getComputedStyle(trigger).getPropertyValue('--ask-primary').trim()==='#0071e3','the entry shares the memory-clip primary token');
      document.getElementById('chat-launcher').click();
      await wait(()=>root.dataset.view==='compose'&&reveal.inert===false);
      await wait(()=>document.activeElement===input);
      chatAssert(document.activeElement===input,'expanding the composer focuses the input');
      const plusRect=trigger.getBoundingClientRect(),sendRect=document.getElementById('chat-send').getBoundingClientRect();
      chatAssert(Math.abs((plusRect.top+plusRect.bottom)/2-(sendRect.top+sendRect.bottom)/2)<1&&plusRect.width===38&&plusRect.height===38,'add-memory button aligns with the toolbar and keeps a 38px hit area');
      const composerTop=composer.getBoundingClientRect().top;
      trigger.click();
      await wait(()=>scopePanel.dataset.open==='true'&&scopePanel.inert===false);
      chatAssert(document.activeElement.closest('.chat-scope-option'),'the picker receives focus when opened');
      chatAssert(scopePanel.dataset.side==='above'&&scopePanel.getBoundingClientRect().bottom<=trigger.getBoundingClientRect().top,'the picker grows upward without pushing the composer');
      chatAssert(Math.abs(composer.getBoundingClientRect().top-composerTop)<1,'opening the picker does not move the input card');
      document.querySelector('.chat-scope-option[data-scope="design"]').click();
      document.querySelector('.chat-scope-option[data-scope="work"]').click();
      chatAssert(selected().length===2&&trigger.classList.contains('has-scope'),'several memory clips can be selected');
      chatAssert(input.placeholder.includes('2 个记忆夹'),'the input placeholder carries the selected count');
      pointerDown(scopeOptions);
      chatAssert(root.dataset.view==='compose'&&scopePanel.dataset.open==='true','clicks inside the picker keep the prompt open');
      pointerDown(input);
      await wait(()=>scopePanel.dataset.open==='false');
      chatAssert(root.dataset.view==='compose','clicks elsewhere in the dialog close only the picker');
      const serviceTrigger=document.getElementById('chat-service-trigger');
      const serviceMenu=document.getElementById('chat-service-options');
      serviceTrigger.click();
      await wait(()=>serviceMenu&&!serviceMenu.hidden);
      pointerDown(serviceMenu);
      chatAssert(root.dataset.view==='compose','interacting with the model menu does not collapse the bar');
      serviceTrigger.click();
      await wait(()=>serviceMenu.hidden);
      trigger.click();
      await wait(()=>scopePanel.dataset.open==='true');
      document.querySelector('.chat-scope-option[data-scope="all"]').click();
      chatAssert(selected().length===1&&selected()[0].dataset.scope==='all'&&input.placeholder==='问问记忆夹…','all memories clears the subset');
      document.querySelector('.chat-scope-option[data-scope="design"]').click();
      scopePanel.querySelector('.chat-scope-option[data-scope="design"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      await wait(()=>scopePanel.dataset.open==='false');
      chatAssert(root.dataset.view==='compose'&&input.placeholder.includes('1 个记忆夹'),'Escape closes the picker and keeps the applied scope');
      step='reopen after escape';
      trigger.click();
      await wait(()=>scopePanel.dataset.open==='true');
      step='close after all reset';
      document.querySelector('.chat-scope-option[data-scope="all"]').click();
      trigger.click();
      await wait(()=>scopePanel.dataset.open==='false');
      step='outside collapse';
      trigger.click();
      await wait(()=>scopePanel.dataset.open==='true');
      document.querySelector('.hero').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}));
      step='outside collapse view';
      await wait(()=>root.dataset.view==='collapsed'&&reveal.inert===true);
      step='outside collapse panel';
      await wait(()=>scopePanel.hidden===true);
      chatAssert(scopePanel.hidden===true,'clicking outside the dialog collapses the prompt bar');
      step='reopen from launcher';
      document.getElementById('chat-launcher').click();
      await wait(()=>root.dataset.view==='compose');
      trigger.click();
      await wait(()=>scopePanel.dataset.open==='true');
      document.querySelector('.chat-scope-option[data-scope="design"]').click();
      document.querySelector('.chat-scope-option[data-scope="all"]').click();
      trigger.click();
      await wait(()=>scopePanel.dataset.open==='false');
      input.value='测试问题';
      input.dispatchEvent(new Event('input'));
      document.getElementById('chat-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
      step='submit open';
      await wait(()=>root.dataset.view==='open'&&document.getElementById('chat-panel').hidden===false);
      chatAssert(document.querySelector('.chat-question').textContent==='测试问题','submitting opens the conversation');
      document.getElementById('chat-collapse').click();
      await wait(()=>root.dataset.view==='collapsed'&&reveal.inert===true);
      chatAssert(document.activeElement.id==='chat-launcher','collapsing returns focus to the entry');
      result.hidden=false;result.textContent='PASS '+results.length+' chat cases\n'+results.join('\n');
    })().catch(error=>{result.hidden=false;result.textContent='FAIL '+error.message+' @'+step+'\n'+results.join('\n');});
    return;
  }
  try{
    const cards=[...document.querySelectorAll('.memory-card')];
    assert(cards.length===4,'list still renders');
    assert(document.querySelector('.settings-link svg')&&getComputedStyle(document.querySelector('.search')).borderTopStyle==='solid'&&getComputedStyle(document.querySelector('.search')).backgroundColor==='rgb(255, 255, 255)','settings gear and visible search field');
    assert(!!document.querySelector('a[href="settings.html"]')&&!document.getElementById('detail')&&cards[0].getAttribute('href')==='detail.html?id=sample','settings and detail links');
    assert(cards[0].querySelector('.memory-thumbnail').src.startsWith('data:image/png')&&cards[0].querySelector('.memory-preview-empty').hidden,'saved screenshot preview');
    assert(cards[2].querySelector('.memory-preview-empty')&&!cards[2].querySelector('.memory-thumbnail'),'old record without screenshot');
    assert(cards[2].querySelector('.memory-preview-link')?.textContent.includes('example.org')&&!cards[2].textContent.includes('链接预览'),'bookmark placeholder instead of label');
    assert(cards[2].dataset.memoryId==='legacy','card exposes its memory id');
    assert(cards[0].querySelector('.memory-preview .memory-type-badge')?.getAttribute('aria-label')==='网页'&&!cards[0].querySelector('.memory-meta .memory-media-icon'),'page type badge on the thumbnail');
    const videoCard=memoryCard({...state.memories[0],id:'video-card',mediaKind:'video'});
    assert(videoCard.querySelector('.memory-preview .memory-type-badge')?.getAttribute('aria-label')==='视频','video type badge on the thumbnail');
    const legacyVideo=memoryCard({id:'legacy-video',url:'https://www.bilibili.com/video/BV1',title:'旧视频',createdAt:new Date().toISOString()});
    assert(legacyVideo.querySelector('.memory-type-badge')?.getAttribute('aria-label')==='视频','legacy video link should look like a video');
    const legacyNote=memoryCard({id:'legacy-note',url:'https://www.xiaohongshu.com/explore/abc',title:'旧图文',createdAt:new Date().toISOString()});
    assert(legacyNote.querySelector('.memory-type-badge')?.getAttribute('aria-label')==='图片','legacy picture post should look like an image');
    results.push('PASS media icons follow the link content type');
    assert(cards[0].querySelector('.source-logo').src.includes('/extension/icons/sites/website.svg')&&cards[0].querySelector('.memory-source-name').textContent==='example.org'&&cards[0].querySelector('time').dateTime,'local source metadata without remote requests');
    const thumbnail=cards[0].querySelector('.memory-thumbnail');thumbnail.dispatchEvent(new Event('error'));
    assert(thumbnail.hidden&&!cards[0].querySelector('.memory-preview-empty').hidden,'screenshot failure fallback');
    const old=memoryCard({id:'old ? &',url:'javascript:alert(1)',createdAt:'invalid',title:'<script>malicious</script>'});
    assert(old.querySelector('h3').textContent.includes('<script>')&&!old.querySelector('script')&&old.getAttribute('href')==='detail.html?id=old%20%3F%20%26'&&old.querySelector('time').textContent==='未知时间','safe legacy metadata and title');
    typeFilter.value='region';typeFilter.dispatchEvent(new Event('change'));
    assert(list.children.length===1,'type filtering');
    typeFilter.value='all';typeFilter.dispatchEvent(new Event('change'));
    search.value='糖醋';search.dispatchEvent(new Event('input'));
    assert(list.children.length===1&&list.textContent.includes('糖醋'),'keyword search');
    search.value='no-match-123';search.dispatchEvent(new Event('input'));assert(!empty.hidden&&list.children.length===0,'empty search state');
    search.value='';search.dispatchEvent(new Event('input'));
    const coverBlob=await new Promise(resolve=>{const canvas=document.createElement('canvas');canvas.width=400;canvas.height=600;const context=canvas.getContext('2d');context.fillStyle='#cfe0f5';context.fillRect(0,0,400,600);canvas.toBlob(resolve,'image/png');});
    window.fetch=async url=>{
      if(String(url).includes('cover.png'))return new Response(coverBlob,{headers:{'content-type':'image/png'}});
      return new Response('<meta property="og:image" content="/cover.png">',{headers:{'content-type':'text/html'}});
    };
    assert(typeof MemoryCoverFetch==='object' && 'IntersectionObserver' in window,'cover fetch module missing');
    state.previewSettings.autoCover=true;
    document.querySelector('[data-memory-id="legacy"]').scrollIntoView();
    render();
    await wait(()=>document.querySelector('[data-memory-id="legacy"] .memory-thumbnail'));
    assert(document.querySelector('[data-memory-id="legacy"] .memory-thumbnail').src.startsWith('data:image/jpeg'),'visible card filled its cover automatically');
    state.previewSettings.autoCover=false;
    const portrait=memoryCard({...state.memories[0],id:'portrait',title:'超长标题用于验证横向卡片不会溢出'.repeat(10)});list.append(portrait);
    assert(document.documentElement.scrollWidth<=innerWidth&&[...list.children].every(card=>card.scrollWidth<=card.clientWidth+1),'responsive cards without overflow');
    portrait.remove();
    // Selection mode: a card click only toggles selection, then batch collect/delete.
    window.confirm=()=>true;
    const selectMode=document.getElementById('select-mode');
    selectMode.click();
    assert(!document.getElementById('selection-bar').hidden&&list.classList.contains('selecting'),'selection mode did not start');
    const cardSample=list.querySelector('[data-memory-id="sample"]'),cardLegacy=list.querySelector('[data-memory-id="legacy"]');
    const hrefBefore=location.href;cardSample.click();
    assert(cardSample.classList.contains('selected')&&document.getElementById('selection-count').textContent==='已选 1 条'&&location.href===hrefBefore,'selecting a card should not open it');
    cardLegacy.click();assert(document.getElementById('selection-count').textContent==='已选 2 条','second card not selected');
    document.getElementById('select-all').click();
    assert(list.querySelectorAll('.memory-card.selected').length===list.children.length,'select all should cover every visible card');
    document.getElementById('batch-cancel').click();
    assert(document.getElementById('selection-bar').hidden&&!list.classList.contains('selecting'),'selection mode did not close');
    selectMode.click();cardSample.click();cardLegacy.click();
    document.getElementById('batch-collect').click();
    assert(document.getElementById('batch-collect-dialog').open,'collect dialog did not open');
    document.getElementById('batch-collection').value='design';
    document.getElementById('batch-collect-form').requestSubmit(document.getElementById('batch-collect-confirm'));
    await wait(()=>document.getElementById('selection-bar').hidden);
    assert(detailMock.data.memories.filter(item=>['sample','legacy'].includes(item.id)).every(item=>(item.collectionIds||[]).includes('design')),'batch collect did not add the collection');
    results.push('PASS batch collect from selection');
    selectMode.click();list.querySelector('[data-memory-id="unrelated"]').click();
    document.getElementById('batch-delete').click();
    await wait(()=>document.getElementById('selection-bar').hidden);
    assert(!detailMock.data.memories.some(item=>item.id==='unrelated'),'batch delete did not remove the memory');
    results.push('PASS batch delete from selection');
    const collectionDialog=document.getElementById('collection-dialog');
    document.getElementById('add-collection').click();
    assert(collectionDialog.open,'collection dialog did not open');
    collectionDialog.querySelector('button[value="cancel"]').click();
    await wait(()=>!collectionDialog.open);
    assert(!collectionDialog.open,'cancel should close without requiring a name');
    results.push('PASS collection dialog cancel closes without validation');
    // Collection display: one folder per collection, plus the unfiled bucket.
    detailMock.data.librarySettings={collectionView:'folder'};
    detailMock.change({librarySettings:{newValue:detailMock.data.librarySettings}},'local');
    await wait(()=>!document.getElementById('collection-shelf').hidden);
    assert(getComputedStyle(document.querySelector('.sidebar')).display==='none','folder view should hide the sidebar');
    assert(document.getElementById('collection-grid').querySelectorAll('.folder-float').length===3,'collection folders missing');
    assert(document.getElementById('shelf-summary').textContent.includes('2 个合集'),'shelf summary missing');
    await wait(()=>document.querySelector('[data-collection="design"] .folder-float__count')?.textContent==='3');
    const designFolder=document.querySelector('[data-collection="design"]');
    assert(designFolder.querySelector('.folder-float__count').textContent==='3','collection folder count');
    assert(designFolder.querySelectorAll('.folder-float__preview img').length>0,'collection folder preview');
    designFolder.click();
    await wait(()=>!document.getElementById('back-to-shelf').hidden);
    assert(document.getElementById('collection-shelf').hidden,'shelf should hide when a collection opens');
    assert(document.getElementById('list-label').textContent==='COLLECTION'&&list.children.length===3,'folder did not filter the list');
    assert(document.getElementById('back-to-shelf').textContent.includes('全部合集'),'back link missing');
    document.getElementById('back-to-shelf').click();
    await wait(()=>!document.getElementById('collection-shelf').hidden);
    assert(document.getElementById('collection-grid').querySelectorAll('.folder-float').length===3,'folder grid did not return');
    // Only folders exist now. Reorder them with drag and leave the synthetic
    // unfiled folder at the head.
    const dragFolder=(fromId,toId)=>{
      const from=document.querySelector('[data-collection="'+fromId+'"]');
      const to=document.querySelector('[data-collection="'+toId+'"]');
      const transfer=new DataTransfer();
      from.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:transfer}));
      const rect=to.getBoundingClientRect();
      to.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:transfer,clientX:rect.right-4,clientY:rect.top+20}));
      to.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer,clientX:rect.right-4,clientY:rect.top+20}));
    };
    dragFolder('design','work');
    await wait(()=>detailMock.data.collections.map(collection=>collection.id).join(',')==='work,design');
    const orderedFolders=()=>[...document.querySelectorAll('#collection-grid .folder-float')].map(folder=>folder.dataset.collection);
    assert(orderedFolders().join(',')==='unfiled,work,design','folder drag reordered the collection folders');
    dragFolder('work','design');
    await wait(()=>detailMock.data.collections.map(collection=>collection.id).join(',')==='design,work');
    assert(orderedFolders().join(',')==='unfiled,design,work','dragging back restored the order');
    results.push('PASS collection folders can be dragged and unfiled stays first');
    document.getElementById('shelf-all').click();
    await wait(()=>document.getElementById('list-title').textContent==='全部记忆');
    assert(document.getElementById('collection-shelf').hidden,'all memories should show the list');
    document.getElementById('back-to-shelf').click();
    await wait(()=>!document.getElementById('collection-shelf').hidden);
    results.push('PASS collections use one folder each and open it');
    detailMock.data.memories=sourceMemories;
    detailMock.change({memories:{}},'local');
    await wait(()=>!document.getElementById('collection-shelf').hidden&&list.children.length===9);
    assert(!document.querySelector('.content').hidden&&list.children.length===9,'folder home shows the memory list below collections');
    const xhsFilter=document.querySelector('[data-site="platform:xiaohongshu"]');
    const biliFilter=document.querySelector('[data-site="platform:bilibili"]');
    assert(xhsFilter.textContent==='小红书2'&&biliFilter.textContent==='哔哩哔哩2','platform aliases share counts');
    const reactbitsChip=()=>document.querySelector('[data-site="host:reactbits.dev"] img');
    const reactbitsCardIcon=document.querySelector('[data-memory-id="reactbits-icon"] .source-logo');
    assert(reactbitsChip().src===reactbitsCardIcon.src&&reactbitsChip().src===cachedIcon,'site chip reuses the cached card icon');
    const reactbitsButton=reactbitsChip().closest('button');
    assert(reactbitsButton.textContent==='reactbits.dev2'&&!document.querySelector('[data-site="host:pro.reactbits.dev"]'),'React Bits and Pro share a single source count');
    reactbitsButton.click();
    assert(list.children.length===2,'React Bits filter includes memories from both domains');
    const proCard=list.querySelector('[data-memory-id="reactbits-pro"]');
    assert(proCard.querySelector('.source-logo').src===cachedIcon&&proCard.querySelector('.memory-source-name').title==='pro.reactbits.dev','Pro card shares the cached logo and retains its source host');
    search.value='pro.reactbits.dev';search.dispatchEvent(new Event('input'));
    assert(list.children.length===1&&list.firstElementChild.dataset.memoryId==='reactbits-pro','search still matches the original domain');
    search.value='';search.dispatchEvent(new Event('input'));
    document.querySelector('[data-collection="unfiled"]').click();
    assert(reactbitsChip().src===cachedIcon,'collection filter finds the site icon in another collection');
    document.getElementById('back-to-shelf').click();
    const currentXhsFilter=document.querySelector('[data-site="platform:xiaohongshu"]');
    currentXhsFilter.focus();currentXhsFilter.click();
    assert(list.children.length===2&&currentXhsFilter.getAttribute('aria-pressed')==='true'&&document.activeElement===currentXhsFilter,'site chip filters and retains focus');
    typeFilter.value='page';typeFilter.dispatchEvent(new Event('change'));
    assert(list.children.length===1&&list.firstElementChild.dataset.memoryId==='xhs','site and type filters combine');
    search.value='视频';search.dispatchEvent(new Event('input'));
    assert(list.children.length===0&&!empty.hidden,'site and keyword filters combine');
    search.value='';search.dispatchEvent(new Event('input'));
    const more=document.querySelector('#site-filters select');
    more.value='host:zoo.example';more.dispatchEvent(new Event('change'));
    assert(list.children.length===1&&list.firstElementChild.dataset.memoryId==='zoo','additional site filters work');
    document.querySelector('[data-site=""]').click();
    assert(more.value===''&&list.children.length===8,'all sites reset the source filter');
    results.push('PASS source filters group platform domains and combine with other filters');
    document.getElementById('shelf-new').click();
    document.getElementById('collection-name').value='设计参考';
    document.getElementById('create-collection').click();
    const status=document.getElementById('collection-status');
    await wait(()=>!status.hidden);
    assert(collectionDialog.open&&status.textContent==='合集名称已存在','collection name conflict is shown in the dialog');
    document.getElementById('collection-name').value='户外活动';
    document.getElementById('create-collection').click();
    await wait(()=>!collectionDialog.open);
    assert(document.getElementById('collection-grid').textContent.includes('户外活动'),'created collection shows on the shelf');
    const iconRequests=[];
    const githubIcon='https://github.githubassets.com/favicons/favicon.svg';
    window.fetch=async (url, options)=>{
      iconRequests.push([String(url),options.credentials]);
      if(url==='https://github.com/')return new Response(
        '<link rel="icon" href="https://other.example/icon.png"><link rel="icon" href="'+githubIcon+'">',
        {headers:{'content-type':'text/html'}});
      if(url===githubIcon)return new Response(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>',
        {headers:{'content-type':'image/svg+xml'}});
      return new Response(null,{status:404});
    };
    detailMock.data.memories=[
      {id:'github',type:'page',url:'https://github.com/example/project?private=example',title:'GitHub project'},
      {id:'github-other',type:'page',url:'https://github.com/example/issues',title:'GitHub issue'}
    ];
    detailMock.change({memories:{}},'local');
    await wait(()=>document.querySelector('[data-site="host:github.com"] img')?.src.startsWith('data:image/png'));
    const githubChip=document.querySelector('[data-site="host:github.com"] img');
    const githubRecord=detailMock.data.memories[0];
    assert(githubRecord.sourceIcon===githubChip.src,'website favicon persists as a local PNG');
    assert([...list.querySelectorAll('.source-logo')].every(icon=>icon.src===githubChip.src),'site chip and all GitHub cards use the same favicon');
    assert(JSON.stringify(iconRequests)===JSON.stringify([
      ['https://github.com/favicon.ico','omit'], ['https://github.com/','omit'], [githubIcon,'omit']
    ]),'favicon lookup uses the public home and approved CDN once per group');
    document.getElementById('shelf-new').click();
    await wait(()=>collectionDialog.open&&document.querySelectorAll('.suggestion-card').length>0);
    assert(document.getElementById('collection-suggestion-source').textContent==='本地建议','local collection suggestions render before AI');
    const localSuggestion=document.querySelector('.suggestion-card');
    const localName=localSuggestion.querySelector('strong').textContent;
    assert(localName.includes('github.com'),'local suggestion groups by source');
    localSuggestion.querySelector('.button.secondary').click();
    assert(document.getElementById('collection-name').value===localName,'suggestion name can be filled into the form');
    localSuggestion.querySelector('.button.primary').click();
    await wait(()=>!collectionDialog.open);
    const suggestedCollection=detailMock.data.collections.find(collection=>collection.name===localName);
    assert(suggestedCollection&&detailMock.data.memories.filter(memory=>(memory.collectionIds||[]).includes(suggestedCollection.id)).length===2,'suggestion creates a collection with its memory cards');
    results.push('PASS local suggestions create a collection with selected memory cards');
    detailMock.data.aiSettings={enabled:true,endpoint:'https://example.com/v1/chat/completions',model:'fixture',apiKey:'x'};
    detailMock.change({aiSettings:{}},'local');
    await wait(()=>state.aiSettings?.enabled===true);
    document.getElementById('shelf-new').click();
    await wait(()=>document.getElementById('collection-suggestion-source').textContent==='AI 建议');
    assert(document.querySelector('.suggestion-card strong')?.textContent==='AI 测试建议','AI suggestion replaces the local fallback');
    collectionDialog.querySelector('button[value="cancel"]').click();
    await wait(()=>!collectionDialog.open);
    results.push('PASS AI suggestions replace the local fallback');
    result.hidden=false;result.textContent='PASS '+results.length+' library cases\n'+results.join('\n');
  }catch(error){result.hidden=false;result.textContent='FAIL '+error.message+'\n'+results.join('\n');}
})();
