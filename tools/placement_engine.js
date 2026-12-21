(function(){
  var CEFR=['','A1','A2','B1','B2','C1','C2'];
  var NAMES={A1:'Beginner',A2:'Elementary',B1:'Intermediate',B2:'Upper intermediate',C1:'Advanced',C2:'Proficient'};
  var DESC={
    A1:'You understand and use everyday words and very simple sentences, such as introducing yourself and asking basic questions.',
    A2:'You handle simple, routine conversations about familiar topics like family, shopping, work and travel.',
    B1:'You manage most everyday situations, describe experiences and plans, and give short reasons for your opinions.',
    B2:'You speak with confidence on a wide range of topics, follow detailed discussions, and argue a point clearly.',
    C1:'You use English flexibly and effectively at work and in study, with only occasional errors.',
    C2:'You understand almost everything you hear or read and express yourself precisely, even on complex topics.'
  };
  var NEXT={
    A1:'Build a strong foundation: core grammar, everyday vocabulary and clear pronunciation from the first lesson.',
    A2:'Grow your confidence in real conversations, with steady work on past and future forms and the sounds of American English.',
    B1:'Move from simple to natural English: richer vocabulary, fewer repeated errors and speaking practice on topics that matter to you.',
    B2:'Polish your English for work: meetings, presentations, emails, and the pronunciation that makes you sound clear and confident.',
    C1:'Refine the details: idioms, tone, connected speech and an American accent that matches your level.',
    C2:'Fine tuning at the top level: accent coaching, high stakes presentations and exam preparation.'
  };
  var KIDS='Our young learner lessons use stories, games and lots of speaking, at the right level for your child.';
  var GV_N=22;
  /* Scoring: item response model with a guessing floor. An item of level L has difficulty L minus 0.2, so a learner who gets about 80 percent of level L items right lands inside band L (A1 = 1 to 2, ..., C2 = 6 to 7).
     The ability estimate is the average over a grid (EAP), with a prior centered on the learner's self-rating. */
  var IRT_A=1.7, IRT_C=0.22, GRID=[]; for(var g=0.5;g<=6.95;g+=0.05) GRID.push(g);
  function pOk(t,b){return IRT_C+(1-IRT_C)/(1+Math.exp(-IRT_A*(t-b)));}
  function eap(resp,center){
    var num=0,den=0;
    GRID.forEach(function(t){var lp=-((t-center)*(t-center))/(2*1.5*1.5);
      resp.forEach(function(r){var q=pOk(t,r[0]);lp+=Math.log(r[1]?q:1-q);});
      var w=Math.exp(lp);num+=w*t;den+=w;});
    return num/den;
  }
  function lvl(t){return clampL(Math.floor(t));}
  var $=function(id){return document.getElementById(id);};
  var S={};
  function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
  function esc(t){return String(t).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function clampL(x){return Math.max(1,Math.min(6,x));}
  function setBar(done,total){$('ptBar').style.width=Math.round(100*done/total)+'%';}
  function totalSteps(){return GV_N+2+(S.canHear?2:0)+1;}
  function stepDone(){return S.log.length;}
  function part(n,label){$('ptPart').textContent='Part '+n+' of 4: '+label;}

  function begin(){
    S={who:$('ptWho').value,theta:parseFloat($('ptGuess').value)+0.3,used:{},gvHist:[],resp:[],gvResp:[],rdResp:[],lsResp:[],log:[],canHear:('speechSynthesis' in window)};
    if(S.who==='child') S.theta=Math.min(S.theta,3);
    S.start=S.theta;
    $('ptStart').hidden=true;$('ptRun').hidden=false;
    nextGV();
  }
  function pickItem(level){
    var pool=BANK.gv.filter(function(it,i){it._i=i;return it.l===level&&!S.used[i];});
    if(!pool.length){for(var d=1;d<6&&!pool.length;d++){pool=BANK.gv.filter(function(it,i){it._i=i;return(it.l===level+d||it.l===level-d)&&!S.used[i];});}}
    return pool[Math.floor(Math.random()*pool.length)];
  }
  function ask(opts){
    /* opts: head, text (optional passage html), q, o (first is correct), done(correct) */
    var shown=shuffle(opts.o.map(function(t,i){return{t:t,ok:i===0};}));
    var h=(opts.head||'')+(opts.text||'')+'<p class="pt-q">'+esc(opts.q).replace('___','<span class="pt-gap">______</span>')+'</p><div class="pt-opts">';
    shown.forEach(function(x,i){h+='<button type="button" class="pt-o" data-i="'+i+'">'+esc(x.t)+'</button>';});
    h+='<button type="button" class="pt-o pt-idk" data-i="idk">I\'m not sure</button></div>';
    $('ptBody').innerHTML=h;
    $('ptCount').textContent='Question '+(stepDone()+1)+' of about '+totalSteps();
    setBar(stepDone(),totalSteps());
    if(opts.after) opts.after();
    Array.prototype.forEach.call($('ptBody').querySelectorAll('.pt-o'),function(b){
      b.addEventListener('click',function(){
        var ok=b.dataset.i!=='idk'&&shown[+b.dataset.i].ok;
        S.log.push({part:opts.part,level:opts.level,q:opts.q,answer:b.dataset.i==='idk'?'Not sure':shown[+b.dataset.i].t,correct:ok});
        if(window.speechSynthesis) try{speechSynthesis.cancel();}catch(e){}
        opts.done(ok);
      });
    });
    if(document.activeElement&&document.activeElement.blur) document.activeElement.blur();
    $('pt').scrollIntoView({block:'start',behavior:'smooth'});
  }

  function interlude(n,title,text,btn,cb){
    part(n,['','Grammar and vocabulary','Reading','Listening','Writing and speaking'][n]);
    setBar(stepDone(),totalSteps());
    $('ptCount').textContent='';
    $('ptBody').innerHTML='<div class="pt-inter"><span class="pt-step">'+n+'</span><h2 class="pt-h">'+esc(title)+'</h2><p>'+esc(text)+'</p><button class="btn red" type="button" id="ptNext">'+esc(btn)+'</button></div>';
    $('ptNext').addEventListener('click',cb);
    $('pt').scrollIntoView({block:'start',behavior:'smooth'});
  }
  /* Part 1: adaptive grammar and vocabulary */
  function nextGV(){
    if(S.gvHist.length>=GV_N){S.gv=gvLevel();return interlude(2,'Nice work. Part 1 is done.','Next, you will read a short text and answer two questions about it. Take your time and read it carefully.','Start reading',reading);}
    part(1,'Grammar and vocabulary');
    var lv=clampL(Math.floor(S.theta)), it=pickItem(lv); S.used[it._i]=1;
    ask({part:'Grammar and vocabulary',level:it.l,q:it.q,o:it.o,head:'<p class="pt-k">'+it.k+'</p>',done:function(ok){
      var r=[it.l-0.2,ok?1:0]; S.gvResp.push(r); S.resp.push(r);
      S.theta=eap(S.resp,S.start);
      S.gvHist.push({l:it.l,ok:ok,theta:S.theta});
      nextGV();
    }});
  }
  function gvLevel(){ return eap(S.gvResp,S.start); }

  /* Part 2 and 3: one passage at the estimated level, two questions; the level moves after the passage */
  function passage(kind,lv,cb){
    var src=BANK[kind][lv], got=0, idx=0;
    function one(){
      if(idx>=src.qs.length) return cb(lv,got);
      var q=src.qs[idx], text, after;
      if(kind==='listening') S.playsLeft=2;
      if(kind==='reading'){ text='<div class="pt-text">'+esc(src.t)+'</div>'; }
      else{
        text='<div class="pt-listen"><button type="button" class="btn line" id="ptPlay">Play the recording</button><span id="ptPlays">You can play it twice.</span></div>';
        after=function(){ var b=$('ptPlay'), msg=$('ptPlays');
          if(S.playsLeft<=0){b.disabled=true;msg.textContent='You have heard it twice. Choose the best answer.';}
          b.addEventListener('click',function(){ if(S.playsLeft<=0)return; b.disabled=true; msg.textContent='Playing...';
            speak(src.t,lv,function(started){
              if(!document.body.contains(b)) return;
              if(started){ S.playsLeft--; }
              if(!started){ msg.textContent='No sound played. Check that your volume is up and your phone is not on silent, then try again.'; b.disabled=false; return; }
              msg.textContent=S.playsLeft?'You can play it one more time.':'You have heard it twice. Choose the best answer.'; b.disabled=!S.playsLeft; b.textContent=S.playsLeft?'Play it again':'Play the recording';
            });
          });
        };
      }
      ask({part:kind==='reading'?'Reading':'Listening',level:lv,q:q.q,o:q.o,text:text,after:after,head:'<p class="pt-k">'+(kind==='reading'?'Read the text, then answer.':'Listen, then answer.')+'</p>',done:function(ok){if(ok)got++;var r=[lv-0.2,ok?1:0];S.resp.push(r);(kind==='reading'?S.rdResp:S.lsResp).push(r);S.theta=eap(S.resp,S.start);idx++;one();}});
    }
    if(kind==='listening') S.playsLeft=2;
    one();
  }
  function reading(){
    part(2,'Reading');
    var lv=clampL(Math.floor(S.theta));
    passage('reading',lv,function(l,got){ S.rd=eap(S.rdResp,S.gv); S.rdRaw=l+': '+got+' of 2';
      if(S.canHear) interlude(3,'Great. Now let\'s listen.','You will hear a short recording and answer two questions. Turn your sound on, and remember that you can play it twice.','Start listening',listening);
      else interlude(4,'Almost done.','One last step: a few sentences in writing and a short spoken answer. Your teacher scores these personally.','Continue',writing); });
  }
  function voice(){
    var vs=speechSynthesis.getVoices()||[], pref=['Samantha','Alex','Google US English','Microsoft Aria','Microsoft Jenny','Microsoft Guy','Allison','Ava','Tom'];
    for(var i=0;i<pref.length;i++){for(var j=0;j<vs.length;j++){if(vs[j].name.indexOf(pref[i])===0&&/en[-_]US/i.test(vs[j].lang))return vs[j];}}
    for(var k=0;k<vs.length;k++){if(/en[-_]US/i.test(vs[k].lang))return vs[k];}
    for(var m=0;m<vs.length;m++){if(/^en/i.test(vs[m].lang))return vs[m];}
    return null;
  }
  function speak(t,lv,done){
    var started=false, finished=false, end=function(){ if(finished)return; finished=true; if(done)done(started); };
    try{speechSynthesis.cancel();var u=new SpeechSynthesisUtterance(t);var v=voice();if(v)u.voice=v;u.lang='en-US';u.rate=lv<=2?0.82:lv<=4?0.92:1;
      u.onstart=function(){started=true;}; u.onend=end; u.onerror=end;
      speechSynthesis.speak(u);
      setTimeout(function(){ if(!started) end(); }, 4000);
    }catch(e){ end(); }
  }

  function listening(){
    part(3,'Listening');
    var lv=clampL(Math.floor(S.theta));
    passage('listening',lv,function(l,got){ S.ls=eap(S.lsResp,S.gv); S.lsRaw=l+': '+got+' of 2'; interlude(4,'Almost done.','One last step: a few sentences in writing and a short spoken answer. Your teacher scores these personally.','Continue',writing); });
  }

  /* Part 4: writing and an optional speaking recording, sent to the teacher, not scored automatically */
  function provisional(){ return Math.max(1,Math.min(6.95,eap(S.resp,S.start))); }
  function writing(){
    part(4,'Writing and speaking');
    var lv=Math.floor(provisional()+0.25), p, sp, minW;
    if(S.who==='child'){p='Tell us about your favorite animal, game or food in two or three sentences.';sp='Tell us about your family and the things you like to do.';minW=12;}
    else if(lv<=2){p='Tell us about your day in two or three sentences.';sp='Introduce yourself: your name, where you live and what you like to do.';minW=15;}
    else if(lv<=4){p='In three to five sentences, tell us why you want to improve your English and what you would like to do with it.';sp='Tell us about your work or studies and what you enjoy most about it.';minW=35;}
    else{p='In three to five sentences, describe a challenge you faced at work or school and how you handled it.';sp='Talk about an important decision you made recently and why you made it.';minW=45;}
    S.prompt=p;S.speakPrompt=sp;S.minW=minW;
    var rec=('MediaRecorder' in window)&&navigator.mediaDevices&&navigator.mediaDevices.getUserMedia;
    S.canRec=!!rec;
    $('ptCount').textContent='Last step';
    setBar(stepDone(),totalSteps());
    $('ptBody').innerHTML='<p class="pt-k">Writing</p><p class="pt-q">'+esc(p)+'</p>'+
      '<textarea id="ptWrite" rows="5" placeholder="Write here"></textarea><p class="pt-wc" id="ptWc">0 words. Please write at least '+minW+'.</p>'+
      '<p class="pt-k" style="margin-top:22px">Speaking</p><p class="pt-q">'+esc(sp)+'</p>'+
      '<div class="pt-rec"><p>Press Record and speak for 20 to 45 seconds. Your teacher listens to this to score your speaking and pronunciation.</p>'+
      '<button type="button" class="btn line" id="ptRec"'+(rec?'':' disabled')+'>Record</button> <span id="ptRecMsg">'+(rec?'':'Recording is not available in this browser.')+'</span><audio id="ptAudio" controls hidden></audio>'+
      '<p class="pt-cant"><label><input type="checkbox" id="ptNoRec"> I can\'t record right now. My teacher can score my speaking in my first lesson.</label></p></div>'+
      '<button class="btn red pt-go" type="button" id="ptFinish">See my result</button><p class="pt-out" id="ptNeed" role="status"></p>';
    var wc=function(){var n=($('ptWrite').value.trim().match(/[A-Za-z\u00C0-\u024F']+/g)||[]).length;S.words=n;$('ptWc').textContent=n+' word'+(n===1?'':'s')+(n<minW?'. Please write at least '+minW+'.':'. Thank you.');$('ptWc').className='pt-wc'+(n>=minW?' ok':'');};
    $('ptWrite').addEventListener('input',wc);
    if(rec) setupRec();
    $('ptFinish').addEventListener('click',function(){
      if(S.mr&&S.mr.state==='recording'){S.mr.stop();$('ptNeed').textContent='Recording saved. Press "See my result" again when you are ready.';return;}
      wc(); var need=[];
      if(S.words<minW) need.push('write at least '+minW+' words');
      if(!S.audio&&!$('ptNoRec').checked) need.push('record your speaking answer');
      else if(S.audio&&S.recSecs<10&&!$('ptNoRec').checked) need.push('record for at least 10 seconds');
      if(need.length){$('ptNeed').textContent='Almost there. Please '+need.join(' and ')+'.';return;}
      S.writing=$('ptWrite').value.trim(); S.noRec=!S.audio; finish();
    });
  }
  function setupRec(){
    var b=$('ptRec'),msg=$('ptRecMsg'),timer,tick,t0;
    b.addEventListener('click',function(){
      if(S.mr&&S.mr.state==='recording'){S.mr.stop();return;}
      navigator.mediaDevices.getUserMedia({audio:true}).then(function(st){
        var chunks=[];S.mr=new MediaRecorder(st);
        S.mr.ondataavailable=function(e){if(e.data.size)chunks.push(e.data);};
        S.mr.onstop=function(){clearTimeout(timer);clearInterval(tick);st.getTracks().forEach(function(t){t.stop();});
          S.recSecs=Math.round((Date.now()-t0)/1000);
          var type=S.mr.mimeType||'audio/webm';S.audio=new Blob(chunks,{type:type});S.audioExt=/mp4|m4a|aac/.test(type)?'m4a':/ogg/.test(type)?'ogg':'webm';
          var a=$('ptAudio');a.src=URL.createObjectURL(S.audio);a.hidden=false;b.textContent='Record again';
          msg.textContent=S.recSecs<10?'Recorded '+S.recSecs+' seconds. Please record at least 10 seconds.':'Recorded '+S.recSecs+' seconds. Press play to listen.';};
        t0=Date.now();S.mr.start();b.textContent='Stop';msg.textContent='Recording... 0 s';
        tick=setInterval(function(){msg.textContent='Recording... '+Math.round((Date.now()-t0)/1000)+' s';},1000);
        timer=setTimeout(function(){if(S.mr.state==='recording')S.mr.stop();},45000);
      }).catch(function(){msg.textContent='The microphone is blocked. Allow it in your browser settings, or tick the box below.';});
    });
  }

  function finish(){
    var lv=provisional(), base=lvl(lv), cefr=CEFR[base];
    var strong=(lv-base)>=0.75&&base<6;
    S.result={level:cefr,label:NAMES[cefr]+(strong?', moving toward '+CEFR[base+1]:''),score:lv};
    $('ptRun').hidden=true;
    var d=$('ptDone');d.hidden=false;
    var kid=S.who==='child';
    d.innerHTML='<p class="pt-k">Test complete</p><h2 class="pt-h">Well done! Your result is ready.</h2>'+
      '<p>Tell us where to send it. You will see your level on the next screen, and a copy goes to your teacher, who will review your answers and reply with a short plan, usually within one working day.</p>'+
      '<form class="pt-send" id="ptSend" novalidate>'+
      '<label class="pt-l" for="psName">'+(kid?'Parent\'s name':'Your name')+'</label><input id="psName" autocomplete="name" required>'+
      '<label class="pt-l" for="psEmail">'+(kid?'Parent\'s email':'Your email')+'</label><input id="psEmail" type="email" autocomplete="email" required>'+
      '<label class="pt-l" for="psGoal">What do you want English for?</label><input id="psGoal" placeholder="'+(kid?'School, an exam, confidence':'Work meetings, travel, an exam')+'">'+
      '<button class="btn red" type="submit">Show my result</button><div class="pt-out" id="psOut" role="status"></div></form>';
    $('ptSend').addEventListener('submit',gate);
    top();
  }
  function top(){window.scrollTo({top:$('pt').getBoundingClientRect().top+window.scrollY-90,behavior:'smooth'});}
  function gate(e){
    e.preventDefault();
    var out=$('psOut'),name=$('psName').value.trim(),email=$('psEmail').value.trim();
    if(!name||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){out.textContent='Please enter a name and a valid email address.';return;}
    S.name=name;S.email=email;S.goal=$('psGoal').value.trim();
    send(); showResult();
  }
  function summary(){
    var L=['ESL American Stylee placement test result','','Name: '+S.name,'Estimated level: '+S.result.level+' ('+S.result.label+')',
      'Grammar and vocabulary: '+CEFR[lvl(S.gv)],'Reading: '+CEFR[lvl(S.rd)]];
    if(S.ls!=null)L.push('Listening: '+CEFR[lvl(S.ls)]);
    L.push('Writing: scored by your teacher',S.noRec?'Speaking: scored in your first lesson':'Speaking: scored by your teacher');
    L.push('','What this means: '+DESC[S.result.level],'','Your next step: '+(S.who==='child'?KIDS:NEXT[S.result.level]),'',
      'Book a $5 demo lesson: https://eslamericanstylee.net/#demo','eslamericanstylee.com','','This test gives an estimate, not an official certificate. Your teacher confirms your level in your first lesson.');
    return L.join('\n');
  }
  function showResult(){
    var d=$('ptDone'),kid=S.who==='child',cefr=S.result.level;
    var mail='mailto:'+encodeURIComponent(S.email)+'?subject='+encodeURIComponent('My English level: '+cefr+' (ESL American Stylee)')+'&body='+encodeURIComponent(summary());
    d.innerHTML='<div class="pt-print-head"><svg class="pt-plogo"><use href="#logo0"/></svg><span>ESL American Styl<span class="ee">ee</span> placement test, '+esc(S.name)+', '+new Date().toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'})+'<br><small>eslamericanstylee.com</small></span></div>'+
      '<p class="pt-k">'+(kid?'Your child\'s estimated level':'Your estimated level')+'</p><div class="pt-res"><span class="pt-big">'+cefr+'</span><div><b>'+esc(S.result.label)+'</b><p>'+DESC[cefr]+'</p></div></div>'+
      '<div class="pt-skills">'+skill('Grammar and vocabulary',S.gv)+skill('Reading',S.rd)+(S.ls!=null?skill('Listening',S.ls):'')+pending('Writing')+pending('Speaking')+'</div>'+
      '<p class="pt-small" style="margin:-8px 0 18px">Your teacher scores your writing'+(S.noRec?'':' and speaking')+' and emails you your final level, usually within one working day.'+(S.noRec?' Your speaking is scored in your first lesson.':'')+'</p>'+
      '<div class="pt-keep"><a class="btn line" id="psMail" href="'+mail+'">Email this result to myself</a><button class="btn line" type="button" id="psPrint">Print or save as PDF</button></div>'+
      '<p class="pt-out" id="psOut" role="status"></p>'+
      '<div class="pt-next"><h3>Your next step</h3><p>'+(kid?KIDS:NEXT[cefr])+'</p><div class="pt-btns"><a class="btn red" href="https://eslamericanstylee.net/#demo">Book a $5 demo lesson</a><a class="btn line" href="'+(kid?'school.html':'lessons.html')+'">'+(kid?'Young learner lessons':'See our lessons')+'</a></div></div>'+
      '<p class="pt-small">This test gives an estimate, not an official certificate. Your teacher confirms your level in your first lesson. <a href="placement.html">Take the test again</a></p>';
    $('psPrint').addEventListener('click',function(){window.print();});
    if(S.failed) showFallback(); else $('psOut').textContent=S.sendMsg||'';
    top();
  }
  function pending(name){var t=(name==='Speaking'&&S.noRec)?'First lesson':'Pending';return '<div class="pt-sk pt-pend"><span>'+name+'</span><div class="pt-skbar"><i style="width:0"></i></div><b>'+t+'</b></div>';}
  function skill(name,v){var l=CEFR[lvl(v)];var pct=Math.round(Math.max(6,Math.min(100,(v-0.4)/6*100)));
    return '<div class="pt-sk"><span>'+name+'</span><div class="pt-skbar"><i style="width:'+pct+'%"></i></div><b>'+l+'</b></div>';}
  function note(t){S.sendMsg=t;var o=$('psOut');if(o)o.textContent=t;}
  function showFallback(){
    var f=S.full||{};
    var body=['Placement test result','','Name: '+S.name,'Email: '+S.email,'Who: '+S.who,'Goal: '+(S.goal||''),'Level: '+(f.level||''),'Speaking: '+(f.speaking||''),
      'Grammar and vocabulary: '+(f.grammar_vocabulary||''),'Reading: '+(f.reading||''),'Listening: '+(f.listening||''),'',f.writing||'','',f.scoring_sheet||'','','Answers:',f.answers||''].join('\n');
    if(body.length>6000) body=body.slice(0,6000)+'\n...';
    var url='mailto:americanstylee@eslamericanstylee.com?subject='+encodeURIComponent('Placement test result: '+S.name+' ('+S.result.level+')')+'&body='+encodeURIComponent(body);
    S.sendMsg='';var o=$('psOut');
    if(o) o.innerHTML='We could not send your result automatically. Please tap below to send it to your teacher by email. Everything is already filled in.<br><a class="btn red" style="margin-top:10px" href="'+url+'">Send my result to my teacher</a>';
  }
  function send(){
    var live=/eslamericanstylee\.com$|netlify\.app$/.test(location.hostname||'');
    if(!live){note('Preview only: on eslamericanstylee.com a copy of this result goes to your teacher automatically.');return;}
    var fd=new FormData();
    var f={'form-name':'placement-test',name:S.name,email:S.email,who:S.who,goal:S.goal,
      level:S.result.level+' ('+S.result.label+'), score '+S.result.score.toFixed(2),
      grammar_vocabulary:S.gv.toFixed(2),reading:S.rdRaw+' (est. '+S.rd.toFixed(2)+')',listening:S.ls!=null?S.lsRaw+' (est. '+S.ls.toFixed(2)+')':'Skipped: no voice in this browser',
      writing:'Prompt: '+S.prompt+'\nWords: '+S.words+'\n\n'+(S.writing||'(no writing)'),
      speaking:S.noRec?'Not recorded (student could not record). Score in the first lesson.':'Prompt: '+S.speakPrompt+'\nLength: '+S.recSecs+' seconds. Recording attached.',
      scoring_sheet:'Score each from A1 to C2, then reply to the student with the final level.\nWRITING  Task achievement: __  Range of vocabulary and grammar: __  Accuracy: __  Organization: __\nSPEAKING  Fluency: __  Pronunciation: __  Range: __  Accuracy: __\nAutomatic parts: '+S.result.level+'.  Final level: __',
      answers:S.log.map(function(r,i){return (i+1)+'. ['+r.part+', '+CEFR[r.level]+'] '+r.q+' => '+r.answer+(r.correct?' (correct)':' (wrong)');}).join('\n')};
    S.full=f;
    var body,opts={method:'POST'};
    if(S.audio){Object.keys(f).forEach(function(k){fd.append(k,f[k]);});fd.append('recording',new File([S.audio],'speaking-'+S.name.replace(/[^A-Za-z0-9]+/g,'-')+'.'+S.audioExt,{type:S.audio.type}));opts.body=fd;}
    else{opts.headers={'Content-Type':'application/x-www-form-urlencoded'};opts.body=new URLSearchParams(f).toString();}
    note('Sending a copy to your teacher...');
    fetch('/',opts).then(function(r){
      if(!r.ok) throw new Error(String(r.status));
      note('A copy has been sent to your teacher. We will email you within one working day.');
    }).catch(function(){ S.failed=true; showFallback(); });
  }
  if(window.speechSynthesis) try{speechSynthesis.getVoices();speechSynthesis.onvoiceschanged=function(){};}catch(e){}
  $('ptBegin').addEventListener('click',begin);
})();
