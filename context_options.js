export const CONTEXT_OPTIONS={wifi:['사용 가능','제한적','사용 어려움'],devices:['학생 개인 기기','모둠별 기기','교사 기기만','기기 없음']};
const compact=value=>String(value||'').replace(/\s+/g,'').toLowerCase();
const hardware=/기기|디바이스|태블릿|태블렛|패드|컴퓨터|노트북|휴대폰|스마트폰|크롬북/;
const network=/와이파이|인터넷|wifi|무선랜/i;
const uncertain=/[?？]|모르|미정|확인해|확인해야|있으면|없으면|된다면|되면|가능하면|싶|좋겠|예를들|예시|일지도|있는지|되는지|인지|있을까|없을까/;

function classified(field,source){
  const t=compact(source);if(!t||uncertain.test(t))return '';
  if(field==='wifi'){
    if(!network.test(t))return '';
    if(/안돼|안되|되지않|되지는않|가능하지않|불가|불가능|없|못쓰|못써|사용못|사용안|사용하지않|쓰지않|어려|안터/.test(t))return '사용 어려움';
    if(/불안정|제한|가끔|느려|느리|느림|끊/.test(t))return '제한적';
    if(/않/.test(t))return '';
    if(/가능|잘돼|잘되|다돼|다되|되고|됩니다|돼요|되요|된다|연결되|연결돼|터져|있어|있다|있습니다|있고|있는데|있음/.test(t))return '사용 가능';
  }else{
    if(!hardware.test(t))return '';
    if(/학생.*(?:없|못쓰|못써)/.test(t)&&/(?:교사|선생님).*(?:있|사용|가능)/.test(t))return '교사 기기만';
    if(/없|못쓰|못써|사용안|사용하지않|쓰지않|불가|불가능/.test(t)){
      if(/없지않|없는건아니|없는것은아니/.test(t))return '';
      if(/모둠|조별|조마다|학생|교사|선생님|개인/.test(t)&&!/아무|어떤|전혀|모두|전체/.test(t))return '';
      return '기기 없음';
    }
    const values=[];
    if(/각자|개인|1인1|일인일|한명당|한명에|한명.*한대|학생마다|아이들마다|학생.*한대씩|한대씩.*학생/.test(t))values.push('학생 개인 기기');
    // A group may have one device for every member. Group location does not
    // contradict an explicit per-student allocation; actual sharing does.
    const shared=/모둠|조별|조마다|그룹/.test(t)&&(/공유|나눠|나누어|번갈아|돌려/.test(t)||/(?:모둠마다|모둠당|모둠별|조마다|조별)(?:(?!학생|아이|각자|개인).){0,20}(?:한대|1대)/.test(t));
    if(/모둠|조별|조마다|그룹/.test(t)&&(!values.length||shared))values.push('모둠별 기기');
    if(/(?:교사|선생님|저|제|나)만.*(?:기기|태블릿|컴퓨터|노트북)|(?:교사|선생님|제|저).*(?:기기|태블릿|컴퓨터|노트북).*(?:만|한대)/.test(t))values.push('교사 기기만');
    if(values.length===1)return values[0];
  }
  return '';
}

// Classify explicit teacher statements, never the plan or an assistant's guesses.
export function extractEnvironmentUpdates(message){
  const clauses=String(message||'').split(/(?<=[.!?。！？\n])|그리고|하지만|그런데|다만/).map(s=>s.trim()).filter(Boolean);
  const found={wifi:[],devices:[]};
  for(const clause of clauses){
    const start=clause.search(network);let wifiQuote='';
    if(start>=0){
      const after=clause.slice(start);
      const end=after.search(/학생|아이들|모둠|조별|조마다|각자|개인|한\s*명|1\s*인|교사|선생님|태블릿|태블렛|기기|노트북|컴퓨터|크롬북|스마트폰/);
      wifiQuote=(end<0?after:after.slice(0,end)).trim();
      const value=classified('wifi',wifiQuote);if(value)found.wifi.push({field:'wifi',value,sourceQuote:wifiQuote});
    }
    const deviceQuote=wifiQuote?clause.replace(wifiQuote,'').trim():clause;
    const value=classified('devices',deviceQuote);if(value)found.devices.push({field:'devices',value,sourceQuote:clause});
  }
  return Object.values(found).flatMap(items=>new Set(items.map(i=>i.value)).size===1?[items.at(-1)]:[]);
}

export function supportedEnvironmentOption(field,value,quote){
  if(!CONTEXT_OPTIONS[field]?.includes(value))return false;
  if(compact(quote)===compact(value))return true;
  return extractEnvironmentUpdates(quote).some(u=>u.field===field&&u.value===value);
}
