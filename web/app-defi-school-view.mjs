// SPDX-License-Identifier: Apache-2.0
// A local educational quiz. No financial rewards, storage, timers or network.
import {DEFI_SCHOOL_LEVELS,DEFI_SCHOOL_QUESTIONS,createDefiSchoolSession,getDefiSchoolQuestion,answerDefiSchoolQuestion,nextDefiSchoolQuestion,useDefiSchoolLifeline} from './defi-school-domain.mjs';
const freeze=value=>{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;};
export const DEFI_SCHOOL_COPY=freeze({
  en:{"progress":"Lesson progress","answerCorrect":"Correct answer","answerIncorrect":"Incorrect answer",title:'DeFi School',eyebrow:'LEARN · THINK · VERIFY',intro:'30 levels to explore wallets and DeFi. Four choices, one answer. Use 50:50 and a hint once each.',local:'Educational points only. No money, stakes, prizes or financial advice. Progress lasts only while this screen is open.',start:'Start learning',back:'Back to Wallet',ladder:'Learning ladder',level:n=>`Level ${n} of ${DEFI_SCHOOL_LEVELS}`,points:n=>`${n} / ${DEFI_SCHOOL_LEVELS} learning points`,choices:'Choose one answer',fifty:'50:50',hint:'Hint',used:'Used',correct:'Correct. Review the explanation.',lesson:'A useful lesson. Review the answer, then try again.',why:'Why this answer',next:'Next question',finish:'Finish lesson',retry:'Try again',complete:'All 30 lessons completed',completeNote:'Keep verifying permissions, risks and the source of every claim. A quiz score is not a qualification or a financial result.',close:'Close lesson',hidden:'Removed by 50:50',error:'The session could not continue. Start a new lesson.'},
  it:{"progress":"Progresso delle lezioni","answerCorrect":"Risposta corretta","answerIncorrect":"Risposta errata",title:'DeFi School',eyebrow:'IMPARA · RIFLETTI · VERIFICA',intro:'30 livelli per esplorare wallet e DeFi. Quattro opzioni, una risposta. Puoi usare 50:50 e un suggerimento una volta ciascuno.',local:'Solo punti didattici. Senza denaro, puntate, premi o consulenza finanziaria. I progressi durano solo finché questa schermata è aperta.',start:'Inizia a imparare',back:'Torna a Wallet',ladder:'Percorso di apprendimento',level:n=>`Livello ${n} di ${DEFI_SCHOOL_LEVELS}`,points:n=>`${n} / ${DEFI_SCHOOL_LEVELS} punti didattici`,choices:'Scegli una risposta',fifty:'50:50',hint:'Suggerimento',used:'Usato',correct:'Corretto. Leggi la spiegazione.',lesson:'Una lezione utile. Leggi la risposta e riprova.',why:'Perché questa risposta',next:'Prossima domanda',finish:'Termina la lezione',retry:'Riprova',complete:'Tutte le 30 lezioni completate',completeNote:'Continua a verificare permessi, rischi e fonti. Il punteggio non è una qualifica né un risultato finanziario.',close:'Chiudi la lezione',hidden:'Rimosso da 50:50',error:'Impossibile continuare la sessione. Inizia una nuova lezione.'},
  es:{"progress":"Progreso de las lecciones","answerCorrect":"Respuesta correcta","answerIncorrect":"Respuesta incorrecta",title:'DeFi School',eyebrow:'APRENDE · PIENSA · VERIFICA',intro:'30 niveles para explorar monederos y DeFi. Cuatro opciones, una respuesta. Usa 50:50 y una pista una vez cada uno.',local:'Solo puntos educativos. Sin dinero, apuestas, premios ni asesoramiento financiero. El progreso dura solo mientras esta pantalla está abierta.',start:'Empezar a aprender',back:'Volver a Wallet',ladder:'Escalera de aprendizaje',level:n=>`Nivel ${n} de ${DEFI_SCHOOL_LEVELS}`,points:n=>`${n} / ${DEFI_SCHOOL_LEVELS} puntos educativos`,choices:'Elige una respuesta',fifty:'50:50',hint:'Pista',used:'Usado',correct:'Correcto. Revisa la explicación.',lesson:'Una lección útil. Revisa la respuesta y vuelve a intentarlo.',why:'Por qué esta respuesta',next:'Siguiente pregunta',finish:'Terminar lección',retry:'Reintentar',complete:'Las 30 lecciones completadas',completeNote:'Sigue verificando permisos, riesgos y fuentes. La puntuación no es una cualificación ni un resultado financiero.',close:'Cerrar lección',hidden:'Eliminado por 50:50',error:'No se pudo continuar la sesión. Empieza una nueva lección.'},
  ru:{"progress":"Прогресс обучения","answerCorrect":"Верный ответ","answerIncorrect":"Неверный ответ",title:'DeFi School',eyebrow:'ИЗУЧАЙ · ДУМАЙ · ПРОВЕРЯЙ',intro:'30 уровней о кошельках и DeFi. Четыре варианта, один ответ. Подсказка и 50:50 доступны по одному разу.',local:'Только учебные баллы. Без денег, ставок, призов и финансовых рекомендаций. Прогресс существует только пока открыт этот экран.',start:'Начать обучение',back:'Назад в Wallet',ladder:'Лестница знаний',level:n=>`Уровень ${n} из ${DEFI_SCHOOL_LEVELS}`,points:n=>`${n} / ${DEFI_SCHOOL_LEVELS} учебных баллов`,choices:'Выберите один ответ',fifty:'50:50',hint:'Подсказка',used:'Использовано',correct:'Верно. Изучите объяснение.',lesson:'Полезный урок. Изучите ответ и попробуйте снова.',why:'Почему этот ответ',next:'Следующий вопрос',finish:'Завершить урок',retry:'Попробовать снова',complete:'Все 30 уроков пройдены',completeNote:'Продолжайте проверять разрешения, риски и источники утверждений. Баллы викторины не являются квалификацией или финансовым результатом.',close:'Закрыть урок',hidden:'Убрано подсказкой 50:50',error:'Не удалось продолжить сессию. Начните новый урок.'},
});
const localeOf=value=>Object.hasOwn(DEFI_SCHOOL_COPY,value)?value:'en';
export function mountDefiSchool({document:doc,window:scope,container,getLocale=()=> 'en',onBack=()=>{}}={}){
  const inert=Object.freeze({refresh(){},handleBack:()=>false,dispose(){}});
  if(!doc?.createElement||!container?.replaceChildren)return inert;
  let disposed=false,session=null,generation=0;const cleanups=[];
  const clear=()=>{for(const off of cleanups.splice(0))off();};
  function node(tag,className,content){const item=doc.createElement(tag);if(className)item.className=className;if(content!==undefined)item.textContent=String(content);return item;}
  function listen(item,type,fn){const epoch=generation;const guarded=event=>{if(!disposed&&epoch===generation)fn(event);};item.addEventListener(type,guarded);cleanups.push(()=>item.removeEventListener(type,guarded));}
  function button(label,id,fn,className='app-school-secondary'){const item=node('button',className,label);item.type='button';item.setAttribute('data-school-action',id);listen(item,'click',fn);return item;}
  function transition(fn){try{session=fn(session);render();}catch{session=null;render('error');}}
  function appendProgress(host,c,value){
    const group=node('div','app-school-progress-wrap'),label=node('label','app-school-progress-label',c.progress),meter=node('progress','app-school-progress-meter',c.points(value));
    meter.id='app-school-progress-meter';meter.max=DEFI_SCHOOL_LEVELS;meter.value=value;meter.setAttribute('max',String(DEFI_SCHOOL_LEVELS));meter.setAttribute('value',String(value));meter.setAttribute('aria-label',c.progress);meter.setAttribute('aria-valuetext',c.points(value));label.setAttribute('for',meter.id);
    group.append(label,meter);host.append(group);
  }
  function render(mode){
    if(disposed)return;clear();generation++;const locale=localeOf(getLocale()),c=DEFI_SCHOOL_COPY[locale],host=node('section','app-school');host.setAttribute('data-school-stage',mode==='error'?'error':session?.status??'intro');
    host.append(button('‹ '+c.back,'back',handleBack));
    const hero=node('header','app-school-hero'),mage=node('img','app-school-mage');mage.src='./defiguru-strategist.webp';mage.alt='';mage.width=900;mage.height=900;mage.setAttribute('aria-hidden','true');
    const copy=node('div','app-school-hero-copy');copy.append(node('p','app-school-eyebrow',c.eyebrow),node('h2','app-school-title',c.title));hero.append(copy,mage);host.append(hero);
    let focus;
    if(!session){
      focus=node('h3','app-school-question',mode==='error'?c.error:c.intro);host.append(focus,node('p','app-school-local',c.local));host.append(button(c.start,'start',()=>{session=createDefiSchoolSession();render();},'app-school-primary'));
    }else if(session.status==='complete'){
      focus=node('h3','app-school-question',c.complete);appendProgress(host,c,session.correctCount);host.append(focus,node('p','app-school-score',c.points(session.correctCount)),node('p','app-school-explanation',c.completeNote),node('p','app-school-local',c.local));host.append(button(c.retry,'restart',()=>{session=createDefiSchoolSession();render();},'app-school-primary'),button(c.close,'close',handleBack));
    }else{
      appendProgress(host,c,session.correctCount);
      const level=node('p','app-school-progress',c.level(session.questionIndex+1));level.setAttribute('aria-label',c.ladder);host.append(level,node('p','app-school-score',c.points(session.correctCount)));
      const ladder=node('ol','app-school-ladder');ladder.setAttribute('aria-label',c.ladder);
      for(let index=0;index<DEFI_SCHOOL_LEVELS;index++){const step=node('li','app-school-step',String(index+1));step.setAttribute('data-state',index<session.questionIndex?'complete':index===session.questionIndex?'current':'waiting');if(index===session.questionIndex)step.setAttribute('aria-current','step');ladder.append(step);}host.append(ladder);
      const question=getDefiSchoolQuestion(session.questionIndex,locale);focus=node('h3','app-school-question',question.prompt);host.append(focus);
      const choices=node('div','app-school-choices');choices.setAttribute('role','group');choices.setAttribute('aria-label',c.choices);
      for(const [index,label]of question.choices.entries()){
        const letter=String.fromCharCode(65+index),choice=button('', 'answer-'+index,()=>transition(value=>answerDefiSchoolQuestion(value,index)),'app-school-choice');choice.disabled=session.status!=='question'||session.hiddenOptions.includes(index);choice.hidden=session.hiddenOptions.includes(index);choice.setAttribute('aria-label',letter+' · '+label);choice.setAttribute('aria-pressed',String(session.selectedIndex===index));
        const badge=node('span','app-school-choice-badge',letter);badge.setAttribute('aria-hidden','true');choice.append(badge,node('span','app-school-choice-text',label));
        if(session.status!=='question'){
          const answerState=index===DEFI_SCHOOL_QUESTIONS[session.questionIndex].correctIndex?'correct':session.selectedIndex===index?'incorrect':'neutral';choice.setAttribute('data-answer-state',answerState);
          if(answerState!=='neutral'){choice.setAttribute('aria-description',answerState==='correct'?c.answerCorrect:c.answerIncorrect);const mark=node('span','app-school-choice-mark',answerState==='correct'?'✓':'×');mark.setAttribute('aria-hidden','true');choice.append(mark);}
        }choices.append(choice);
      }if(session.status!=='question')choices.setAttribute('aria-describedby','app-school-answer-status');host.append(choices);
      const lifelines=node('div','app-school-lifelines');
      for(const kind of ['fifty','hint']){const life=button(c[kind]+(session.used[kind]?' · '+c.used:''),'lifeline-'+kind,()=>transition(value=>useDefiSchoolLifeline(value,kind)));life.disabled=session.status!=='question'||session.used[kind];lifelines.append(life);}host.append(lifelines);
      if(session.showHint){const hint=node('p','app-school-hint',question.hint);hint.setAttribute('role','status');host.append(hint);}
      if(session.status!=='question'){
        const status=node('p','app-school-status',session.status==='correct'?c.correct:c.lesson);status.id='app-school-answer-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');host.append(status,node('h4','app-school-why',c.why),node('p','app-school-explanation',question.why));
        if(session.status==='correct')host.append(button(session.questionIndex===DEFI_SCHOOL_LEVELS-1?c.finish:c.next,'next',()=>transition(nextDefiSchoolQuestion),'app-school-primary'));
        else host.append(button(c.retry,'restart',()=>{session=createDefiSchoolSession();render();},'app-school-primary'));
      }
      host.append(node('p','app-school-local',c.local));
    }
    container.replaceChildren(host);focus?.setAttribute('tabindex','-1');focus?.focus?.({preventScroll:true});
    listen(container,'keydown',event=>{if(event.key==='Escape'){event.preventDefault?.();event.stopPropagation?.();handleBack();}});
  }
  function dispose(){if(disposed)return;disposed=true;generation++;clear();session=null;container.replaceChildren();}
  function handleBack(){if(disposed)return false;dispose();onBack();return true;}
  render();return Object.freeze({refresh:render,handleBack,dispose});
}
