(async()=>{
  const results=[];
  for(const name of ['shutter','bottle']){
    try {
      const audio=document.getElementById('audio-'+name);
      await new Promise((resolve,reject)=>{
        if(audio.readyState>=3){resolve();return;}
        audio.addEventListener('canplay',resolve,{once:true});
        audio.addEventListener('error',()=>reject(Error('Media error '+audio.error?.code)),{once:true});
      });
      if(!(audio.duration>0 && Number.isFinite(audio.duration)))throw Error('Empty audio');
      results.push('PASS '+name+': '+audio.duration.toFixed(3)+'s, readyState='+audio.readyState);
    }catch(error){results.push('FAIL '+name+': '+error.message);}
  }
  document.getElementById('results').textContent=(results.every(r=>r.startsWith('PASS'))?'PASS':'FAIL')+' 2 audio files\n'+results.join('\n');
})();
