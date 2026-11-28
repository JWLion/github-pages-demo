import test from 'node:test';
import assert from 'node:assert/strict';
import {createLessonOpening} from '../lesson_opening.js';
test('stopping preparation discards late results and never starts reactions',async()=>{
  let resolve,calls=0,completed=0;
  const opening=createLessonOpening({api:()=>{calls++;return new Promise(r=>{resolve=r;});},getPayload:()=>({}),onChange:()=>{},onPause:()=>{},onComplete:()=>completed++});
  const pending=opening.resume();assert.equal(opening.state.phase,'preparing');opening.pause();resolve({script:'late result'});await pending;
  assert.equal(calls,1);assert.equal(opening.state.script,'');assert.equal(completed,0);assert.equal(opening.state.completed,false);
});
test('autoplay rejection can be resumed; audio completion triggers exactly one reaction start',async()=>{
  const original=globalThis.Audio;let player,calls=0,completed=0,pauses=0;
  class FakeAudio{constructor(){player=this;this.duration=180;this.currentTime=0;}async play(){if(++calls===1)throw new DOMException('User gesture required','NotAllowedError');}pause(){}removeAttribute(){}load(){}}
  globalThis.Audio=FakeAudio;
  const opening=createLessonOpening({api:async route=>route==='lesson-opening'?{script:'prepared'}:{base64:btoa('audio'),mime:'audio/wav',script:'spoken transcript'},getPayload:()=>({}),onChange:()=>{},onPause:()=>pauses++,onComplete:()=>completed++});
  try{
    await opening.resume();assert.equal(opening.state.phase,'paused');assert.equal(pauses,1);assert.equal(completed,0);assert.equal(opening.state.script,'spoken transcript');
    await opening.resume();assert.equal(opening.state.phase,'playing');player.onended();player.onended();assert.equal(completed,1);assert.equal(opening.state.completed,true);
    opening.reset();assert.equal(opening.state.script,'');assert.equal(opening.state.completed,false);
  }finally{opening.dispose();globalThis.Audio=original;}
});
