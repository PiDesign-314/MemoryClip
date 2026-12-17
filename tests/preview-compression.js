(async()=>{
  const results=[],assert=(condition,label)=>{if(!condition)throw Error(label);results.push('PASS '+label);};
  const load=value=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=value;});
  const request=image=>new Promise(resolve=>previewListener({type:'COMPRESS_PREVIEW',image},null,resolve));
  try{
    const source=await load(detailFixtureData.memories[0].previewImage);
    const canvas=document.createElement('canvas');canvas.width=2560;canvas.height=1600;canvas.getContext('2d').drawImage(source,0,0,2560,1600);
    const compressed=await request(canvas.toDataURL('image/png'));
    assert(compressed.ok&&compressed.image.startsWith('data:image/jpeg;base64,')&&compressed.image.length<=240000,'automatic JPEG compression stays bounded');
    const image=await load(compressed.image);assert(image.naturalWidth<=1280&&image.naturalHeight<=900,'downscaled screenshot dimensions');
    const check=document.createElement('canvas');check.width=1;check.height=1;const ctx=check.getContext('2d');ctx.drawImage(image,0,0,1,1);
    assert(ctx.getImageData(0,0,1,1).data[3]===255,'actual screenshot image decoded');
    assert(!(await request('data:image/svg+xml;base64,AAAA')).ok,'reject unsupported image payload');
    const icon=await new Promise(resolve=>previewListener({type:'RASTERIZE_ICON',image:'data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="24" fill="blue"/></svg>')},null,resolve));
    assert(icon.ok&&icon.image.startsWith('data:image/png;base64,'),'website icon converted into local PNG');const small=await load(icon.image);assert(small.naturalWidth<=32,'cached icon stays small');
    document.getElementById('results').textContent='PASS '+results.length+' compression cases\n'+results.join('\n');
  }catch(error){document.getElementById('results').textContent='FAIL '+error.message+'\n'+results.join('\n');}
})();
