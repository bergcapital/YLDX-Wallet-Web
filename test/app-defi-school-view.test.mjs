// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFI_SCHOOL_COPY,mountDefiSchool} from '../web/app-defi-school-view.mjs';
import {DEFI_SCHOOL_QUESTIONS,getDefiSchoolQuestion} from '../web/defi-school-domain.mjs';
class Element{
  constructor(tag,doc){this.tagName=tag.toUpperCase();this.doc=doc;this.children=[];this.attributes=new Map();this.listeners=new Map();this._text='';this.disabled=false;this.hidden=false;this.className='';}
  set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(item=>item.textContent).join('');}
  set innerHTML(_){assert.fail('Only safe native DOM text');}append(...items){this.children.push(...items);}replaceChildren(...items){this._text='';this.children=[];this.append(...items);}
  setAttribute(name,value){this.attributes.set(name,String(value));}getAttribute(name){return this.attributes.get(name)??null;}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  fire(type='click',extra={}){if(type==='click'&&(this.disabled||this.hidden))return;const event={type,target:this,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;},...extra};for(const fn of [...this.listeners.get(type)??[]])fn(event);return event;}focus(){this.doc.activeElement=this;}
}
const all=node=>[node,...node.children.flatMap(all)],action=(host,id)=>all(host).find(node=>node.getAttribute('data-school-action')===id),handlers=node=>all(node).reduce((sum,item)=>sum+[...item.listeners.values()].reduce((n,set)=>n+set.size,0),0);
function fixture(locale='en'){
  const doc={activeElement:null,createElement(tag){assert.equal(['input','form','iframe','script'].includes(tag),false);return new Element(tag,doc);}},scope={},back=[];for(const name of ['fetch','localStorage','sessionStorage','Telegram','open','setTimeout','matchMedia'])Object.defineProperty(scope,name,{get(){assert.fail('No ambient I/O or timer: '+name);}});const host=new Element('div',doc);let language=locale;const view=mountDefiSchool({document:doc,window:scope,container:host,getLocale:()=>language,onBack:()=>back.push('back')});return {host,doc,view,back,setLocale(value){language=value;}};
}
test('four locales have complete UI copy and all thirty visible lessons without fallback Russian or outside requests',()=>{
  for(const locale of ['en','it','es','ru']){const c=DEFI_SCHOOL_COPY[locale];assert.deepEqual(Object.keys(c).sort(),Object.keys(DEFI_SCHOOL_COPY.en).sort());const f=fixture(locale);assert.ok(f.host.textContent.includes(c.intro));assert.ok(f.host.textContent.includes(c.local));assert.equal(action(f.host,'next'),undefined);action(f.host,'start').fire();
    for(const [index,question]of DEFI_SCHOOL_QUESTIONS.entries()){
      const meter=all(f.host).find(node=>node.tagName==='PROGRESS');assert.ok(meter);assert.equal(meter.max,30);assert.equal(meter.value,index);assert.equal(meter.getAttribute('aria-valuetext'),c.points(index));assert.equal(f.doc.activeElement.textContent,getDefiSchoolQuestion(index,locale).prompt);assert.equal(all(f.host).filter(node=>node.getAttribute('data-school-action')?.startsWith('answer-')).length,4);assert.equal(all(f.host).filter(node=>node.className==='app-school-step').length,30);if(locale!=='ru')assert.equal(/[А-Яа-яЁё]/.test(f.host.textContent),false);action(f.host,'answer-'+question.correctIndex).fire();assert.equal(all(f.host).find(node=>node.tagName==='PROGRESS').value,index+1);assert.ok(f.host.textContent.includes(getDefiSchoolQuestion(index,locale).why));assert.ok(all(f.host).filter(node=>node.getAttribute('data-school-action')?.startsWith('answer-')).every(node=>node.disabled));action(f.host,'next').fire();
    }
    assert.equal(all(f.host).find(node=>node.tagName==='PROGRESS').value,30);assert.ok(f.host.textContent.includes(c.complete));assert.ok(f.host.textContent.includes(c.points(30)));assert.equal(action(f.host,'next'),undefined);action(f.host,'restart').fire();assert.ok(f.host.textContent.includes(c.level(1)));assert.ok(f.host.textContent.includes(c.points(0)));f.view.dispose();
  }
});
test('lifelines have real one-use effects without granting points or enabling hidden answers',()=>{
  const f=fixture();action(f.host,'start').fire();action(f.host,'lifeline-fifty').fire();let choices=all(f.host).filter(node=>node.getAttribute('data-school-action')?.startsWith('answer-'));assert.equal(choices.filter(node=>node.hidden).length,2);assert.equal(choices.find(node=>node.getAttribute('data-school-action')==='answer-'+DEFI_SCHOOL_QUESTIONS[0].correctIndex).hidden,false);assert.equal(action(f.host,'lifeline-fifty').disabled,true);action(f.host,'lifeline-hint').fire();assert.ok(f.host.textContent.includes(getDefiSchoolQuestion(0).hint));assert.equal(action(f.host,'lifeline-hint').disabled,true);assert.ok(f.host.textContent.includes(DEFI_SCHOOL_COPY.en.points(0)));action(f.host,'answer-'+DEFI_SCHOOL_QUESTIONS[0].correctIndex).fire();action(f.host,'next').fire();assert.equal(action(f.host,'lifeline-fifty').disabled,true);assert.equal(action(f.host,'lifeline-hint').disabled,true);assert.equal(all(f.host).filter(node=>node.className==='app-school-hint').length,0);f.view.dispose();
});
test('wrong answers display the real explanation and a restart without advancing the ladder',()=>{
  const f=fixture();action(f.host,'start').fire();action(f.host,'answer-0').fire();assert.ok(f.host.textContent.includes(DEFI_SCHOOL_COPY.en.lesson));assert.ok(f.host.textContent.includes(getDefiSchoolQuestion(0).why));assert.equal(action(f.host,'next'),undefined);assert.equal(action(f.host,'answer-1').getAttribute('data-answer-state'),'correct');assert.equal(action(f.host,'answer-0').getAttribute('data-answer-state'),'incorrect');action(f.host,'restart').fire();assert.equal(action(f.host,'answer-0').disabled,false);assert.ok(f.host.textContent.includes(DEFI_SCHOOL_COPY.en.points(0)));f.view.dispose();
});
test('locale refresh preserves an answered session and lifeline use while removing stale handlers',()=>{
  const f=fixture();action(f.host,'start').fire();action(f.host,'lifeline-hint').fire();const oldPage=f.host.children[0],oldAnswer=action(f.host,'answer-1');f.setLocale('it');f.view.refresh();assert.equal(handlers(oldPage),0);assert.equal(action(f.host,'lifeline-hint').disabled,true);assert.equal(f.doc.activeElement.textContent,getDefiSchoolQuestion(0,'it').prompt);oldAnswer.fire();assert.equal(action(f.host,'next'),undefined);action(f.host,'answer-1').fire();f.setLocale('es');f.view.refresh();assert.ok(f.host.textContent.includes(DEFI_SCHOOL_COPY.es.correct));assert.equal(action(f.host,'answer-1').disabled,true);f.setLocale('unknown');f.view.refresh();assert.ok(f.host.textContent.includes(DEFI_SCHOOL_COPY.en.correct));f.view.dispose();
});
test('back Escape and disposal erase session and callbacks fire once without stale navigation',()=>{
  const f=fixture();action(f.host,'start').fire();const stale=action(f.host,'answer-1');const event=f.host.fire('keydown',{key:'Escape'});assert.equal(event.prevented,true);assert.equal(event.stopped,true);assert.deepEqual(f.back,['back']);assert.equal(f.host.children.length,0);assert.equal(handlers(f.host),0);stale.fire();assert.equal(f.view.handleBack(),false);f.view.refresh();f.view.dispose();assert.deepEqual(f.back,['back']);assert.equal(f.host.children.length,0);const inert=mountDefiSchool();assert.equal(inert.handleBack(),false);inert.dispose();
});
test('only the existing decorative mage is used and no checkout balance prize or account UI is invented',()=>{
  const f=fixture();const image=all(f.host).find(node=>node.tagName==='IMG');assert.equal(image.src,'./defiguru-strategist.webp');assert.equal(image.alt,'');assert.equal(image.getAttribute('aria-hidden'),'true');assert.equal(all(f.host).some(node=>node.tagName==='A'||node.tagName==='INPUT'),false);assert.equal(/USDT|TON balance|\$|£|€/.test(f.host.textContent),false);f.view.dispose();
});


