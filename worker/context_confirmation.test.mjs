import test from 'node:test';
import assert from 'node:assert/strict';
import {hasSparsePersonaInformation} from '../persona_profile.js';
import {renderContextStage} from '../context_stage.js';
import {PERSONA_KEYWORDS} from '../persona_keywords.js';
import {ensureChallengingPersona} from '../persona_identity.js';

test('default names and automatically repeated behavior text do not count as rich persona information',()=>{
  const studentPersonas=ensureChallengingPersona([{id:'a',name:'김하린',keywords:[]},{id:'b',name:'이지우',keywords:[]}]);
  assert.equal(hasSparsePersonaInformation({studentPersonas}),true);
  assert.equal(hasSparsePersonaInformation({studentPersonas:[studentPersonas[1]]}),true);
  assert.equal(hasSparsePersonaInformation({}),true);
  assert.equal(hasSparsePersonaInformation({studentPersonas:[{name:'김하린',traits:{gender:'미지정',family:'가족과 거주',grade:'3학년'}}]}),true);
});

test('visible choices, hidden interview details and shared class context count without requiring demographics',()=>{
  for(const context of [
    {studentPersonas:[{priorKnowledgeLevel:'하',keywords:['외향성 · 조용히 생각함']}]},
    {studentPersonas:[{traits:{priorKnowledge:'분리배출을 처음 배움',emotion:'발표를 앞두고 긴장함'}}]},
    {studentPersonas:[{keywords:['수업시간에 떠듦'],description:'수업시간에 떠듦\n옆 친구에게 장난감 이야기를 합니다.'}]},
    {studentContext:'분류는 할 수 있지만 기준을 설명하기 어려워합니다.',studentPersonas:[{keywords:['개방성 · 호기심이 많음']}]}
  ])assert.equal(hasSparsePersonaInformation(context),false);
});

test('unknown placeholders are not details and sparse-majority detection uses every student',()=>{
  const empty={description:'미지정',traits:{priorKnowledge:'잘 모르겠어요',emotion:'모름'}};
  const rich={priorKnowledgeLevel:'중',description:'먼저 생각한 뒤 짝에게 의견을 말합니다.'};
  assert.equal(hasSparsePersonaInformation({studentPersonas:[empty]}),true);
  assert.equal(hasSparsePersonaInformation({studentPersonas:[rich,empty,empty]}),true);
  assert.equal(hasSparsePersonaInformation({studentPersonas:[rich,rich,empty]}),false);
  assert.equal(hasSparsePersonaInformation({studentPersonas:[rich,empty]}),true);
});

test('both manual and AI-assisted context entry require a completed review before starting',()=>{
  for(const used of [false,true]){
    const assistant={used,messages:[],questions:[],changes:[],open:false,reviewed:false};
    const html=renderContextStage({},PERSONA_KEYWORDS,assistant);
    assert.match(html,/id="context-reviewed"/);
    assert.match(html,/<button type="submit" form="context-form"[^>]*disabled/);
    const reviewed=renderContextStage({},PERSONA_KEYWORDS,{...assistant,reviewed:true});
    assert.doesNotMatch(reviewed,/<button type="submit" form="context-form"[^>]*disabled/);
  }
});
