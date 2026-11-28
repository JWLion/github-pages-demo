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
    page.on('pageerror',e=>errors.push(e.message));let setupBody,assists=0;
    await page.route('https://lesson-lab-demo-api.museon1004.workers.dev/**',async route=>{
      const name=new URL(route.request().url()).pathname.split('/').at(-1);
      let json={ok:true};
      if(name==='context-assist'){assists++;const data=route.request().postDataJSON();assert.equal('plan' in data,false);json={reply:'선생님이 말씀하신 내용을 확인합니다.',questions:['평소 어떤 방식으로 설명하시나요?'],updates:data.message?[{field:'grade',value:'초등학교 5학년',sourceQuote:'초등학교 5학년'},{field:'subject',value:'과학 · 에너지',sourceQuote:'과학 · 에너지'},{field:'devices',value:'모둠별 기기',sourceQuote:'모둠별 기기'}]:[],studentPersonas:[],specialistTeachers:[]};}
      if(name==='context-transcribe')json={transcript:'모둠별 기기를 씁니다.'};
      if(name==='setup'){setupBody=route.request().postDataJSON();json={teacher:{name:'주교사',styleSummary:'질문하며 기다리기'},teachers:[{name:'수학 교사'}],students:[{id:'s1',name:'가상 학생',personaKeyword:'발표에 신중'}]};}
      if(name==='attention')json={points:[{id:'p1',title:'자료 읽기',reason:'단위 이해',questionToExplore:'단위를 이해하나요?',quote:''}]};
      if(name==='simulate-stream'){
        const events=[{type:'turn',turn:{speaker:'수학 교사',role:'teacher',subject:'수학',text:'그래프의 단위를 비교해 봅시다.',meta:'교과융합',sources:[{file:'수학.pdf',page:10,text:'자료를 해석한다.',codes:['[6수01-01]']}]}},{type:'done'}];
        return route.fulfill({contentType:'text/event-stream',body:events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')});
      }
      await route.fulfill({json});
    });
    await page.goto('http://127.0.0.1:3102/');
    await page.locator('#access-code').fill('test-team-code-12345');await page.locator('[data-action="sample"]').click();
    await page.locator('#teachingStyle').fill('기존 수업 방식은 그대로 유지');
    await page.locator('[data-specialist][value="수학"]').check();
    await page.locator('[data-action="context-open"]').click();
    await page.locator('.context-message.assistant').waitFor();
    assert.equal(await page.locator('#grade').inputValue(),'');
    assert.equal(await page.locator('#subject').inputValue(),'');
    assert.ok((await page.locator('.assistant-heading h3').textContent()).includes('[음성모드] 편하게 말로 알려주시면 제가 채워드릴게요'));
    assert.ok((await page.locator('.assistant-heading p').textContent()).includes('(아래 칸에 직접 채우시는 것도 가능합니다)'));
    const recordBox=await page.locator('[data-action="context-record"]').boundingBox(), sendBox=await page.locator('[data-action="context-send"]').boundingBox();
    assert.ok(recordBox.x<sendBox.x);
    await page.locator('#context-message').fill('초등학교 5학년 과학 · 에너지 수업이고 모둠별 기기를 씁니다.');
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
    await page.locator('[data-action="context-record"]').click();
    await page.waitForFunction(()=>document.querySelector('[data-action="context-record"]')?.textContent.includes('종료'));
    assert.ok(await page.locator('[data-action="context-open"]').isDisabled());
    await page.waitForTimeout(1100);
    await page.locator('[data-action="context-record"]').click();
    await page.waitForFunction(()=>!document.querySelector('#context-reviewed')?.disabled);
    await page.locator('#context-reviewed').check();
    const out=path.resolve(__dirname,'../../output');fs.mkdirSync(out,{recursive:true});
    await page.locator('.context-scroll').evaluate(el=>el.scrollTop=0);
    await page.screenshot({path:path.join(out,'context-desktop.png')});
    await page.locator('[form="context-form"]').click();await page.locator('[data-action="start-simulation"]').waitFor();
    assert.deepEqual(setupBody.context.specialistTeachers,['수학']);assert.equal(setupBody.context.teachingStyle,'기존 수업 방식은 그대로 유지');
    await page.locator('[data-action="start-simulation"]').click();await page.locator('.curriculum-sources').first().waitFor();
    await page.locator('[data-action="toggle-play"]').click();
    assert.ok((await page.locator('.persona-tag').allTextContents()).some(t=>t.includes('수학')));
    await page.locator('.curriculum-sources summary').first().click();await page.screenshot({path:path.join(out,'simulation-curriculum.png')});
    await page.locator('[data-action="back-attention"]').click();await page.locator('[data-action="back-context"]').click();
    await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(out,'context-mobile.png'),fullPage:true});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    assert.equal(errors.length,0,errors.join('\n'));assert.equal(assists,4);
    console.log('UI passed: conversation, audio, preserved edits, review gate, teacher selection, source display, mobile width.');
  } finally {await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
