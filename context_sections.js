export const CONTEXT_SECTIONS = {
  basic:{number:'01',title:'기본정보',fields:['grade','subject','duration','classSize'],prompt:'몇 학년 학생 몇 명과 어떤 과목·주제를 몇 분 동안 수업하나요?',example:'초등 4학년 24명이고, 과학의 물의 상태 변화를 40분 동안 수업합니다.'},
  environment:{number:'02',title:'수업환경',fields:['wifi','devices','resources'],prompt:'학생이 사용할 기기, 인터넷 연결 상태와 교실에서 활용할 수 있는 자료·공간을 알려주세요.',example:'모둠마다 태블릿 한 대가 있고 와이파이가 됩니다. 활동지와 빔 프로젝터를 사용할 수 있어요.'},
  teacher:{number:'03',title:'교사 페르소나 설정',fields:['teachingStyle','teacherPriorities'],prompt:'평소 어떤 말투와 방식으로 수업하나요? 수업에서 꼭 지키고 싶은 원칙도 알려주세요.',example:'짧은 질문을 자주 하고, 학생이 답을 생각할 시간을 충분히 주고 싶어요.'},
  students:{number:'04',title:'학생 페르소나 설정',fields:['studentContext'],prompt:'학생들의 선행지식, 참여 모습, 성격과 어려워하는 점을 알려주세요. 특정 학생은 가상 이름이나 번호로 구별해 주세요.',example:'가상 학생 1은 개념은 알지만 발표를 어려워하고, 학생 2는 옆 친구에게 장난을 자주 칩니다.'}
};
export function scopedContextResult(result,section){
  const spec=CONTEXT_SECTIONS[section];if(!spec)return result;
  return {...result,updates:(result.updates||[]).filter(u=>spec.fields.includes(u.field)),
    ...(section==='students'?{}:{studentPersonas:[],personaUpdates:[]}),specialistTeachers:[]};
}
