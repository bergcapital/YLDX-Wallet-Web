// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DEFI_SCHOOL_QUESTIONS,DEFI_SCHOOL_LEVELS,createDefiSchoolSession,getDefiSchoolQuestion,answerDefiSchoolQuestion,nextDefiSchoolQuestion,useDefiSchoolLifeline} from '../web/defi-school-domain.mjs';
const code=(fn,wanted)=>assert.throws(fn,error=>error.code===wanted);
test('thirty distinct lessons have complete four-language question answer explanation and hint coverage',()=>{
  assert.equal(DEFI_SCHOOL_LEVELS,30);assert.equal(new Set(DEFI_SCHOOL_QUESTIONS.map(item=>item.id)).size,30);
  for(const [index,question]of DEFI_SCHOOL_QUESTIONS.entries()){
    assert.ok(Object.isFrozen(question));assert.ok(Number.isInteger(question.correctIndex)&&question.correctIndex>=0&&question.correctIndex<4);
    for(const locale of ['en','it','es','ru']){const q=getDefiSchoolQuestion(index,locale);assert.ok(Object.isFrozen(q.choices));assert.equal(q.choices.length,4);assert.equal(new Set(q.choices).size,4);assert.ok(q.prompt&&q.why&&q.hint);if(locale!=='ru')assert.equal(/[А-Яа-яЁё]/.test([q.prompt,...q.choices,q.why,q.hint].join(' ')),false);}
  }
  assert.deepEqual(getDefiSchoolQuestion(0,'unsupported'),getDefiSchoolQuestion(0));code(()=>getDefiSchoolQuestion(30),'INVALID_SCHOOL_LEVEL');
});
test('correct answers lock exactly once until explicit Next and complete exactly thirty learning points',()=>{
  let state=createDefiSchoolSession();assert.ok(Object.isFrozen(state.used));
  for(const [index,question]of DEFI_SCHOOL_QUESTIONS.entries()){
    assert.equal(state.questionIndex,index);assert.equal(state.correctCount,index);code(()=>nextDefiSchoolQuestion(state),'SCHOOL_NEXT_UNAVAILABLE');
    const prior=state;state=answerDefiSchoolQuestion(state,question.correctIndex);assert.equal(prior.status,'question');assert.equal(state.status,'correct');assert.equal(state.correctCount,index+1);code(()=>answerDefiSchoolQuestion(state,question.correctIndex),'SCHOOL_QUESTION_LOCKED');code(()=>useDefiSchoolLifeline(state,'hint'),'SCHOOL_QUESTION_LOCKED');state=nextDefiSchoolQuestion(state);
  }
  assert.equal(state.status,'complete');assert.equal(state.correctCount,30);code(()=>nextDefiSchoolQuestion(state),'SCHOOL_NEXT_UNAVAILABLE');code(()=>answerDefiSchoolQuestion(state,0),'SCHOOL_QUESTION_LOCKED');
  assert.equal('balance'in state,false);assert.equal('reward'in state,false);assert.equal('payment'in state,false);
});
test('an incorrect answer ends the attempt with a lesson and cannot progress or add points',()=>{
  const state=createDefiSchoolSession(),wrong=(DEFI_SCHOOL_QUESTIONS[0].correctIndex+1)%4,result=answerDefiSchoolQuestion(state,wrong);assert.equal(result.status,'lesson');assert.equal(result.correctCount,0);assert.equal(result.selectedIndex,wrong);code(()=>nextDefiSchoolQuestion(result),'SCHOOL_NEXT_UNAVAILABLE');code(()=>answerDefiSchoolQuestion(result,1),'SCHOOL_QUESTION_LOCKED');assert.deepEqual(createDefiSchoolSession(),state);
});
test('50:50 removes exactly two incorrect choices and each lifeline is usable once per session',()=>{
  let state=createDefiSchoolSession();state=useDefiSchoolLifeline(state,'fifty');assert.equal(state.hiddenOptions.length,2);assert.equal(state.hiddenOptions.includes(DEFI_SCHOOL_QUESTIONS[0].correctIndex),false);code(()=>answerDefiSchoolQuestion(state,state.hiddenOptions[0]),'INVALID_SCHOOL_CHOICE');code(()=>useDefiSchoolLifeline(state,'fifty'),'SCHOOL_LIFELINE_USED');state=useDefiSchoolLifeline(state,'hint');assert.equal(state.showHint,true);code(()=>useDefiSchoolLifeline(state,'hint'),'SCHOOL_LIFELINE_USED');state=nextDefiSchoolQuestion(answerDefiSchoolQuestion(state,DEFI_SCHOOL_QUESTIONS[0].correctIndex));assert.deepEqual(state.hiddenOptions,[]);assert.equal(state.showHint,false);assert.deepEqual(state.used,{fifty:true,hint:true});code(()=>useDefiSchoolLifeline(state,'hint'),'SCHOOL_LIFELINE_USED');
});
test('malformed sessions choices and lifelines fail without mutation or ambient authority',()=>{
  const state=createDefiSchoolSession();
  for(const bad of [{...state,balance:0},{...state,correctCount:1},{...state,questionIndex:-1},{...state,hiddenOptions:[1,2],used:{fifty:true,hint:false}},{...state,status:'paid'},Object.create(state),null])code(()=>answerDefiSchoolQuestion(bad,0),'INVALID_SCHOOL_SESSION');
  for(const choice of [-1,4,0.5,'1',NaN])code(()=>answerDefiSchoolQuestion(state,choice),'INVALID_SCHOOL_CHOICE');code(()=>useDefiSchoolLifeline(state,'phone'),'INVALID_SCHOOL_LIFELINE');assert.equal(state.status,'question');
});


test('the existing fifteen 0.5.0 lessons remain unchanged while fifteen authored lessons extend the course',()=>{
  const first=DEFI_SCHOOL_QUESTIONS.slice(0,15);assert.equal(createHash('sha256').update(JSON.stringify(first)).digest('hex'),'d05eb285237a4076d58f7daac5f9c7666428aac340e28f52d6be14019f502005');
  assert.equal(DEFI_SCHOOL_QUESTIONS[15].id,'constant-product-amm');assert.equal(DEFI_SCHOOL_QUESTIONS[29].id,'learning-points-boundary');
  for(const locale of ['en','it','es','ru'])assert.equal(getDefiSchoolQuestion(25,locale).choices[2].startsWith('55'),true);
});
