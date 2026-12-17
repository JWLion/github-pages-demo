import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLessonScenes,lessonSceneGroups,lessonSceneGoal} from '../lesson_scenes.js';
import {renderSimulationBoard} from '../simulation_view.js';
import {SAMPLE_PLAN,SAMPLE_LAYOUT} from '../sample_plan.js';
import {beginActivity,WAIT_DELAY_MS,showReviewNotice} from '../ui_feedback.js';

test('session and phase selections address distinct grounded scenes and highlight only the selected phase',()=>{
  const scenes=buildLessonScenes(SAMPLE_PLAN,SAMPLE_LAYOUT),groups=lessonSceneGroups(scenes);
  assert.deepEqual(groups.map(g=>g.label),['1차시','2차시']);
  assert.deepEqual(groups.map(g=>g.scenes.map(s=>s.index)),[[0,1,2],[3,4,5]]);
  assert.ok(scenes.every(s=>SAMPLE_PLAN.includes(s.quote)));
  const html=renderSimulationBoard({scenes,sceneIndex:4,plan:SAMPLE_PLAN,layout:SAMPLE_LAYOUT,script:'선택 구간 대본',turns:'선택 구간 반응',controls:'',targets:'',intervention:'',draft:'<script>'});
  assert.match(html,/2차시 · 학습목표/);
  assert.match(html,/data-index="4" aria-pressed="true" class="active"/);
  assert.match(html,/data-index="3" aria-pressed="true" class="active">2차시/);
  assert.doesNotMatch(html,/data-index="0" aria-pressed="true"|<script>|음성|lesson-speech/);
  assert.match(html,/선택 구간 대본/);assert.match(html,/선택 구간 반응/);
});

test('objectives distinguish grounded session-specific and common goals without inventing missing content',()=>{
  const scene={sessionId:'session-0'};
  assert.equal(lessonSceneGoal(SAMPLE_PLAN,SAMPLE_LAYOUT,scene).label,'지도안 공통 학습목표');
  const layout=structuredClone(SAMPLE_LAYOUT);
  layout.flow[0].objective='원문에 없는 목표';
  assert.equal(lessonSceneGoal(SAMPLE_PLAN,layout,scene).label,'지도안 공통 학습목표');
  layout.flow[0].objective=SAMPLE_LAYOUT.objectives[0].text;
  assert.equal(lessonSceneGoal(SAMPLE_PLAN,layout,scene).label,'차시 학습목표');
  assert.match(lessonSceneGoal('활동만 있는 문서',{objectives:[{text:'없는 목표'}]},scene).text,/별도로 제시되지/);
});

test('loading overlays wait four seconds, retain input blocking and clean up correctly; review limits create no popup',()=>{
  const previous={document:globalThis.document,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
  const timers=new Map(),nodes=[];const app={inert:false};let id=0;
  globalThis.setTimeout=(fn,ms)=>{const next=++id;timers.set(next,{fn,ms});return next;};
  globalThis.clearTimeout=id=>timers.delete(id);
  globalThis.document={querySelector:s=>s==='#app'?app:null,createElement:()=>({dataset:{},remove(){const i=nodes.indexOf(this);if(i>=0)nodes.splice(i,1);}}),body:{append:el=>nodes.push(el)}};
  let finish;
  try{
    finish=beginActivity('지도안 읽는 중','',true);
    assert.equal(WAIT_DELAY_MS,4000);assert.equal(nodes.length,0);assert.equal(app.inert,true);
    assert.deepEqual([...timers.values()].map(t=>t.ms),[4000]);
    [...timers.values()][0].fn();assert.equal(nodes.length,1);
    showReviewNotice(['재시도 한도']);assert.equal(nodes.length,1);
    finish();assert.equal(nodes.length,0);assert.equal(timers.size,0);assert.equal(app.inert,false);
    const short=beginActivity();short();assert.equal(nodes.length,0);assert.equal(timers.size,0);
  }finally{finish?.();Object.assign(globalThis,previous);}
});
