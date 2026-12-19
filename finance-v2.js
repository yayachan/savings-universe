/* V2 additions; old data remains in the original storage key. */
'use strict';
const v2Arrays=['cards','cardGroups','cardEntries','future','presets'];
function upgradeState(x){
  for(const k of v2Arrays) if(!Array.isArray(x[k]))x[k]=[];
  x.reserve??={goal:'',months:12,monthly:'',scenario:'japan',start:''};
  x.version=2;
  return x;
}
function validBackup(x){
  return x && [1,2].includes(x.version) && ['fixed','debts','goals','accounts','tx','categories'].every(k=>Array.isArray(x[k])) && x.months && typeof x.months==='object' && x.rates && ['TWD','JPY','USD'].every(k=>Number(x.rates[k])>0) && v2Arrays.every(k=>x[k]===undefined||Array.isArray(x[k]));
}
const v2Form=(k,b,id='')=>'<form data-v2-kind="'+k+'" data-id="'+esc(id)+'">'+b+'<div class="row actions"><button type="submit" class="primary">儲存</button>'+ '<button type="button" data-v2-action="cancel">取消</button>'+'</div></form>';
const v2Btn=(action,id,label,extra='')=>'<button type="button" data-v2-action="'+action+'" data-id="'+esc(id)+'" '+extra+'>'+label+'</button>';
const v2Edit=(k,id)=>v2Btn('edit',id,'編輯','data-type="'+k+'"');
const v2Del=(k,id)=>v2Btn('delete',id,'刪除','data-type="'+k+'"');
const v2Date=x=>x?.slice(0,7)||month;
const amountTW=x=>Math.round((n(x.amount)*n(x.fx||1)+n(x.fee))*100)/100;
const linkedTx=(id,type)=>s.tx.filter(x=>x.link===id&&x.type===type);
const paidAmount=x=>sum(linkedTx(x.id,'cardPayment'),z=>z.amount);
const recvAmount=x=>sum(linkedTx(x.id,'receivablePayment'),z=>z.amount);
const cardDue=x=>Math.max(0,amountTW(x)-paidAmount(x));
const owed=x=>Math.max(0,n(x.advance)-recvAmount(x));
const cardReserved=x=>Math.min(cardDue(x),Math.max(0,n(x.reserved)-paidAmount(x)));
const totalCardDue=()=>sum(s.cardEntries,cardDue);
const totalOwed=()=>sum(s.cardEntries,owed);
const goalAmount=x=>n(x?.opening)+sum(x?.moves||[],z=>z.direction==='in'?z.amount:-z.amount);
const v2Money=x=>money(x);
const cardExpenses=(mo=month)=>s.cardEntries.filter(x=>x.date.slice(0,7)===mo&&!x.opening).map(x=>({id:x.id,type:'expense',category:x.category,amount:Math.max(0,amountTW(x)-n(x.advance)),currency:'TWD',fx:1,date:x.date,note:x.name,card:true}));
function realTx(mo=month){return [...s.tx.filter(x=>x.date.slice(0,7)===mo),...cardExpenses(mo)]}
function v2FixedGross(x,mo,scenario='actual'){
  if(!x.start||x.start>mo||(x.end&&x.end<mo))return 0;
  const interval=Math.max(1,n(x.interval)||1);
  const a=x.start.split('-').map(Number),b=mo.split('-').map(Number);
  if(((b[0]-a[0])*12+b[1]-a[1])%interval!==0)return 0;
  if(scenario==='japan'&&x.japanAmount!==undefined&&x.japanAmount!=='')return n(x.japanAmount);
  return n(x.amount);
}
function v2FixedNet(x,mo,scenario='actual'){
  const gross=v2FixedGross(x,mo,scenario);
  const support=scenario==='japan'||scenario==='self'?0:(!x.supportEnd||x.supportEnd>=mo)&&(!x.supportStart||x.supportStart<=mo)?n(x.support):0;
  return Math.max(0,gross-support);
}
const accountOpts=(currency='')=>[['','請選擇帳戶'],...s.accounts.filter(a=>!currency||a.currency===currency).map(a=>[a.id,a.name+' · '+a.currency])];
const cardOpts=()=>[['','請選擇信用卡'],...s.cards.map(c=>[c.id,c.name])];
let v2Editing=null,v2View='category',v2Open=new Set(), v2Pay=null,v2Convert=null;
function selected(k){return v2Editing?.kind===k?v2Editing.x:{}}
function displayAccountTree(){
  if(!s.accounts.length)return '<p class="muted">尚未新增帳戶</p>';
  const root={items:[],children:new Map()};
  for(const a of s.accounts){let node=root;for(const title of (a.group||'未分類').split('/').map(z=>z.trim()).filter(Boolean)){if(!node.children.has(title))node.children.set(title,{items:[],children:new Map()});node=node.children.get(title)}node.items.push(a)}
  const subtotal=node=>sum(node.items,a=>balance(a)*rate(a))+Array.from(node.children.values()).reduce((t,x)=>t+subtotal(x),0);
  function walk(node){return node.items.map(a=>'<div class="item row"><span>'+esc(a.name)+'<br><small>'+esc(a.currency)+' '+balance(a).toLocaleString()+'</small></span>'+edit('accounts',a.id)+del('accounts',a.id)+'</div>').join('')+Array.from(node.children.entries()).map(([g,x])=>'<details class="folder" open><summary><span>🏦 '+esc(g)+'</span><small>'+money(subtotal(x))+'</small></summary>'+walk(x)+'</details>').join('')}
  return walk(root);
}
function cardEditor(){
 const x=selected('cards');
 return v2Form('cards',field('信用卡名稱','name',x.name,'text','required')+field('卡片顏色','color',x.color||'#e4d1ba','color')+num('結帳日（1～31）','closeDay',x.closeDay||15)+num('繳款日（1～31）','dueDay',x.dueDay||5)+num('結帳後幾個月繳款（0～2）','dueOffset',x.dueOffset??1)+field('年費／免年費規則','note',x.note),x.id||'');
}
function groupOptions(card,id=''){
 let descendants=new Set(id?[id]:[]);let changed=true;while(changed){changed=false;for(const g of s.cardGroups)if(descendants.has(g.parent)&&!descendants.has(g.id)){descendants.add(g.id);changed=true}}
 function walk(p,level){return s.cardGroups.filter(x=>x.card===card&&x.parent===p&&!descendants.has(x.id)).flatMap(g=>[[g.id,'　'.repeat(level)+g.name],...walk(g.id,level+1)])}
 return [['','（信用卡下的大小標題）'],...walk('',0)];
}
function groupEditor(card,parent=''){
 const x=selected('cardGroups'); const c=x.id?x.card:card;
 return v2Form('cardGroups', '<input type="hidden" name="card" value="'+esc(c)+'">'+sel('上層標題','parent',groupOptions(c,x.id),x.id?x.parent:parent)+field('標題名稱','name',x.name,'text','required'),x.id||'');
}
function calcDue(card,date){
 const mo=date.slice(0,7),day=Number(date.slice(8,10));return shift(mo,(day>n(card.closeDay)?1:0)+n(card.dueOffset));
}
function entryEditor(cardId,groupId='',fromPlan=null){
 const x=fromPlan||selected('cardEntries');const card=s.cards.find(c=>c.id===(x.card||cardId)); if(!card)return '';
 const date=x.date||today(),due=x.due||calcDue(card,date);
 return v2Form('cardEntries','<input type="hidden" name="card" value="'+esc(card.id)+'">'+(fromPlan?'<input type="hidden" name="plan" value="'+esc(fromPlan.plan)+'">':'')+
 sel('大小標題','group',[['','未分類'],...groupOptions(card.id).slice(1)],x.group||groupId)+field('消費名稱','name',x.name,'text','required')+field('消費日','date',date,'date','required')+
 '<div class="grid">'+sel('原幣','currency',[['TWD','台幣'],['JPY','日圓'],['USD','美元']],x.currency||'TWD')+num('原幣金額','amount',x.amount)+num('換算匯率（台幣＝1）','fx',x.fx??s.rates[x.currency||'TWD'])+num('海外手續費（台幣）','fee',x.fee||0)+'</div>'+
 sel('記帳分類','category',s.categories.map(c=>[c,c]),x.category||'')+
 '<div class="grid">'+field('預計繳款月份（可手動改）','due',due,'month','required')+sel('帳單狀態','status',[['unbilled','未出帳'],['billed','已出帳']],x.status||'unbilled')+'</div>'+
 num('替他人代墊（台幣）','advance',x.advance||0)+field('預計還款日期','receiveDate',x.receiveDate,'date')+field('代墊對象／備註','note',x.note)+num('已預留卡費（台幣）','reserved',x.reserved||0)+(!x.id?num('分期數（1＝一次付清，最多36）','installments',1):'')+sel('記錄用途','opening',[['no','新消費（納入記帳）'],['yes','既有待繳款（不重複計入歷史支出）']],x.opening?'yes':'no')+
 '<p class="muted">換算匯率與繳款月份可手動修改；若銀行結算金額不同，請依帳單調整。預留金額只是標記，並不轉移銀行餘額。</p>',x.id||'');
}
function cardRow(x){
 let due=cardDue(x),o=owed(x),p=paidAmount(x);
 return '<div class="item card-entry"><div class="row"><span><b>'+esc(x.name)+'</b><br><small>'+esc(x.date)+' · '+esc(x.due)+' 繳款 · '+(due<.005?'已繳清':x.status==='billed'?'已出帳':'未出帳')+'</small></span><b>'+money(amountTW(x))+'</b></div>'+
 '<div class="muted">待繳 '+money(due)+(n(x.advance)?' · 代墊待收 '+money(o):'')+(n(x.reserved)?' · 預留 '+money(cardReserved(x)):'')+(x.opening?' · 期初待繳':'')+'</div>'+
 (x.note?'<p class="muted">'+esc(x.note)+'</p>':'')+
 '<div class="row actions">'+(due>0?v2Btn('pay',x.id,'繳款'):'')+(o>0?v2Btn('receive',x.id,'收到還款'):'')+v2Edit('cardEntries',x.id)+v2Del('cardEntries',x.id)+'</div>'+
 (p||recvAmount(x)?'<details><summary>收付款紀錄</summary>'+[...linkedTx(x.id,'cardPayment'),...linkedTx(x.id,'receivablePayment')].map(t=>'<div class="row item"><span>'+esc(t.date)+' '+(t.type==='cardPayment'?'繳款':'收款')+' '+money(t.amount)+'</span>'+v2Btn('undo',t.id,'撤銷')+'</div>').join('')+'</details>':'')+'</div>';
}
function groupSubtotal(g){
 const ids=new Set([g.id]);let changed=true;while(changed){changed=false;for(const x of s.cardGroups)if(ids.has(x.parent)&&!ids.has(x.id)){ids.add(x.id);changed=true}}
 return sum(s.cardEntries.filter(x=>ids.has(x.group)),cardDue);
}
function groupTree(card,parent='',depth=0){
 return s.cardGroups.filter(g=>g.card===card&&g.parent===parent).map(g=>'<details class="folder nested" data-open="'+esc(g.id)+'" '+(v2Open.has(g.id)?'open':'')+'><summary><span>📁 '+esc(g.name)+'</span><small>'+money(groupSubtotal(g))+'</small></summary><div class="row actions">'+v2Btn('addGroup',g.id,'＋小標題')+v2Btn('addEntry',g.id,'＋消費')+v2Edit('cardGroups',g.id)+v2Del('cardGroups',g.id)+v2Btn('up',g.id,'↑')+v2Btn('down',g.id,'↓')+'</div>'+groupTree(card,g.id,depth+1)+s.cardEntries.filter(x=>x.card===card&&x.group===g.id).map(cardRow).join('')+'</details>').join('');
}
function cardsPage(){
 let panel='';
 if(v2Editing?.kind==='cards'||!s.cards.length)panel=sec('新增／修改信用卡',cardEditor());
 if(v2Editing?.kind==='cardGroups')panel=sec('新增／修改大小標題',groupEditor(v2Editing.x.card,v2Editing.x.parent));
 if(v2Editing?.kind==='cardEntries')panel=sec('新增／修改刷卡紀錄',entryEditor(v2Editing.x.card,v2Editing.x.group,v2Editing.x.plan?v2Editing.x:null));
 if(v2Pay){const x=s.cardEntries.find(z=>z.id===v2Pay.id);if(x){const receive=v2Pay.type==='receive';panel=sec(receive?'朋友還款':'信用卡繳款',v2Form(v2Pay.type,field('日期','date',today(),'date','required')+sel(receive?'存入帳戶':'扣款帳戶','account',accountOpts('TWD'),'')+num('金額（台幣）','amount',receive?owed(x):cardDue(x)),x.id))}}
 return sec('信用卡管理','<div class="grid">'+metric('待繳總額',totalCardDue())+metric('代墊待收',totalOwed())+metric('已預留卡費',sum(s.cardEntries,cardReserved))+metric('尚未預留',Math.max(0,totalCardDue()-sum(s.cardEntries,cardReserved)))+'</div><div class="row actions">'+v2Btn('newCard','','＋新增信用卡')+v2Btn('view','','依'+(v2View==='category'?'帳單月份':'消費分類')+'檢視')+'</div><small>分類與帳單檢視共用資料。待收款未入帳前不算可用現金。</small>')+panel+
 s.cards.map(c=>{const entries=s.cardEntries.filter(x=>x.card===c.id);return '<section class="credit"><details data-open="'+esc(c.id)+'" '+(v2Open.has(c.id)?'open':'')+'><summary class="credithead" style="background:'+esc(/^#[0-9a-f]{6}$/i.test(c.color)?c.color:'#e4d1ba')+'"><span>💳 <b>'+esc(c.name)+'</b><small>未繳 '+money(sum(entries,cardDue))+'</small></span><small>'+entries.length+' 筆</small></summary><div class="row actions">'+v2Btn('addGroup',c.id,'＋大標題')+v2Btn('addEntry',c.id,'＋消費')+v2Edit('cards',c.id)+v2Del('cards',c.id)+'</div><p class="muted">結帳日 '+n(c.closeDay)+' 日・繳款日 '+n(c.dueDay)+' 日<br>'+esc(c.note)+'</p>'+
 (v2View==='category'?groupTree(c.id)+entries.filter(x=>!x.group).map(cardRow).join(''):[...new Set(entries.map(x=>x.due))].sort().map(mo=>'<details class="folder" open><summary><span>'+esc(mo)+' 帳單</span><small>'+money(sum(entries.filter(x=>x.due===mo),cardDue))+'</small></summary>'+entries.filter(x=>x.due===mo).map(cardRow).join('')+'</details>').join(''))+'</details></section>'}).join('');
}
function v2Home(){
 const assets=sum(s.accounts,a=>balance(a)*rate(a)),due=totalCardDue(),owed=totalOwed();
 const pools=['living','fun'].map(k=>{const xs=s.accounts.filter(a=>a.role===k);return xs.length?metric(k==='living'?'生活費帳戶':'娛樂費帳戶',sum(xs,a=>balance(a)*rate(a))):''}).join('');const currency=['TWD','JPY','USD'].map(c=>'<div class="metric"><small>'+({TWD:'台幣',JPY:'日圓',USD:'美元'})[c]+' 帳戶</small><b>'+({TWD:'NT$ ',JPY:'¥ ',USD:'US$ '})[c]+sum(s.accounts.filter(a=>a.currency===c),balance).toLocaleString('zh-TW')+'</b></div>').join('');
 return sec('我的資產總覽','<div class="hero"><small>帳戶總資產 · 台幣估算</small><strong>'+money(assets)+'</strong><div class="row"><span>待繳卡費</span>−'+money(due)+'</div><div class="row"><span>代墊應收款</span>+'+money(owed)+'</div><hr><small>已知淨資產（含應收款）</small><strong>'+money(assets-due+owed)+'</strong><small>扣除卡費後資金（不含應收） '+money(assets-due)+'</small></div><div class="grid three">'+currency+'</div>'+(pools?'<div class="grid" style="margin-top:8px">'+pools+'</div>':'')+'<p class="muted">包含所有已記錄的帳戶；存錢罐與預留卡費不另計資產。未記錄的債務不含在內。</p>');
}
function planEditor(){
 const x=selected('future');return v2Form('future',field('計畫名稱','name',x.name,'text','required')+field('預計消費日期','date',x.date||today(),'date','required')+num('預算（台幣）','amount',x.amount)+sel('類型','type',[['expense','支出'],['income','預期收入']],x.type||'expense')+sel('預算來源','goal',[['','一般預算'],...s.goals.map(g=>[g.id,g.name])],x.goal||'')+sel('預計付款信用卡','card',[['','現金／帳戶'],...s.cards.map(c=>[c.id,c.name])],x.card||'')+field('預計繳款月（刷卡可填）','due',x.due,'month')+sel('優先度','priority',[['need','必要'],['want','想買'],['maybe','考慮中']],x.priority||'want')+field('備註','note',x.note),x.id||'');
}
function reservePanel(){
 const r=s.reserve,mo=r.start||month,period=Math.max(1,n(r.months)),total=r.monthly!==''?n(r.monthly)*period:Array.from({length:period},(_,i)=>shift(mo,i)).reduce((t,k)=>t+sum(s.fixed.filter(x=>x.reserve==='yes'),x=>v2FixedNet(x,k,r.scenario)),0);
 const g=s.goals.find(x=>x.id===r.goal),v=goalAmount(g),monthly=total/period;
 return sec('🇹🇼 台灣留守基金','<div class="hero"><small>已存（連結存錢罐）</small><strong>'+money(v)+'</strong><small>預計可支應 '+(monthly>0?(v/monthly).toFixed(1)+' 個月':'尚未設定固定支出')+'</small></div><div class="grid">'+metric('期間預估費用',total)+metric('尚需準備',Math.max(0,total-v))+'</div><progress max="'+Math.max(1,total)+'" value="'+Math.min(v,Math.max(1,total))+'"></progress>'+v2Form('reserve',sel('連結存錢罐','goal',[['','未連結'],...s.goals.map(g=>[g.id,g.name])],r.goal)+field('開始月份','start',r.start||month,'month','required')+num('準備月份（1～36）','months',period)+sel('支出情境','scenario',[['actual','原本方案（含有效補助）'],['self','原本方案（無補助）'],['japan','赴日方案（無補助）']],r.scenario)+field('手動每月金額（留白＝依標記的固定支出）','monthly',r.monthly,'number','min="0" step="any"'))+'<p class="muted">到預算頁編輯固定支出，標記為「計入台灣留守基金」，並設定赴日金額。此基金只連結原存錢罐，不會多算資產。</p>');
}
function forecast(){
 const rows=Array.from({length:8},(_,i)=>shift(month,i)).map(mo=>{
 const plans=s.future.filter(x=>!x.converted&&(x.type==='income'?v2Date(x.date):(x.card&&x.due?x.due:v2Date(x.date)))===mo);
 const due=sum(s.cardEntries.filter(x=>x.due===mo),cardDue),recv=sum(s.cardEntries.filter(x=>v2Date(x.receiveDate)===mo&&x.receiveDate),owed);
 const inflow=sum((s.months[mo]?.income||[]),x=>x.actual!==''?x.actual:x.estimate);
 const fixed=sum(s.fixed,x=>v2FixedNet(x,mo))+sum(s.debts.filter(x=>x.start<=mo&&(!x.end||x.end>=mo)),x=>x.amount);
 const ordinary=sum(plans.filter(x=>x.type==='expense'&&!x.goal),x=>x.amount),funded=sum(plans.filter(x=>x.type==='expense'&&x.goal),x=>x.amount),extra=sum(plans.filter(x=>x.type==='income'),x=>x.amount);
 return '<details class="folder"><summary><span>'+esc(mo)+'</span><small>卡費 '+money(due)+' · 計畫 '+money(ordinary+funded)+'</small></summary><div class="grid">'+metric('預算收入',inflow)+metric('固定支出＋分期',fixed)+metric('信用卡待繳',due)+metric('未執行支出（一般）',ordinary)+metric('專項基金計畫',funded)+metric('預期還款＋額外收入',recv+extra)+'</div></details>';
 });return sec('未來八個月現金流提醒',rows.join('')+'<p class="muted">分開顯示卡費、固定支出與計畫；若固定支出已列在信用卡帳單，請勿相加。未收到的補助／還款不視為現金。</p>');
}
function planningPage(){
 const all=s.future.slice().sort((a,b)=>a.date.localeCompare(b.date));
 return sec('未來支出行事曆','<details class="folder" '+(v2Editing?.kind==='future'?'open':'')+'><summary>＋ 新增／修改消費計畫</summary>'+planEditor()+'</details>'+list(all,x=>'<div class="item"><div class="row"><span><b>'+esc(x.name)+'</b><br><small>'+esc(x.date)+' · '+(x.type==='income'?'收入':({need:'必要',want:'想買',maybe:'考慮中'})[x.priority])+(x.converted?' · 已轉記帳':'')+'</small></span><b>'+money(x.amount)+'</b></div><small>資金來源：'+esc(s.goals.find(g=>g.id===x.goal)?.name||'一般預算')+(x.card?' · '+esc(s.cards.find(c=>c.id===x.card)?.name||'已刪除卡片'):'')+'</small><p class="muted">'+esc(x.note)+'</p><div class="row actions">'+(!x.converted?v2Btn('convert',x.id,'轉為實際記帳')+v2Edit('future',x.id)+v2Del('future',x.id):v2Del('future',x.id))+'</div></div>'))+
 (v2Convert?sec('確認實際交易',v2Form('convert',field('日期','date',today(),'date','required')+num('實際金額（台幣）','amount',v2Convert.amount)+sel('帳戶','account',accountOpts('TWD'),'')+sel('分類','category',s.categories.map(c=>[c,c]),'')+'<small>若由存錢罐支出，請另外更新存錢罐用途標記。</small>',v2Convert.id)):'')+forecast()+reservePanel();
}
function presetsPage(){
 const x=selected('presets'),fixed=totals().f+totals().d;
 return sec('薪水分配方案','<small>依實領薪水、固定支出、生活費、娛樂及緩衝計算可存款；不會直接轉帳。</small>'+v2Form('presets',field('方案名稱','name',x.name,'text','required')+num('實領薪水（台幣）','salary',x.salary??20000)+num('生活費','living',x.living??5000)+num('娛樂費','fun',x.fun??2000)+num('臨時支出緩衝','buffer',x.buffer??2000)+num('額外卡費（未包含在固定支出、生活費及娛樂費內）','extra',x.extra??0)+sel('固定支出情境','scenario',[['actual','原方案'],['self','原方案／無補助'],['japan','赴日／無補助']],x.scenario||'actual'),x.id||'')+list(s.presets,p=>{const f=sum(s.fixed,z=>v2FixedNet(z,month,p.scenario))+totals().d;const remain=n(p.salary)-f-n(p.living)-n(p.fun)-n(p.buffer)-n(p.extra);return '<div class="item"><div class="row"><span><b>'+esc(p.name)+'</b><br><small>收入 '+money(p.salary)+' · 固定支出 '+money(f)+'</small></span><b class="'+(remain<0?'bad':'good')+'">'+money(remain)+'</b></div><small>預計可存款（依本月固定支出）</small><div class="row actions">'+v2Edit('presets',p.id)+v2Del('presets',p.id)+v2Btn('apply',p.id,'套用至本月存錢目標')+'</div></div>'}));
}
function keepOpen(){document.querySelectorAll('details[data-open]').forEach(d=>{if(d.open)v2Open.add(d.dataset.open);else v2Open.delete(d.dataset.open)})}
function showV2(){render();document.querySelector('form[data-v2-kind="'+(v2Editing?.kind||v2Pay?.type||'convert')+'"]')?.scrollIntoView({behavior:'smooth',block:'center'})}
function v2Clear(){v2Editing=null;v2Pay=null;v2Convert=null}
document.addEventListener('submit',e=>{
 const f=e.target,k=f.dataset.v2Kind;if(!k)return;e.preventDefault();keepOpen();
 let x=Object.fromEntries(new FormData(f)),id=f.dataset.id;
 const put=(arr,z)=>{let i=arr.findIndex(a=>a.id===id);if(i<0)arr.push(z);else arr[i]=z};
 if(k==='cards'){
 if(!x.name.trim()||![x.closeDay,x.dueDay].every(v=>Number.isInteger(+v)&&+v>=1&&+v<=31)||!Number.isInteger(+x.dueOffset)||+x.dueOffset>2||+x.dueOffset<0)return alert('日期請填 1～31，繳款月偏移 0～2');
 x.id=id||uid();put(s.cards,x);v2Open.add(x.id);
 }else if(k==='cardGroups'){
 if(!x.name.trim()||!s.cards.some(z=>z.id===x.card)||!groupOptions(x.card,id).some(([k])=>k===x.parent))return alert('請確認上層標題');
 x.id=id||uid();put(s.cardGroups,x);v2Open.add(x.card);v2Open.add(x.id);if(x.parent)v2Open.add(x.parent);
 }else if(k==='cardEntries'){
 const old=s.cardEntries.find(z=>z.id===id);
 if(!x.name.trim()||n(x.amount)<=0||n(x.fx)<=0||!s.cards.some(z=>z.id===x.card))return alert('請輸入有效金額及匯率');
 if(x.currency==='TWD')x.fx=1;
 if(n(x.advance)>amountTW(x)||n(x.reserved)>amountTW(x))return alert('代墊及預留不可超過刷卡總額');
 if(!old&&(!Number.isInteger(+x.installments)||+x.installments<1||+x.installments>36))return alert('分期數須為 1～36');if(old&&(paidAmount(old)>amountTW(x)||recvAmount(old)>n(x.advance)))return alert('已付款／已收款金額不可大於更新後金額');
 x.opening=x.opening==='yes';x.id=id||uid();const plan=s.future.find(z=>z.id===x.plan);if(plan){if(plan.converted)return alert('已轉記帳');plan.converted=x.id;}delete x.plan;
 const count=old?1:+x.installments;delete x.installments;
 if(count===1)put(s.cardEntries,x);
 else{const total=amountTW(x);const split=(v,i)=>Math.round((Math.round(v*100*(i+1)/count)-Math.round(v*100*i/count)))/100;const series=uid();for(let i=0;i<count;i++){const part=split(total,i);s.cardEntries.push({...x,id:i===0?x.id:uid(),series, name:x.name+'（'+(i+1)+'/'+count+'）',currency:'TWD',fx:1,amount:part,fee:0,advance:Math.min(part,split(n(x.advance),i)),reserved:Math.min(part,split(n(x.reserved),i)),due:shift(x.due,i),status:i===0?x.status:'unbilled',note:(x.currency!=='TWD'?'原幣 '+x.currency+' '+x.amount+'／':'')+(x.note||'')});}}
 v2Open.add(x.card);if(x.group)v2Open.add(x.group);
 }else if(k==='pay'||k==='receive'){
 const z=s.cardEntries.find(z=>z.id===id),recv=k==='receive';if(!z||!s.accounts.some(a=>a.id===x.account&&a.currency==='TWD')||n(x.amount)<=0||n(x.amount)>(recv?owed(z):cardDue(z)))return alert('請選擇台幣帳戶並確認金額');
 s.tx.push({id:uid(),link:id,type:recv?'receivablePayment':'cardPayment',date:x.date,account:x.account,amount:n(x.amount),currency:'TWD',fx:1,note:(recv?'代墊還款：':'信用卡繳款：')+z.name});
 }else if(k==='future'){if(n(x.amount)<=0||!x.name.trim())return alert('請確認計畫名稱及金額');x.id=id||uid();put(s.future,x);}
 else if(k==='convert'){const p=s.future.find(z=>z.id===id);if(!p||p.converted||n(x.amount)<=0||!s.accounts.some(a=>a.id===x.account&&a.currency==='TWD'))return alert('請確認金額與帳戶');const tid=uid();s.tx.push({...x,id:tid,type:p.type,fx:1,currency:'TWD',note:p.name});p.converted=tid;}
 else if(k==='presets'){x.id=id||uid();put(s.presets,x)}
 else if(k==='reserve'){if(!Number.isInteger(+x.months)||+x.months<1||+x.months>36)return alert('請輸入1～36個月');s.reserve=x}
 v2Clear();render();
});
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-v2-action]');if(!b)return;const a=b.dataset.v2Action,id=b.dataset.id,k=b.dataset.type;
 keepOpen();
 if(a==='cancel'){v2Clear();render();return}
 if(a==='view'){v2View=v2View==='category'?'month':'category';render();return}
 if(a==='newCard'){v2Clear();v2Editing={kind:'cards',x:{}}}
 if(a==='edit'){v2Clear();v2Editing={kind:k,x:s[k].find(z=>z.id===id)}}
 if(a==='addGroup'||a==='addEntry'){
 const g=s.cardGroups.find(z=>z.id===id),c=s.cards.find(z=>z.id===(g?.card||id));if(!c)return;
 v2Clear();v2Open.add(c.id);if(g)v2Open.add(g.id);
 v2Editing={kind:a==='addGroup'?'cardGroups':'cardEntries',x:a==='addGroup'?{card:c.id,parent:g?.id||''}:{card:c.id,group:g?.id||''}};
 }
 if(a==='pay'||a==='receive'){v2Clear();v2Pay={id,type:a}}
 if(a==='delete'){
 if(k==='cards'&&(s.cardGroups.some(z=>z.card===id)||s.cardEntries.some(z=>z.card===id)||s.future.some(z=>z.card===id&&!z.converted)))return alert('請先移除卡片中的分類、紀錄及未完成計畫');
 if(k==='cardGroups'&&(s.cardGroups.some(z=>z.parent===id)||s.cardEntries.some(z=>z.group===id)))return alert('先移動或刪除子標題及消費');
 if(k==='cardEntries'&&(linkedTx(id,'cardPayment').length||linkedTx(id,'receivablePayment').length))return alert('先撤銷相關收付款紀錄');
 if(!confirm('確定刪除？'))return;
 if(k==='cardEntries')s.future.forEach(z=>{if(z.converted===id){const entry=s.cardEntries.find(v=>v.id===id),other=entry?.series&&s.cardEntries.find(v=>v.series===entry.series&&v.id!==id);if(other)z.converted=other.id;else delete z.converted}});
 s[k]=s[k].filter(z=>z.id!==id);v2Clear();
 }
 if(a==='undo'){if(!confirm('撤銷這筆收付款，並回復帳戶餘額？'))return;s.tx=s.tx.filter(z=>z.id!==id)}
 if(a==='up'||a==='down'){const g=s.cardGroups.find(z=>z.id===id),peers=s.cardGroups.filter(z=>z.card===g.card&&z.parent===g.parent),neighbor=peers[peers.indexOf(g)+(a==='up'?-1:1)];if(neighbor){let i=s.cardGroups.indexOf(g),j=s.cardGroups.indexOf(neighbor);[s.cardGroups[i],s.cardGroups[j]]=[s.cardGroups[j],s.cardGroups[i]]}}
 if(a==='convert'){
 const p=s.future.find(z=>z.id===id);if(!p||p.converted)return;v2Clear();
 if(p.card&&p.type==='expense'){page='cards';v2Editing={kind:'cardEntries',x:{card:p.card,name:p.name,amount:p.amount,date:today(),due:p.due||'',plan:p.id,currency:'TWD',fx:1}};v2Open.add(p.card)}
 else v2Convert=p;
 }
 if(a==='apply'){const p=s.presets.find(z=>z.id===id),f=sum(s.fixed,z=>v2FixedNet(z,month,p.scenario))+totals().d;const rem=n(p.salary)-f-n(p.living)-n(p.fun)-n(p.buffer)-n(p.extra);if(!confirm('將本月固定存錢目標改為 '+money(Math.max(0,rem))+'？'))return;m().method='amount';m().saving=Math.max(0,rem)}
 showV2();
});
document.addEventListener('toggle',e=>{const x=e.target;if(x.matches?.('details[data-open]')){if(x.open)v2Open.add(x.dataset.open);else v2Open.delete(x.dataset.open)}},true);
