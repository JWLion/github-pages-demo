const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const WAIT_MESSAGE='최대한 빠르게 작업하고 있습니다. 조금만 기다려주시면, 양질의 융합수업 지도안으로 찾아뵙겠습니다.';
export const BACK_NAVIGATION_MESSAGE='현재까지 입력된 정보들과 생성정보들이 사라질 수 있습니다. 계속하시겠습니까?';
const cat=`<div class="cat-playground" aria-hidden="true"><div class="running-cat"><svg viewBox="0 0 120 85"><path d="M91 49q33-30 15-36" fill="none" stroke="#d89a60" stroke-width="10" stroke-linecap="round"/><ellipse cx="68" cy="53" rx="30" ry="21" fill="#efba83"/><path class="cat-paws" d="M50 66l-9 12m37-12 11 12" stroke="#d89a60" stroke-width="10" stroke-linecap="round"/><path d="M15 30 12 5 34 18 49 8 55 34" fill="#efba83" stroke="#b97f4d" stroke-width="2"/><ellipse cx="32" cy="35" rx="24" ry="22" fill="#efba83"/><path d="m17 14 2 12 10-6m18-4-9 5 10 5" fill="#edb4a3"/><circle cx="23" cy="34" r="3" fill="#40382f"/><circle cx="41" cy="34" r="3" fill="#40382f"/><path d="m28 42 4 3 4-3m-4 3v4m-15-8L2 38m15 8L2 49m45-8 15-3m-15 8 15 3" fill="none" stroke="#694c3c" stroke-width="2" stroke-linecap="round"/></svg></div><span class="cat-spark">✦</span></div>`;
const tasks=new Map();let activityId=0,overlay;
function refreshActivity(){
  const pending=[...tasks.values()],immediate=pending.find(t=>t.immediate),delayed=pending.some(t=>t.ready);
  if(!immediate&&!delayed){overlay?.remove();overlay=null;return;}
  if(!overlay){overlay=document.createElement('div');document.body.append(overlay);}
  overlay.className='loading-overlay'+(immediate?'':' background-wait');
  const view=immediate||pending.find(t=>t.ready);
  const key=JSON.stringify([Boolean(immediate),delayed,view.title,view.detail]);
  if(overlay.dataset.view===key)return;overlay.dataset.view=key;
  overlay.innerHTML=`<div class="loading-card" role="status" aria-live="polite">${delayed?cat:'<div class="spinner"></div>'}<strong>${esc(view.title||'AI가 작업하고 있어요')}</strong><p>${esc(delayed?WAIT_MESSAGE:view.detail||'잠시만 기다려 주세요.')}</p></div>`;
}
export function beginActivity(title='',detail='',immediate=false){
  const id=++activityId,task={title,detail,immediate,ready:false};tasks.set(id,task);
  const timer=setTimeout(()=>{task.ready=true;refreshActivity();},3000);refreshActivity();
  let finished=false;return()=>{if(finished)return;finished=true;clearTimeout(timer);tasks.delete(id);refreshActivity();};
}
export function showMessage(message,isError=true){
  message=String(message).replace(/Open\s*AI\b/gi,'AI');
  if(!isError){document.querySelector('.toast')?.remove();const el=document.createElement('div');el.className='toast';el.setAttribute('role','status');el.textContent=message;document.body.append(el);setTimeout(()=>el.remove(),6500);return;}
  const existing=document.querySelector('.error-dialog');
  if(existing){existing.querySelector('.error-message').textContent=message;return;}
  const previous=document.activeElement,dialog=document.createElement('dialog');dialog.className='error-dialog';
  dialog.setAttribute('aria-labelledby','error-dialog-title');dialog.setAttribute('aria-describedby','error-dialog-message');
  dialog.innerHTML='<div class="error-symbol" aria-hidden="true">!</div><h2 id="error-dialog-title">확인이 필요해요</h2><p id="error-dialog-message" class="error-message"></p><button type="button" class="primary">확인</button>';
  dialog.querySelector('p').textContent=message;dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{dialog.remove();if(previous?.isConnected)previous.focus();},{once:true});
  document.body.append(dialog);dialog.showModal();dialog.querySelector('button').focus();
}
export function showReviewNotice(warnings=[]){
  if(!warnings.length)return;
  document.querySelector('.review-notice')?.remove();const el=document.createElement('aside');el.className='review-notice';el.setAttribute('role','status');
  el.innerHTML='<strong>결과를 먼저 보여드립니다</strong><p>최대 3회 다시 생성했지만 검토 의견이 남아 있습니다. 내용을 확인한 뒤 사용해 주세요.</p><details><summary>남은 점검 사항 보기</summary><ul>'+warnings.map(w=>`<li>${esc(w)}</li>`).join('')+'</ul></details><button type="button" aria-label="검토 안내 닫기">닫기</button>';
  el.querySelector('button').onclick=()=>el.remove();document.body.append(el);
}