test('native lesson progress changes only for correct answers and preserves actual value through hints failure locale and replay',()=>{
  const f=fixture(),meter=()=>all(f.host).find(node=>node.tagName==='PROGRESS');assert.equal(meter(),undefined);action(f.host,'start').fire();assert.equal(meter().max,30);assert.equal(meter().value,0);assert.equal(meter().getAttribute('max'),'30');assert.equal(meter().getAttribute('value'),'0');
  action(f.host,'lifeline-hint').fire();assert.equal(meter().value,0);f.setLocale('it');f.view.refresh();assert.equal(meter().value,0);assert.equal(meter().getAttribute('aria-label'),DEFI_SCHOOL_COPY.it.progress);const label=all(f.host).find(node=>node.getAttribute('for')===meter().id);assert.equal(label.textContent,DEFI_SCHOOL_COPY.it.progress);
  action(f.host,'answer-0').fire();assert.equal(meter().value,0);assert.equal(action(f.host,'next'),undefined);action(f.host,'restart').fire();assert.equal(meter().value,0);action(f.host,'answer-1').fire();assert.equal(meter().value,1);const stale=action(f.host,'answer-1');stale.fire();assert.equal(meter().value,1);action(f.host,'next').fire();assert.equal(meter().value,1);f.view.dispose();
});

