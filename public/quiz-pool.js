/* Stride topic quiz: which questions go into an attempt.
   Plain functions with no app state, so they can be tested on their own (tests/quiz-pool.test.mjs).
   Loaded by index.html as window.StrideQuiz, and by Node tests with require(). */
(function(root){
  'use strict';
  // a question's text in a form that ignores case, spacing and punctuation
  const norm=s=>String(s==null?'':s).toLowerCase().replace(/\s+/g,' ').trim();
  // A stable id for a quiz or past question: its own id if it has one, otherwise a hash of topic + year + question text,
  // so "seen recently" survives a re-import (which gives the stored copy a new database id).
  function stableId(topic,year,text,ownId){
    if(ownId!=null&&String(ownId).trim())return String(ownId).trim();
    const s=norm(topic)+'|'+String(year==null?'':year).trim()+'|'+norm(text);let h=2166136261>>>0;
    for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}
    return 'h'+h.toString(36);
  }
  // A past question that can go into a topic quiz: multiple choice (no "k", or "mc") with options and a valid answer.
  // Theory ("th"), true/false and typed past questions, practice questions and quiz questions are not past MCQs.
  function isPastMCQ(q){
    return !!q&&!q.hidden&&!q.qz&&!q.pr&&(q.k==null||q.k==='mc')&&Array.isArray(q.o)&&q.o.length>1&&Number.isInteger(q.a)&&q.a>=0&&q.a<q.o.length;
  }
  function shuffle(a,rand){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
  // Picks one attempt's questions. quiz and past are lists of items with a stable "sid".
  // Up to maxPast (5) past questions, the rest quiz questions; if the quiz questions run out, more past questions;
  // if the whole pool is n (15) or fewer, all of it. Within each list, questions not in the last attempt come first
  // (then ones not just answered before Start fresh), chosen at random. No question twice. The result is shuffled.
  function pickQuiz(o){
    const n=o.n||15,maxPast=o.maxPast==null?5:o.maxPast,rand=o.rand||Math.random,recent=o.recent||new Set(),avoid=o.avoid||(()=>false);
    const seen=new Set(),dedupe=list=>(list||[]).filter(x=>!seen.has(x.sid)&&seen.add(x.sid));
    const past=dedupe(o.past),quiz=dedupe(o.quiz);
    const rank=x=>(avoid(x)?2:0)+(recent.has(x.sid)?1:0),order=list=>shuffle(list,rand).sort((a,b)=>rank(a)-rank(b));
    if(past.length+quiz.length<=n)return shuffle(past.concat(quiz),rand);
    const ps=order(past),qs=order(quiz),np=Math.min(maxPast,ps.length);
    let pick=ps.slice(0,np).concat(qs.slice(0,n-np));
    if(pick.length<n)pick=pick.concat(ps.slice(np,np+n-pick.length));
    return shuffle(pick,rand);
  }
  // Multiple choice shown in a shuffled order: order[pos] is the original index of the option shown at position pos.
  // The answer "a" is an original index, so a pick at display position pos is right when order[pos] === a.
  const shownCorrectPos=(order,a)=>order.indexOf(a);
  const mcRight=(order,pos,a)=>pos!=null&&pos!==''&&order[+pos]===a;
  const api={stableId,isPastMCQ,pickQuiz,shownCorrectPos,mcRight,shuffle};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.StrideQuiz=api;
})(typeof window!=='undefined'?window:globalThis);
