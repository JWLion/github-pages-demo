// UI integration test with mocked AI responses; requires Playwright and Chrome.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
  const server=spawn(process.execPath,['preview.mjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:'3102'},windowsHide:true});
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  try {
    const page=await browser.newPage({viewport:{width:1500,height:1050}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));let setupBody,finalBody,assists=0,simulations=0;const openings=[],simulationBodies=[],integrationBodies=[];
    const {retrieveCases}=await import('../worker/cases.js');
    const source=retrieveCases({grade:'5학년',subject:'과학'},'에너지 관찰 비교 기록 모둠 질문',1)[0];
    const caseRef={sourceId:source.id,title:source.title,file:source.file,location:source.location,grades:source.grades,sourceQuote:source.text.slice(0,120),application:'모둠별로 관찰 기록을 비교하고 서로 질문합니다.'};
    const script='그래프의 가로축과 세로축을 살펴봅시다. 단위가 어떻게 다른지 생각해 보세요. '.repeat(24);
    const pcm=Buffer.alloc(8000*2*6),wav=Buffer.alloc(44+pcm.length);wav.write('RIFF');wav.writeUInt32LE(36+pcm.length,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(pcm.length,40);
    await page.addInitScript(()=>{const NativeAudio=window.Audio;window.__lessonAudios=[];window.Audio=class extends NativeAudio{constructor(...args){super(...args);window.__lessonAudios.push(this);if(!window.__lessonAudio)window.__lessonAudio=this;}};});
    await page.route('https://lesson-lab-demo-api.museon1004.workers.dev/**',async route=>{
      const name=new URL(route.request().url()).pathname.split('/').at(-1);
      let json={ok:true};
      if(name==='context-assist'){assists++;const data=route.request().postDataJSON();assert.equal('plan' in data,false);json={reply:'선생님이 말씀하신 내용을 확인합니다.',questions:['평소 어떤 방식으로 설명하시나요?'],updates:data.message?[{field:'grade',value:'초등학교 5학년',sourceQuote:'초등학교 5학년'},{field:'subject',value:'과학 · 에너지',sourceQuote:'과학 · 에너지'},{field:'devices',value:'모둠별 기기',sourceQuote:'모둠별 기기'}]:[],studentPersonas:[],specialistTeachers:[]};}
      if(name==='context-assist'&&route.request().postDataJSON().focusPersonaId){const data=route.request().postDataJSON();json={reply:'해당 학생의 특성을 확인했습니다.',questions:['가상 학생 2의 오개념을 알려주세요.'],updates:[],studentPersonas:[],specialistTeachers:[],personaUpdates:data.message?[{personaId:data.focusPersonaId,field:'emotion',value:'긴장해요',sourceQuote:'이 학생은 수업을 시작할 때 긴장해요.'}]:[]};}
      if(name==='context-transcribe')json={transcript:'모둠별 기기를 씁니다.'};
      if(name==='context-assist'){const data=route.request().postDataJSON();if(data.message?.includes('가상 학생 1'))json.personaUpdates=[{personaId:data.context.studentPersonas[0].id,field:'misconceptions',value:'가로축과 세로축의 단위를 혼동함',sourceQuote:'가로축과 세로축의 단위를 혼동함'}];if(data.message?.includes('가상 학생 2'))json.personaUpdates=[{personaId:data.context.studentPersonas[1].id,field:'emotion',value:'긴장해요',sourceQuote:'긴장해요'}];}
      if(name==='setup'){setupBody=route.request().postDataJSON();json={teacher:{name:'주교사',styleSummary:'질문하며 기다리기'},teachers:[{name:'수학 교사'}],students:[{id:'s1',name:'가상 학생',personaKeyword:'발표에 신중'}]};}
      if(name==='attention')json={points:[{id:'p1',title:'자료 읽기',reason:'단위 이해',questionToExplore:'단위를 이해하나요?',quote:''}]};
      if(name==='lesson-opening'){openings.push(route.request().postDataJSON());json={script,targetSeconds:120,validated:true,validationNote:'지도안·환경 검토 완료'};}
      if(name==='lesson-speech'){if(openings.length>1)await new Promise(r=>setTimeout(r,1500));json={base64:wav.toString('base64'),mime:'audio/wav',script:route.request().postDataJSON().script};}
      if(name==='integration-feedback'){const data=route.request().postDataJSON();integrationBodies.push(data);json={turns:data.context.specialistTeachers.map(subject=>({speaker:subject+' 교사',role:'teacher',subject,text:subject+' 관점에서 관찰 결과를 설명하고 이유를 비교해 보세요.',meta:'교과융합',location:'관찰 활동',planQuote:openings[1].point.quote,cognition:subject==='수학'?{concept:'단위와 비교 기준',thinking:'같은 기준의 수량으로 비교하기',contribution:'관찰 결과 설명에 수량을 비교하는 기준을 더합니다.',question:'컵의 크기가 다르면 물방울 수를 그대로 비교할 수 있을까요?'}:{concept:'관찰과 추론',thinking:'설명을 확인할 증거 구분하기',contribution:'물방울이 보인 사실과 생긴 까닭에 대한 추측을 구분합니다.',question:'직접 본 사실과 예상한 이유는 각각 무엇인가요?'},validation:'품질 검토 완료',sources:[{file:subject+'_초등.pdf',page:10,text:'자료를 해석한다.',codes:['[6수01-01]']}]})),notice:'근거와 중복 검토 완료'};}
      if(name==='feedback')json={summary:'관찰 기록을 비교하는 방식을 참고합니다.',proposals:[{id:'p1',title:'관찰 기록을 비교하기',reason:'학생이 근거를 설명하도록 지원',expectedEffect:'생각을 설명할 기회',revision:'모둠별 관찰 결과를 비교합니다.',caseReferences:[caseRef]},{id:'p2',title:'추가 활동',reason:'선택 가능',expectedEffect:'탐색 확장',revision:'보류할 내용',caseReferences:[]}]};
      if(name==='proposal-discuss')json={reply:'먼저 짝과 2분 동안 기록을 비교하면 됩니다.',hasRevision:true,candidateRevision:'먼저 짝과 2분 동안 관찰 기록을 비교한 뒤 모둠에서 질문합니다.',caseReferences:[{...caseRef,application:'짝과 먼저 2분 동안 관찰 기록을 비교합니다.'}]};
      if(name==='final'){finalBody=route.request().postDataJSON();json={title:'물방울 관찰',revisedPlan:'학교급: 초등학교\n짝과 관찰 기록을 비교합니다.\n참고한 사례: '+source.file,changeLog:['짝과 관찰 기록 비교'],sessionExamples:[],studentOpinions:[],caseReferences:finalBody.approved.flatMap(p=>p.caseReferences),validation:{checked:true,repairCount:1,checks:[{text:'관찰 기록 비교',reflected:true,evidenceQuote:'짝과 관찰 기록을 비교합니다.'}]}};}
      if(name==='simulate-stream'){
        simulations++;const data=route.request().postDataJSON();simulationBodies.push(data);assert.equal(data.opening.completed,true);assert.equal(data.opening.script.replace(/\s/g,''),script.replace(/\s/g,''));
        const events=[...(data.interactionMode==='guide'?[{type:'turn',turn:{speaker:'주교사',role:'teacher',kind:'classroom',text:'관찰한 내용을 먼저 구분해 봅시다.',validation:'품질 검토 완료'}}]:[]),{type:'turn',turn:{speaker:'가상 학생',role:'student',studentId:'s1',text:`${simulations}번째 반응: 관찰한 물방울은 어디에서 왔나요?`,meta:'이유 질문',validation:'품질 검토 완료'}},{type:'done'}];
        return route.fulfill({contentType:'text/event-stream',body:events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')});
      }
      await route.fulfill({json});
    });
    await page.goto('http://127.0.0.1:3102/');assert.equal(await page.locator('.upload-card h2').textContent(),'AI융합수업설계지도안 초안 업로드');assert.doesNotMatch(await page.locator('body').innerText(),/Open\s*AI/i);
    await page.locator('#access-code').fill('test-team-code-12345');await page.locator('[data-action="sample"]').click();
    await page.locator('#teachingStyle').fill('기존 수업 방식은 그대로 유지');
    assert.equal(await page.locator('[data-specialist]').count(),0);assert.equal(await page.locator('[data-persona-trait]').count(),0);
    assert.equal(await page.locator('#subject').inputValue(),'과학 · 물의 상태 변화');assert.equal(await page.locator('#duration').inputValue(),'각 40분');assert.equal(await page.locator('#classSize').inputValue(),'');
    await page.locator('#duration').fill('45분');
    await page.locator('[data-action="context-open"]').click();
    await page.locator('.context-message.assistant').waitFor();
    assert.equal(await page.locator('#grade').inputValue(),'');
    assert.equal(await page.locator('#subject').inputValue(),'과학 · 물의 상태 변화');assert.equal(await page.locator('#duration').inputValue(),'45분');
    assert.ok((await page.locator('.assistant-heading h3').textContent()).includes('[음성모드] 편하게 말로 알려주시면 제가 채워드릴게요'));
    assert.ok((await page.locator('.assistant-heading p').textContent()).includes('(아래 칸에 직접 채우시는 것도 가능합니다)'));
    const recordBox=await page.locator('[data-action="context-record"]').boundingBox(), sendBox=await page.locator('[data-action="context-send"]').boundingBox();
    assert.ok(recordBox.x<sendBox.x);
    await page.locator('#context-message').fill('초등학교 5학년 과학 · 에너지 수업이고 모둠별 기기를 씁니다. 가상 학생 1은 가로축과 세로축의 단위를 혼동함.');
    await page.locator('[data-action="context-send"]').click();
    await page.waitForFunction(()=>document.querySelector('#grade')?.value==='초등학교 5학년');
    assert.equal(await page.locator('#teachingStyle').inputValue(),'기존 수업 방식은 그대로 유지');
    assert.ok(await page.locator('[form="context-form"]').isDisabled());
    await page.locator('#context-reviewed').check();assert.ok(await page.locator('[form="context-form"]').isEnabled());
    await page.locator('#context-audio').setInputFiles({name:'context.m4a',mimeType:'audio/mp4',buffer:Buffer.from('test audio')});
    await page.waitForFunction(()=>document.querySelector('.context-transcript')?.textContent.includes('모둠별'));
    await page.waitForFunction(()=>!document.querySelector('#context-reviewed')?.disabled);
    assert.ok(await page.locator('[form="context-form"]').isDisabled());
    await page.locator('#context-reviewed').check();
    await page.locator('[data-persona-level][value="하"]').first().check();assert.equal(await page.locator('[data-persona-card]').first().locator('[data-persona-keyword]').count(),13);
    await page.locator('[data-persona-keyword][value="개방성 · 호기심이 많음"]').first().check();
    await page.locator('[data-persona-keyword][value="수업시간에 떠듦"]').first().check();
    await page.locator('[data-action="show-persona-profile"]').first().click();
    assert.ok((await page.locator('.persona-profile-dialog').textContent()).includes('가로축과 세로축의 단위를 혼동함'));
    assert.ok((await page.locator('.persona-profile-dialog').textContent()).includes('수업시간에 떠듦'));await page.locator('[data-close-profile]').click();
    assert.equal(await page.locator('[data-persona-trait="age"]').count(),0);
    assert.equal(await page.locator('[data-persona-trait="major"]').count(),0);
    await page.locator('[data-action="context-record"]').click();
    await page.waitForFunction(()=>document.querySelector('[data-action="context-record"]')?.textContent.includes('종료'));
    assert.ok(await page.locator('[data-action="context-open"]').isDisabled());
    await page.waitForTimeout(1100);
    await page.locator('[data-action="context-record"]').click();
    await page.waitForFunction(()=>!document.querySelector('#context-reviewed')?.disabled);
    await page.locator('#context-reviewed').check();
    await page.waitForFunction(()=>document.querySelector('.context-rounds')?.textContent.includes('3 / 3'));
    assert.equal(await page.locator('.context-questions').count(),0);
    await page.locator('#context-message').fill('가상 학생 2는 수업을 시작할 때 긴장해요.');
    await page.locator('[data-action="context-send"]').click();
    await page.waitForFunction(()=>!document.querySelector('#context-reviewed')?.disabled);
    await page.locator('[data-action="show-persona-profile"]').nth(1).click();assert.ok((await page.locator('.persona-profile-dialog').textContent()).includes('긴장해요'));await page.locator('[data-close-profile]').click();
    await page.locator('#context-reviewed').check();
    const out=path.resolve(__dirname,'../../output');fs.mkdirSync(out,{recursive:true});
    await page.locator('.context-scroll').evaluate(el=>el.scrollTop=0);
    await page.screenshot({path:path.join(out,'context-desktop.png')});
    await page.locator('[form="context-form"]').click();await page.locator('[data-action="start-simulation"]').waitFor();
    assert.deepEqual(setupBody.context.specialistTeachers||[],[]);assert.equal(setupBody.context.teachingStyle,'기존 수업 방식은 그대로 유지');assert.equal(setupBody.context.duration,'45분');
    assert.equal(setupBody.context.studentPersonas[0].traits.misconceptions,'가로축과 세로축의 단위를 혼동함');
    await page.locator('[data-action="start-simulation"]').click();
    await page.waitForFunction(()=>window.__lessonAudio&&!window.__lessonAudio.paused);
    assert.equal(await page.locator('.lesson-opening-actions [data-action="skip-lesson"]').textContent(),'바로 학생 피드백보기');assert.doesNotMatch(await page.locator('.lesson-opening h3').textContent(),/3분/);assert.equal(simulations,0);assert.ok((await page.locator('.lesson-script').textContent()).replace(/\s/g,'').includes(script.replace(/\s/g,'')));
    assert.ok((await page.locator('.lesson-ready').textContent()).includes('모두 준비됐습니다'));
    assert.equal(await page.evaluate(()=>window.__lessonAudio.playbackRate),1.15);
    await page.locator('.play-control').click();assert.ok(await page.evaluate(()=>window.__lessonAudio.paused));
    await page.locator('#direction').fill('어떤 점이 헷갈리는지 말해 줄래?');await page.locator('[data-action="send-direct"]').click();
    assert.ok(await page.locator('[data-action="next-scene"]').isEnabled());
    const outLesson=path.resolve(__dirname,'../../output');fs.mkdirSync(outLesson,{recursive:true});await page.screenshot({path:path.join(outLesson,'lesson-opening.png')});
    await page.locator('.turn.student').first().waitFor();
    await page.waitForFunction(()=>document.querySelector('#simulation-status')?.textContent.includes('다음 입력을 기다립니다'));
    assert.equal(simulations,1);assert.equal(simulationBodies[0].interactionMode,'direct');assert.equal(simulationBodies[0].opening.skipped,true);assert.ok(await page.evaluate(()=>window.__lessonAudios.every(a=>a.paused)));
    assert.equal(await page.locator('.turn.teacher').count(),0);
    await page.locator('[data-target-student="s1"]').click();await page.locator('#direction').fill('물방울이 생긴 이유를 네 말로 설명해 볼래?');await page.locator('[data-action="send-direction"]').click();
    await page.waitForFunction(()=>document.querySelectorAll('.turn.student').length>=2);assert.deepEqual(simulationBodies.at(-1).targetStudentIds,['s1']);
    assert.equal(simulationBodies.at(-1).interactionMode,'guide');assert.ok(await page.locator('.turn.teacher').count()>0);await page.locator('.play-control').click();
    await page.locator('[data-action="next-scene"]').click();await page.locator('[data-action="skip-lesson"]:enabled').waitFor();
    assert.notEqual(openings[0].point.quote,openings[1].point.quote);assert.ok((await page.locator('#plan-content').textContent()).includes(openings[1].point.quote));
    await page.locator('[data-action="skip-lesson"]').click();await page.locator('.turn.student').first().waitFor();assert.equal(simulationBodies.at(-1).opening.skipped,true);
    await page.locator('.play-control').click();await page.screenshot({path:path.join(out,'simulation-students.png')});
    await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:path.join(out,'simulation-mobile.png'),fullPage:true});await page.setViewportSize({width:1500,height:1050});
    await page.locator('[data-action="to-feedback"]').click();assert.ok((await page.locator('.stage-overline').textContent()).includes('STEP 05'));await page.locator('#feedback').fill('교과 의견을 읽기 전에 작성한 내 피드백입니다.');await page.locator('.teacher-consultation > summary').click();assert.equal(await page.locator('[data-integration-subject]:checked').count(),0);await page.locator('[data-integration-subject][value="수학"]').check();await page.locator('[data-integration-subject][value="과학"]').check();await page.locator('[data-action="review-integration"]').click();
    await page.locator('.integration-review').first().waitFor();assert.equal(integrationBodies[0].lessonScripts.length,2);assert.equal(await page.locator('.integration-review').count(),2);await page.locator('.integration-quote').first().click();await page.locator('.curriculum-sources summary').first().click();await page.screenshot({path:path.join(out,'integration-review.png')});
    assert.equal(await page.locator('.integration-cognition').count(),2);assert.ok((await page.locator('.integration-cognition').first().textContent()).includes('같은 기준의 수량'));
    await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:path.join(out,'integration-cognition-mobile.png'),fullPage:true});await page.setViewportSize({width:1500,height:1050});
    assert.equal(await page.locator('#feedback').inputValue(),'교과 의견을 읽기 전에 작성한 내 피드백입니다.');
    await page.locator('#feedback').fill('학생들이 관찰한 기록을 서로 비교하고 질문하도록 도와주고 싶어요.');
    await page.locator('[data-action="make-proposals"]').click();
    await page.locator('.proposal').first().waitFor();assert.ok((await page.locator('.stage-overline').textContent()).includes('STEP 06'));await page.locator('.proposal .case-reference summary').first().click();
    assert.ok((await page.locator('.proposal .case-reference').first().textContent()).includes(source.location));
    await page.screenshot({path:path.join(out,'cases-review-desktop.png')});
    await page.locator('#proposal-question').fill('기기가 모둠별로 한 대인데 2분 안에 할 수 있을까요?');
    await page.locator('[data-action="send-discussion"]').click();
    await page.locator('[data-action="apply-discussion"]').waitFor();
    assert.equal(await page.locator('[data-proposal="p1"] .revision').textContent(),'모둠별 관찰 결과를 비교합니다.');
    await page.locator('[data-action="apply-discussion"]').click();
    assert.ok((await page.locator('[data-proposal="p1"] .revision').textContent()).includes('2분'));
    await page.locator('[data-decision="apply"][data-id="p1"]').click();
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await page.screenshot({path:path.join(out,'cases-review-mobile.png'),fullPage:true});
    await page.setViewportSize({width:1500,height:1050});
    await page.locator('[data-action="make-final"]').click();
    await page.locator('[data-action="download"]').waitFor();
    assert.ok((await page.locator('.stage-overline').textContent()).includes('STEP 07'));assert.doesNotMatch(await page.locator('body').innerText(),/Open\s*AI/i);assert.equal(finalBody.context.studentPersonas[0].priorKnowledgeLevel,'하');
    assert.equal(finalBody.approved.length,1);assert.equal(finalBody.approved[0].caseReferences.length,1);
    assert.ok(finalBody.approved[0].caseReferences[0].application.includes('2분'));
    await page.locator('.stage-scroll .case-reference summary').first().click();
    await page.screenshot({path:path.join(out,'cases-final.png')});
    const downloadPromise=page.waitForEvent('download');await page.locator('[data-action="download"]').click();
    const download=await downloadPromise;assert.ok(download.suggestedFilename().endsWith('_수정본.pdf'));const pdfPath=path.join(out,'ui-final-download.pdf');await download.saveAs(pdfPath);assert.equal(fs.readFileSync(pdfPath).subarray(0,5).toString(),'%PDF-');
    await page.locator('[data-action="back-proposals"]').click();
    await page.locator('[data-action="back-feedback"]').click();
    await page.locator('[data-action="back-simulation"]').click();
    await page.locator('[data-action="back-attention"]').click();await page.locator('[data-action="back-context"]').click();
    await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(out,'context-mobile.png'),fullPage:true});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    assert.equal(errors.length,0,errors.join('\n'));assert.equal(assists,5);
    console.log('UI passed: persona/context, elementary fields, audio opening and reactions, case citations, discussion confirmation, approved references only in final/download, mobile width.');
  } finally {await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