test('three-dimensional letter badges preserve answer labels selection semantics and localized announced correctness',()=>{
  for(const locale of ['en','it','es','ru']){
    const f=fixture(locale),c=DEFI_SCHOOL_COPY[locale],question=getDefiSchoolQuestion(0,locale);action(f.host,'start').fire();
    for(const [index,text]of question.choices.entries()){
      const choice=action(f.host,'answer-'+index),badge=choice.children.find(node=>node.className==='app-school-choice-badge'),body=choice.children.find(node=>node.className==='app-school-choice-text');assert.equal(choice.getAttribute('aria-label'),String.fromCharCode(65+index)+' · '+text);assert.equal(badge.textContent,String.fromCharCode(65+index));assert.equal(badge.getAttribute('aria-hidden'),'true');assert.equal(body.textContent,text);assert.equal(choice.getAttribute('aria-pressed'),'false');
    }
    action(f.host,'answer-0').fire();const wrong=action(f.host,'answer-0'),correct=action(f.host,'answer-1');assert.equal(wrong.getAttribute('aria-pressed'),'true');assert.equal(correct.getAttribute('aria-pressed'),'false');assert.equal(wrong.getAttribute('aria-description'),c.answerIncorrect);assert.equal(correct.getAttribute('aria-description'),c.answerCorrect);assert.equal(wrong.disabled,true);assert.equal(correct.disabled,true);
    const status=all(f.host).find(node=>node.className==='app-school-status'),group=all(f.host).find(node=>node.className==='app-school-choices');assert.equal(status.getAttribute('role'),'status');assert.equal(status.getAttribute('aria-live'),'polite');assert.equal(status.getAttribute('aria-atomic'),'true');assert.equal(group.getAttribute('aria-describedby'),status.id);assert.equal(status.textContent,c.lesson);for(const choice of [wrong,correct])assert.equal(choice.children.find(node=>node.className==='app-school-choice-mark').getAttribute('aria-hidden'),'true');f.view.dispose();
  }
});
