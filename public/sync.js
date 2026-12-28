/* Stride progress sync: combines two copies of a student's saved progress so neither side's work is lost.
   One copy is the server's, the other this device's. Records (facts learned, quiz results, topics) are joined, keeping
   the more advanced version of each. Totals (XP, daily XP, study minutes, lessons done, pace) are added up: each copy
   keeps "sync", the totals it last agreed with the server, and only what it added since then is added to the server's.
   A copy without "sync" (saved by an older version of the app) can't tell, so for it the larger value of each total is
   kept: nothing goes down, at the cost of possibly not adding work done on both devices.
   Plain functions with no app state, so they can be tested on their own (tests/sync.test.mjs).
   Loaded by index.html as window.StrideSync. */
(function(root){
  'use strict';
  const num=x=>+x||0,r1=x=>Math.round(x*10)/10,clone=x=>JSON.parse(JSON.stringify(x==null?null:x));
  const keys=(...os)=>[...new Set(os.flatMap(o=>Object.keys(o||{})))];
  // The totals that are added up between copies.
  function counters(S){S=S||{};return clone({xp:num(S.xp),n:num(S.n),tdays:num(S.tdays),wk:S.wk||null,wxp:num(S.wxp),
    hist:S.hist||{},um:S.um||{},tm:S.tm||{},st:{tot:num(S.st&&S.st.tot),d:(S.st&&S.st.d)||{}},
    day:{d:(S.day&&S.day.d)||null,u:(S.day&&S.day.u)||{}},qr:num(S.qr),qd:S.qd||{}})}
  // A fact's progress: the more advanced record (higher box, then later due date); "e" (ever correct) is kept if either has it.
  function betterFact(a,b){if(!a)return clone(b);if(!b)return clone(a);
    const w=num(b.b)>num(a.b)||(num(b.b)===num(a.b)&&String(b.due||'')>String(a.due||''))?b:a;return Object.assign(clone(w),(a.e||b.e)?{e:1}:{})}
  // Combines the server's copy R with this device's copy L (L.sync = the totals L last agreed with the server).
  // Settings (plan, daily goal, current topic, recent quiz questions) come from whichever copy was changed last.
  function combine(R,L){
    if(!R||!R.v)return clone(L);if(!L||!L.v)return clone(R);
    const B=L.sync||null,M=clone((num(L.t)>=num(R.t))?L:R);delete M.sync;
    // a total: the server's plus what this device added since it last synced (without "sync": the larger of the two)
    const add=(r,l,b)=>B?num(r)+Math.max(0,num(l)-num(b)):Math.max(num(r),num(l));
    const addMap=(r,l,b)=>{const o={};keys(r,l).forEach(k=>{const v=add((r||{})[k],(l||{})[k],(b||{})[k]);if(v)o[k]=r1(v)});return o};
    M.xp=add(R.xp,L.xp,B&&B.xp);M.n=add(R.n,L.n,B&&B.n);M.tdays=add(R.tdays,L.tdays,B&&B.tdays);
    M.hist=addMap(R.hist,L.hist,B&&B.hist);M.um=addMap(R.um,L.um,B&&B.um);
    // XP this week: added up if both copies are on the same week, otherwise the later week's
    if(R.wk===L.wk){M.wk=R.wk;M.wxp=add(R.wxp,L.wxp,B&&B.wk===L.wk?B.wxp:0)}else{const w=String(L.wk||'')>String(R.wk||'')?L:R;M.wk=w.wk;M.wxp=num(w.wxp)}
    // pace: [seconds, answers] per difficulty
    M.tm={};keys(R.tm,L.tm).forEach(k=>{const r=(R.tm||{})[k]||[0,0],l=(L.tm||{})[k]||[0,0],b=(B&&B.tm&&B.tm[k])||[0,0];M.tm[k]=[add(r[0],l[0],b[0]),add(r[1],l[1],b[1])]});
    // study time: per day and all time added up; best day and best week are the larger
    const rs=R.st||{},ls=L.st||{},bs=(B&&B.st)||{},bd=[rs.bd,ls.bd].filter(Boolean).sort((a,b)=>num(b.m)-num(a.m))[0],bw=[rs.bw,ls.bw].filter(Boolean).sort((a,b)=>num(b.m)-num(a.m))[0];
    M.st={d:addMap(rs.d,ls.d,bs.d),tot:r1(add(rs.tot,ls.tot,bs.tot)),bd:clone(bd||{d:null,m:0}),bw:clone(bw||{w:null,m:0})};
    // today: minutes per topic added up; the progress each topic started the day at is the lower
    const rd=R.day||{},ld=L.day||{};
    if(rd.d&&rd.d===ld.d){const bu=(B&&B.day&&B.day.d===ld.d&&B.day.u)||{},sp={};
      keys(rd.sp0,ld.sp0).forEach(k=>{const a=(rd.sp0||{})[k],b=(ld.sp0||{})[k];sp[k]=a==null?b:b==null?a:Math.min(a,b)});
      M.day={d:rd.d,u:addMap(rd.u,ld.u,bu),sp0:sp}}else M.day=clone(String(ld.d||'')>String(rd.d||'')?ld:rd);
    // topics: the higher level, and each fact's more advanced record
    // Other topic fields ("pre": which "What you need first" refresher was seen) come from the copy changed last, falling
    // back to the other copy's; past lessons ("ls") are joined.
    M.tp={};keys(R.tp,L.tp).forEach(id=>{const r=(R.tp||{})[id],l=(L.tp||{})[id];if(!r||!l){M.tp[id]=clone(r||l);return}
      const f={};keys(r.f,l.f).forEach(k=>{f[k]=betterFact((r.f||{})[k],(l.f||{})[k])});
      const late=num(L.t)>=num(R.t)?l:r,early=late===l?r:l,o=Object.assign(clone(early),clone(late),{lvl:Math.max(num(r.lvl)||1,num(l.lvl)||1),f});
      if(r.ls||l.ls){const seen=new Set();o.ls=[...(r.ls||[]),...(l.ls||[])].filter(x=>{const k=JSON.stringify([x&&x.d,x&&x.ids]);if(seen.has(k))return false;seen.add(k);return true})
        .sort((a,b)=>String(a.d||'').localeCompare(String(b.d||''))).slice(-60)}
      M.tp[id]=o});
    // topic quizzes: best score, most attempts, passed if either passed; the latest attempt's score and date
    M.quiz={};keys(R.quiz,L.quiz).forEach(id=>{const r=(R.quiz||{})[id],l=(L.quiz||{})[id];if(!r||!l){M.quiz[id]=clone(r||l);return}
      const late=String(l.date||'')>=String(r.date||'')?l:r;M.quiz[id]={best:Math.max(num(r.best),num(l.best)),last:num(late.last),attempts:Math.max(num(r.attempts),num(l.attempts)),passed:!!(r.passed||l.passed),date:late.date}});
    // past questions practised: the record with more tries
    M.pqs={};keys(R.pqs,L.pqs).forEach(id=>{const r=(R.pqs||{})[id],l=(L.pqs||{})[id];M.pqs[id]=clone(!r?l:!l?r:num(l.n)>=num(r.n)?l:r)});
    // streak: from the copy that studied most recently; the best streak is the larger
    const sl=String(L.last||'')>=String(R.last||'')?L:R;M.streak=num(sl.streak);M.last=sl.last||null;M.best=Math.max(num(R.best),num(L.best),M.streak);
    M.tmet=Object.assign({},R.tmet,L.tmet);
    // own topics: both copies' (this device's version if both have one)
    const cu=new Map();(R.custom||[]).forEach(x=>x&&cu.set(x.id,x));(L.custom||[]).forEach(x=>x&&cu.set(x.id,x));M.custom=clone([...cu.values()]);
    // extra notes opened, practice question turns: joined
    M.xn={};keys(R.xn,L.xn).forEach(k=>{const r=(R.xn||{})[k],l=(L.xn||{})[k];M.xn[k]=!r||!l?clone(r||l):{o:Math.max(num(r.o),num(l.o)),d:String(l.d||'')>String(r.d||'')?l.d:r.d,...((r.a||l.a)?{a:1}:{})}});
    M.wq=Object.assign({},R.wq,L.wq);
    // versions of facts seen (updated lessons): both copies', the later copy's where both have one
    const older=num(L.t)>=num(R.t)?R:L;M.fv=Object.assign({},older.fv||{},(older===R?L:R).fv||{});
    // unfinished lessons: both copies'; the same one saved in both, the later save. A lesson finished or dropped in
    // either copy (rdone: when) is left out unless it was saved again after that. Ended records older than 60 days go.
    M.rdone={};keys(R.rdone,L.rdone).forEach(k=>{const v=Math.max(num((R.rdone||{})[k]),num((L.rdone||{})[k]));if(v>Math.max(num(R.t),num(L.t))-60*864e5)M.rdone[k]=v});
    M.runs={};keys(R.runs,L.runs).forEach(k=>{const r=(R.runs||{})[k],l=(L.runs||{})[k],w=!r?l:!l?r:num(l.at)>=num(r.at)?l:r;
      if(!(num((R.rdone||{})[k])>=num(w.at)||num((L.rdone||{})[k])>=num(w.at)))M.runs[k]=clone(w)});
    M.rfix=R.rfix||L.rfix?1:undefined;if(!M.rfix)delete M.rfix;
    // questions answered right (all time) and answered per day: added up
    M.qr=add(R.qr,L.qr,B&&B.qr);M.qd=addMap(R.qd,L.qd,B&&B.qd);
    // badges and topics mastered: {id: date earned}, joined, the earlier date where both have one
    const early=(a,b)=>{const o=Object.assign({},b||{},a||{});keys(a,b).forEach(k=>{const x=(a||{})[k],y=(b||{})[k];if(x&&y)o[k]=String(x)<=String(y)?x:y});return o};
    M.bdg=early(R.bdg,L.bdg);M.mst=early(R.mst,L.mst);
    // streak freezes: weeks one was earned and days one was used, joined
    const rf=R.fz||{},lf=L.fz||{};M.fz={g:[...new Set([].concat(rf.g||[],lf.g||[]))].sort(),u:Object.assign({},rf.u,lf.u)};
    // mistakes this week (fact id: last day it was answered wrong): joined, the later day; bosses beaten (week: 1): joined
    M.mw={};keys(R.mw,L.mw).forEach(k=>{const x=(R.mw||{})[k],y=(L.mw||{})[k];M.mw[k]=!x?y:!y?x:String(x)>=String(y)?x:y});
    M.boss=Object.assign({},R.boss,L.boss);
    // speed round: the better best score, the larger number of rounds
    const rp=R.spd||{},lp=L.spd||{};M.spd={best:Math.max(num(rp.best),num(lp.best)),runs:Math.max(num(rp.runs),num(lp.runs))};
    // match up: the faster best time (0 means none yet), the larger number of games
    const rm=R.mt||{},lm=L.mt||{},bt=[num(rm.best),num(lm.best)].filter(x=>x>0);if(R.mt||L.mt)M.mt={best:bt.length?Math.min(...bt):0,runs:Math.max(num(rm.runs),num(lm.runs))};
    // daily challenges done (day|course: {s: score, ms}): joined, the better score where both have one
    M.dch={};keys(R.dch,L.dch).forEach(k=>{const x=(R.dch||{})[k],y=(L.dch||{})[k];M.dch[k]=clone(!x?y:!y?x:num(y.s)>num(x.s)?y:x)});
    M.t=Math.max(num(R.t),num(L.t));M.v=Math.max(num(R.v),num(L.v));
    return M;
  }
  const api={combine,counters,betterFact};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.StrideSync=api;
})(typeof window!=='undefined'?window:globalThis);
