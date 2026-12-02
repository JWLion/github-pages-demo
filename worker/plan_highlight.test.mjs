import test from 'node:test';
import assert from 'node:assert/strict';
import {formattedQuoteRange} from '../plan_highlight.js';
const match=(value,quote)=>{const range=formattedQuoteRange(value,quote);return range?value.slice(...range):null;};

test('formatted reference locates values whose labels moved to other table cells',()=>{
  assert.equal(match('태블릿 카메라, 공유 게시판','활용할 AI 디지털 도구: 태블릿 카메라, 공유 게시판'),'태블릿 카메라, 공유 게시판');
  assert.equal(match('관찰, 모둠 토의, 설명','수업 방법: 관찰, 모둠 토의, 설명'),'관찰, 모둠 토의, 설명');
  assert.equal(match('초등학교','학교급: 초등학교'),'초등학교');
  assert.equal(match('각 40분','수업 시간: 각 40분'),'각 40분');
  assert.equal(match('물방울을 관찰하고 생각을 설명한다.','학습 목표： 물방울을 관찰하고 생각을 설명한다.'),'물방울을 관찰하고 생각을 설명한다.');
});
test('PDF line wrapping matches without changing visible text',()=>{
  const cell='모둠별로 차가운 물을 담은 컵을\n관찰한다.';
  assert.equal(match(cell,'전개: 모둠별로 차가운물을 담은 컵을 관찰한다.'),cell);
  assert.equal(match('차가운 컵을 보고 예상한다. 다음으로 기록한다.','도입: 차가운 컵을 보고 예상한다.'),'차가운 컵을 보고 예상한다.');
});
test('a source paragraph split across cells highlights the relevant passages in both cells',()=>{
  const a='모둠별로 차가운 물을 담은 컵을 관찰한다.',b='컵 안과 바깥의 변화를 그림과 글로 기록한다.';
  assert.equal(match(a,`전개: ${a} ${b}`),a);assert.equal(match(b,`전개: ${a} ${b}`),b);
  const quote='차가운 물을 담은 컵을 관찰한다. 컵 안과 바깥의 변화를 그림과 글로';
  assert.equal(match(a,quote),'차가운 물을 담은 컵을 관찰한다.');
  assert.equal(match(b,quote),'컵 안과 바깥의 변화를 그림과 글로');
});
test('related words and shared introductory wording do not highlight unrelated content',()=>{
  const quote='전개: 모둠별로 차가운 물을 담은 컵을 관찰한다.';
  for(const value of ['전개','과학','모둠','물을 관찰한다.','모둠별로 차가운 물을 담은 컵을 정리한다.'])assert.equal(match(value,quote),null);
  assert.equal(match('',quote),null);assert.equal(match('초등학교',''),null);
});
