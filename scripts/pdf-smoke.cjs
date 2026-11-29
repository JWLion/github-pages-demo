// Generate actual PDFs in Chrome without API calls or teacher data.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
(async()=>{
  const server=spawn(process.execPath,['preview.mjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:'3104'},windowsHide:true});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage(),errors=[],remote=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:3104'))remote.push(r.url());});
    await page.goto('http://127.0.0.1:3104/');
    const result=await page.evaluate(async()=>{
      const {SAMPLE_PLAN,SAMPLE_LAYOUT}=await import('./sample_plan.js');const {createFinalPdfBlob,finalPdfFilename}=await import('./pdf_export.js');
      const formatted=structuredClone(SAMPLE_LAYOUT);formatted.flow[0].steps[1].content=Array.from({length:65},(_,i)=>`관찰 ${i+1}: 컵 바깥의 물방울을 살펴보고 자신의 생각과 관찰 사실을 구분하여 친구에게 설명합니다.`).join('\n');
      const final={title:'물방울 관찰과 설명',corePlan:SAMPLE_PLAN+'\n교사 요청 확인: 학생이 자기 생각을 바꾼 이유를 설명한다.',revisedPlan:SAMPLE_PLAN,formatted,
        sessionExamples:[{session:'1차시',example:'가상 사례: 차가운 컵과 실온의 컵을 비교합니다.',teachingUse:'관찰한 사실을 먼저 말하고 이유를 비교합니다.'}],
        studentOpinions:[{name:'가상 학생 1',bullets:['물방울이 컵 안에서 샜는지 궁금해함.','관찰 사실과 자신의 예상을 구분하는 도움이 필요함.']}],
        caseReferences:[{title:'가상 테스트 수업사례',file:'테스트 사례.pdf',location:'PDF 3쪽',sourceQuote:'학생이 관찰 결과를 근거로 설명한다.',application:'짝과 먼저 이유를 나눕니다.'}]};
      const blob=await createFinalPdfBlob(final);const base64=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob);});
      const second=await createFinalPdfBlob({title:'간단한 수정본',revisedPlan:'수업명: 한글 PDF 확인\n수업 시간: 40분\n도입: 물방울을 관찰한다.\n전개: 까닭을 설명한다.\n정리: 친구의 의견을 듣는다.'});
      return {base64,bytes:blob.size,mime:blob.type,secondBytes:second.size,filename:finalPdfFilename('교안.pdf')};
    });
    assert.equal(result.mime,'application/pdf');assert.ok(result.bytes>5000);assert.ok(result.secondBytes>5000);assert.equal(result.filename,'교안_수정본.pdf');assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    const out=path.resolve(__dirname,'../../output/pdf');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'pdf-export-long-test.pdf'),Buffer.from(result.base64,'base64'));
    console.log(JSON.stringify({passed:true,bytes:result.bytes,secondBytes:result.secondBytes,remoteRequests:remote.length}));
  }finally{await browser.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
