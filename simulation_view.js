import {lessonSceneGroups,lessonSceneGoal} from './lesson_scenes.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderSimulationBoard({scenes,sceneIndex,plan,layout,script,turns,controls,targets,intervention,draft}){
  const point=scenes[sceneIndex]||{},groups=lessonSceneGroups(scenes);
  const group=groups.find(g=>g.scenes.some(s=>s.index===sceneIndex))||groups[0];
  const goal=lessonSceneGoal(plan,layout,point);
  return `<section class="simulation-board" aria-label="수업 대본과 학생 대화">
    <header class="simulation-focus"><div class="simulation-objective"><h2>${esc(group?.label||'수업')} · 학습목표</h2><span>${esc(goal.label)}</span><p>${esc(goal.text)}</p></div>
      <nav class="simulation-phase-tabs" aria-label="수업 구간 선택">${(group?.scenes||[]).map(s=>`<button type="button" data-action="select-scene" data-index="${s.index}" aria-pressed="${s.index===sceneIndex}" class="${s.index===sceneIndex?'active':''}" title="${esc(s.quote)}"><strong>${esc(s.stage)}</strong><span>${esc(s.quote)}</span></button>`).join('')}</nav>
    </header>
    <div class="simulation-layout">
      <section class="script-pane"><header class="simulation-pane-head"><h3>수업 대본</h3><span>${esc(point.title)}</span></header><div id="lesson-opening-slot" class="script-scroll" tabindex="0" aria-label="선택한 구간의 수업 대본">${script}</div></section>
      <section class="dialogue-pane"><header class="simulation-pane-head"><h3>학생 대화 시뮬레이션</h3>${controls}</header><p id="simulation-status" class="simulation-status" role="status"></p><div class="transcript" tabindex="0" aria-label="학생 대화" aria-live="polite" aria-relevant="additions">${turns||'<p class="dialogue-placeholder">대본이 준비되면 학생들의 반응이 이어집니다.</p>'}</div></section>
      <section class="lesson-point-panel" aria-label="수업 포인트 선택"><h3>수업 포인트 선택</h3><div class="lesson-session-buttons">${groups.map(g=>`<button type="button" data-action="select-scene" data-index="${g.scenes[0].index}" aria-pressed="${g.id===group?.id}" class="${g.id===group?.id?'active':''}">${esc(g.label)}</button>`).join('')}</div><p>차시를 고른 뒤 위에서 도입·전개·마무리를 선택하세요.</p></section>
      <section class="simulation-chat" aria-label="마스터 채팅"><h3>마스터 채팅</h3><p class="master-instruction">반응을 더 보고 싶은 사람과 어떤 점이 궁금한지 자유롭게 입력해보세요.</p><div id="student-targets">${targets}</div><input class="chat-input" id="direction" aria-label="시뮬레이션 추가 요청" aria-describedby="intervention-mode-help" maxlength="1200" value="${esc(draft)}" placeholder="학생에게 할 말이나 대화의 방향을 입력하세요"><div id="intervention-controls">${intervention}</div><p class="master-intervention-hint">학생들의 반응에 대해서 실제로 유저가 개입하면 어떤 반응을 보일지도 확인해볼 수 있습니다.</p></section>
    </div>
    <footer class="panel-footer"><button type="button" class="text-button" data-action="back-context">← 맥락 수정</button><small>가상 학생 반응은 실제 학생의 예측이 아닙니다.</small><button type="button" class="primary next-step" data-action="to-feedback">교사 피드백 →</button></footer>
  </section>`;
}
