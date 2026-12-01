import {language, locale, setLanguage, t} from './i18n.js';
import {btn, empty, esc, field, label} from './ui.js';
import {account, dueSide, isHome, normalized, specialTypes} from './accounts.js';
import {farmPage, householdPage, loansPage, peoplePage, personRows, sections, shortcuts, tradePage, uniqueLabels} from './diary-pages.js';
import {detailBody, movementForm, readEntry, readMovement, recordForm} from './diary-forms.js';
import {startMobile, showInstall, offlineStatus} from './mobile.js';
import {icon} from './icons.js';
import {groups,labels,today,offsetDay,dateText,shortDay,money,uid,readRecords,sampleText,put,getRecord,remove,activeFarm,setFarm,remaining,ledger,inPeriod,seed,seedDiary,validateImport} from './data.js';
const $=s=>document.querySelector(s);
const navItems={overview:['Home','overview'],cashbook:['Cashbook','book'],work:['Daily work','work'],people:['People & dues','users']};
const pageNames={overview:'My village diary',cashbook:'Cashbook',payments:'All dues',...Object.fromEntries(Object.entries(sections).map(([k,v])=>[k,v[0]]))};
let selectedGroup='', personSearch='';
const periods={month:'This month',today:'Today',week:'Last 7 days',last:'Last month',all:'All time'};
let period='month', moneyFilter='all', activityFilter='all', workFilter='today', dueFilter='open', search='';
let farm, records=[],view='overview',modalState=null,toastTimer;
const dialog=$('#dialog');
const iconBtn=(a,title,n)=>btn(a,icon(n),'icon-btn','aria-label="'+esc(t(title))+'"');
const targetFarm=()=>t(farm==='sample'?'Sample farm':'My farm');
function toast(msg){$('#toast').textContent=t(msg);$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3400)}
function periodMenu(){return '<label class="period">'+icon('calendar',16)+'<select aria-label="'+t('Money reporting period')+'" id="period">'+Object.entries(periods).map(([k,v])=>'<option value="'+k+'" '+(period===k?'selected':'')+'>'+t(v)+'</option>').join('')+'</select>'+icon('chevron',14)+'</label>'}
function tabs(items,selected,attr,label){return '<div class="tabs" aria-label="'+t(label)+'">'+Object.entries(items).map(([k,v])=>btn(attr,v,k===selected?'selected':'','data-value="'+k+'" aria-pressed="'+(k===selected)+'"')).join('')+'</div>'}
function updateLanguageBar(){
  document.documentElement.lang=locale();
  $('#language-en').setAttribute('aria-pressed',String(language()==='en'));
  $('#language-ta').setAttribute('aria-pressed',String(language()==='ta'));
  $('#language-switch').setAttribute('aria-label',t('Language'));
  $('#nav').setAttribute('aria-label',t('Main navigation'));
  $('#farm-menu').setAttribute('aria-label',t('Choose farm or manage records'));
  $('.brand').setAttribute('aria-label',t('Fieldbook overview'));
}
function render(){
  farm=activeFarm()==='mine'?'mine':'sample';records=readRecords(farm);
  const [route, group] = location.hash.substring(1).split('/');
  view=Object.hasOwn(pageNames,route)?route:'overview';
  try { selectedGroup=decodeURIComponent(group||''); } catch { selectedGroup=''; }
  updateLanguageBar();
  $('#nav').innerHTML=Object.entries(navItems).map(([key,[name,ic]])=>'<a href="#'+key+'" '+(view===key?'aria-current="page"':'')+'>'+icon(ic,17)+'<span>'+t(name)+'</span></a>').join('');
  $('#farm-name').textContent=targetFarm();
  document.title='Fieldbook · '+t(pageNames[view]);
  const pages={
    overview, cashbook, work:workPage, payments:paymentPage,
    farming:()=>farmPage(records,selectedGroup), loans:()=>loansPage(records),
    trade:()=>tradePage(records), people:()=>peoplePage(records,selectedGroup,personSearch),
    household:()=>householdPage(records)
  };
  $('#main').innerHTML=pages[view]();
}
function txIcon(r){return r.category==='Dairy sale'?'milk':r.category==='Crop sale'?'wheat':r.category==='Labour'?'users':r.category==='Fuel'||r.category==='Equipment'?'tractor':r.category==='Household'?'home':r.type==='income'?'in':'bag'}
function counted(n,singular,plural){return t(n===1?singular:plural,{n});}
function miniBars(transactions,mode){
  const selected=transactions.filter(r=>mode==='balance'||r.type===mode);
  const range=period==='week'?7:period==='today'?1:period==='all'?null:30;
  let end=new Date(today()+'T12:00:00'),start=new Date(end);
  if(period==='last'){end.setDate(0);start=new Date(end);start.setDate(1)}
  else if(period==='month')start.setDate(1);
  else if(period==='all'&&selected.length)start=new Date(selected.map(r=>r.date).sort()[0]+'T12:00:00');
  else start.setDate(end.getDate()-(range||30)+1);
  const bins=Array(16).fill(0),span=Math.max(1,(end-start)/86400000+1);
  selected.forEach(r=>{const i=Math.min(15,Math.max(0,Math.floor((new Date(r.date+'T12:00:00')-start)/86400000/span*16)));bins[i]+=r.amount*(mode==='balance'&&r.type==='expense'?-1:1)});
  const vals=mode==='balance'?bins.map((_,i)=>bins.slice(0,i+1).reduce((a,b)=>a+b,0)):bins;
  const max=Math.max(1,...vals.map(Math.abs));
  return '<div class="bars" aria-hidden="true">'+vals.map(x=>'<i style="height:'+Math.max(5,Math.round(Math.abs(x)/max*100))+'%"></i>').join('')+'</div>';
}
function moneyCards(){
  const tx=ledger(records).filter(r=>inPeriod(r.date,period));const income=tx.filter(r=>r.type==='income'),out=tx.filter(r=>r.type==='expense');
  const total=a=>a.reduce((n,r)=>n+r.amount,0),received=total(income),spent=total(out);
  const cards=[['income','in','Money in',received,counted(income.length,'{n} money-in entry','{n} money-in entries')],['expense','out','Money out',spent,counted(out.length,'{n} money-out entry','{n} money-out entries')],['balance','wallet','Net balance',received-spent,'Money in minus money out']];
  return '<div class="stat-grid">'+cards.map(([mode,ic,name,value,sub])=>'<article class="stat '+mode+'"><div class="stat-label"><span class="stat-icon">'+icon(ic,18)+'</span>'+t(name)+'</div><div class="stat-value">'+money(value)+'</div><div class="stat-foot">'+t(sub)+'</div>'+miniBars(tx,mode)+'</article>').join('')+'</div>';
}
function txRow(r){return btn('detail','<span class="round-icon '+r.type+'">'+icon(txIcon(r),20)+'</span><span class="row-main"><strong>'+esc(sampleText(r.title,farm))+'</strong><small>'+esc(t(r.category))+' <b>·</b> '+shortDay(r.date)+'</small></span><span class="amount '+r.type+'">'+(r.type==='expense'?'−':'+')+money(r.amount)+'</span>','record-row','data-id="'+esc(r.id)+'"')}
function workRow(r,large=false){return '<div class="work-row '+(r.done?'done':'')+'">'+btn('toggle',r.done?icon('check',15):'', 'checkbox','aria-label="'+esc(t(r.done?'Mark {name} incomplete':'Mark {name} complete',{name:sampleText(r.title,farm)}))+'" aria-pressed="'+r.done+'" data-id="'+esc(r.id)+'"')+btn('detail','<strong>'+esc(sampleText(r.title,farm))+'</strong><span class="work-meta">'+(r.field?'<span>'+icon('field',14)+esc(sampleText(r.field,farm))+'</span>':'')+(r.time?'<span>'+icon('time',13)+esc(r.time)+'</span>':'')+(large?'<span>'+shortDay(r.date)+'</span>':'')+'</span>','work-text','data-id="'+esc(r.id)+'"')+'</div>'}
const sortedWork=rs=>rs.slice().sort((a,b)=>Number(a.done)-Number(b.done)||a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.title.localeCompare(b.title));
const panelHead=(title,href)=>'<div class="panel-head"><h2>'+t(title)+'</h2>'+(href?'<a class="text-link" href="#'+href+'">'+t('View all')+'</a>':'')+'</div>';
function overview(){
  const tx=ledger(records).filter(r=>activityFilter==='all'||r.type===activityFilter).slice(0,4);
  const work=sortedWork(records.filter(r=>r.type==='work'&&r.date===today())),done=work.filter(r=>r.done).length;
  return '<section class="hero"><div class="hero-art"></div><div class="hero-copy"><div class="date-line">'+icon('sun',16)+esc(dateText(today(),{weekday:'long',day:'numeric',month:'long',year:'numeric'}))+'</div><h1>'+t('My village diary')+'</h1><p>'+t('Farm work, money and people, all in one place.')+'</p>'+btn('add',icon('plus',18)+t('Record money'),'primary')+btn('install',icon('download',16)+t('Install app'),'secondary install-launch')+'</div></section>'+shortcuts()+
  '<section class="money-section"><div class="section-head"><h2>'+t('Money at a glance')+'</h2>'+periodMenu()+'</div>'+moneyCards()+'</section>'+
  '<div class="dashboard-grid"><section class="panel recent">'+panelHead('Recent transactions','cashbook')+tabs({all:'All',income:'Money in',expense:'Money out'},activityFilter,'activity-filter','Recent transaction filter')+'<div class="recent-list">'+(tx.length?tx.map(txRow).join(''):empty('No transactions yet','Add money received or spent to start your cashbook.'))+'</div></section>'+
  '<section class="panel todays">'+panelHead('Today’s work','work')+'<div class="progress-line"><span>'+t('{done} of {total} completed',{done,total:work.length})+'</span><div class="progress" role="progressbar" aria-label="'+t('Work completed')+'" aria-valuemin="0" aria-valuemax="'+(work.length||1)+'" aria-valuenow="'+done+'"><i style="width:'+(work.length?done/work.length*100:0)+'%"></i></div></div><div class="task-list">'+(work.length?work.slice(0,4).map(r=>workRow(r)).join(''):empty('Your day is clear','Add a job to plan your farm work.'))+'</div>'+btn('add-work',icon('plus',16)+t('Add work'),'add-work')+'</section></div>';
}
function pageTitle(title,desc,action,label){return '<div class="page-title"><div><h1>'+t(title)+'</h1><p>'+t(desc)+'</p></div>'+btn(action,icon('plus',18)+t(label),'primary')+'</div>'}
function searchBox(){return '<label class="search">'+icon('search',17)+'<input id="search" aria-label="'+t('Search records')+'" placeholder="'+t('Search records')+'" value="'+esc(search)+'"></label>'}
function matches(r){const q=search.trim().toLowerCase();return [r.title,r.field,r.category,t(r.category),sampleText(r.title,farm),sampleText(r.field,farm),sampleText(r.person,farm),r.person,r.notes,r.date,r.quantity].join(' ').toLowerCase().includes(q)}
function cashList(){const tx=ledger(records).filter(r=>inPeriod(r.date,period)&&(moneyFilter==='all'||r.type===moneyFilter)&&matches(r));return tx.length?tx.map(txRow).join(''):empty('No matching transactions','Try another filter or add a transaction.')}
function cashbook(){return pageTitle('Cashbook','Keep track of money received and spent.','add','Add entry')+'<div class="section-head"><h2>'+t('Money at a glance')+'</h2>'+periodMenu()+'</div>'+moneyCards()+'<section class="panel full"><div class="panel-head"><h2>'+t('Transactions')+'</h2>'+btn('csv',icon('download',16)+t('Export CSV'),'text-link')+'</div><div class="filter-row">'+tabs({all:'All',income:'Money in',expense:'Money out'},moneyFilter,'money-filter','Transaction type')+searchBox()+'</div><div id="results">'+cashList()+'</div></section>'}
function workList(){const rs=sortedWork(records.filter(r=>r.type==='work'&&matches(r)&&(workFilter==='all'||(workFilter==='today'&&r.date===today())||(workFilter==='upcoming'&&r.date>today()&&!r.done)||(workFilter==='open'&&!r.done)||(workFilter==='done'&&r.done))));return rs.length?rs.map(r=>workRow(r,true)).join(''):empty('No work here yet','Add a job or choose a different filter.')}
function workPage(){return '<a class="book-back" href="#overview">'+icon('overview',15)+t('Diary home')+'</a>'+pageTitle('Daily work','Record jobs, workers, hours and wages.','add-work','Add work')+'<section class="panel full"><div class="filter-row">'+tabs({today:'Today',upcoming:'Upcoming',open:'Unfinished',done:'Completed',all:'All'},workFilter,'work-filter','Work status')+searchBox()+'</div><div id="results">'+workList()+'</div></section>'}
function payList(){
  const side = dueFilter==='payable'?'pay':dueFilter==='receivable'?'receive':'';
  const list = records.filter(r=>{
    if(!dueSide(r)||!matches(r))return false;
    if(dueFilter==='all')return true;
    if(dueFilter==='settled')return remaining(r)===0;
    return remaining(r)>0&&(!side||dueSide(r)===side);
  }).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
  if(!list.length)return empty('No matching dues','Try another filter, or add a bill.');
  return list.map(r=>{
    const pay=dueSide(r)==='pay', left=remaining(r);
    return btn('detail','<span class="round-icon '+(pay?'expense':'income')+'">'+icon('payments',19)+'</span><span class="row-main"><strong>'+esc(sampleText(r.title,farm))+'</strong><small>'+
      esc([sampleText(r.person,farm),t(labels[r.type]),r.due?t('Due {date}',{date:shortDay(r.due)}):''].filter(Boolean).join(' · '))+'</small></span><span class="pay-amount"><strong>'+money(left)+'</strong><small>'+
      t(left?(pay?'I owe':'They owe me'):'Settled')+'</small></span>','record-row','data-id="'+esc(r.id)+'"');
  }).join('');
}
function paymentPage(){
  const cards=[['receive','They owe me','income','in'],['pay','I owe','expense','out']].map(([side,name,cls,ic])=>{
    const open=records.filter(r=>dueSide(r)===side&&remaining(r)>0);
    return '<article class="stat '+cls+'"><div class="stat-label"><span class="stat-icon">'+icon(ic,18)+'</span>'+t(name)+
      '</div><div class="stat-value">'+money(open.reduce((sum,r)=>sum+remaining(r),0))+'</div><div class="stat-foot">'+
      counted(open.length,'{n} open record','{n} open records')+'</div></article>';
  }).join('');
  return '<a class="book-back" href="#people">'+icon('users',15)+t('People & dues')+'</a>'+
    pageTitle('All dues','Bills, loans and wages in one list.','add-due','Add a bill')+
    '<div class="due-grid">'+cards+'</div><section class="panel full"><div class="filter-row">'+
    tabs({open:'Outstanding',receivable:'They owe me',payable:'I owe',settled:'Settled',all:'All'},dueFilter,'due-filter','Payment status')+
    searchBox()+'</div><div id="results">'+payList()+'</div></section>';
}
function openModal(title,body,wide=false){
  dialog.classList.toggle('wide',wide);
  dialog.innerHTML='<div class="modal-head"><h2 id="dialog-title">'+t(title)+'</h2>'+iconBtn('close','Close dialog','close')+'</div>'+body;
  if(!dialog.open)dialog.showModal();
}
function closeModal(){dialog.close();modalState=null}
function selectOptions(arr,current){return arr.map(value=>'<option value="'+esc(value)+'" '+(value===current?'selected':'')+'>'+esc(t(value))+'</option>').join('')}
function beginEntry(type='expense',record=null){
  modalState={mode:'form',farm:record?farm:'mine',id:record?.id||null,initial:record?JSON.stringify(record):null,draft:record?{...record,amount:record.amount/100}:{type,title:'',date:today(),amount:'',category:groups[type][0],done:false}};
  entryForm();
}
function captureDraft(){const form=$('#entry-form');if(!form)return;const draft=modalState.draft;for(const [k,v] of new FormData(form))draft[k]=v;if(form.elements.done)draft.done=form.elements.done.checked}
function entryForm(){
  const m=modalState,d=m.draft,work=d.type==='work',bill=['payable','receivable'].includes(d.type);
  const kind=work?'work':bill?'bill':d.type;
  const choices=m.id?'':tabs({expense:'Money out',income:'Money in',work:'Work',bill:'Payment due'},kind,'entry-kind','Entry type');
  const desc=work?'Work description':bill?'What is the bill for?':'What was it for?';
  const hint=work?'e.g. Water the wheat field':bill?'e.g. Seed supplier bill':d.type==='income'?'e.g. Vegetable sale':'e.g. Tractor diesel';
  const direction=bill?label('Payment direction','<select id="direction" name="type" '+(m.id?'disabled':'')+'><option value="payable" '+(d.type==='payable'?'selected':'')+'>'+t('I need to pay')+'</option><option value="receivable" '+(d.type==='receivable'?'selected':'')+'>'+t('Someone owes me')+'</option></select>','span2'):'';
  const amount=work?'':field('amount',bill?'Total bill amount (₹)':'Amount (₹)','number',d.amount,'min="0.01" max="9999999999.99" step="0.01" inputmode="decimal" placeholder="0.00" required');
  const fields=direction+field('title',desc,'text',d.title,'maxlength="100" required placeholder="'+esc(t(hint))+'"','span2')+
  amount+field('date',work?'Work date':bill?'Bill date':'Date','date',d.date,'required '+(work?'':'max="'+today()+'"'))+
  (work?field('time','Time (optional)','time',d.time):'')+
  label('Category','<select name="category">'+selectOptions(groups[d.type],d.category)+'</select>',bill||work?'':'span2')+
  (bill?field('due','Due date (optional)','date',d.due,'min="'+esc(d.date)+'"'):'')+
  (bill?field('person','Buyer or supplier','text',d.person,'required maxlength="100" placeholder="'+t('Name')+'"','span2'):'')+
  (work?field('field','Field or location','text',d.field,'maxlength="100" placeholder="'+t('e.g. North field')+'"'):'');
  const extras=(!work?field('field','Field or location','text',d.field,'maxlength="100"'):'')+
  (!bill&&!work?field('person','Buyer, supplier or worker','text',d.person,'maxlength="100"'):'')+
  (work?field('workers','Number of workers','number',d.workers,'min="1" max="99999" step="1"')+field('hours','Hours worked','number',d.hours,'min="0.01" max="10000" step="0.01"'):field('quantity','Quantity and unit','text',d.quantity,'maxlength="80" placeholder="'+t('e.g. 4 bags')+'"','span2'))+
  label('Notes','<textarea name="notes" rows="2" maxlength="1000" placeholder="'+t('Any other details')+'">'+esc(d.notes)+'</textarea>','span2');
  const hasExtra=!!(d.notes||d.quantity||d.person&&!bill||d.field&&!work||d.hours||d.workers);
  const suffix=farm==='sample'&&!m.id?'<p class="form-note">'+icon('book',16)+t('This entry will start or update your own farm book.')+'</p>':'';
  openModal(m.id?'Edit entry':work?'Add work':bill?'Add payment due':'Add entry',choices+'<form id="entry-form"><div class="form-grid">'+fields+'</div><details '+(hasExtra?'open':'')+'><summary>'+t('More details')+'</summary><div class="form-grid">'+extras+'</div></details>'+(work?'<label class="done-label"><input name="done" type="checkbox" '+(d.done?'checked':'')+'>'+t('Work completed')+'</label>':'')+suffix+'<p class="error" id="form-error" role="alert"></p><div class="form-actions">'+btn('close','Cancel','secondary')+'<button class="primary" type="submit">'+t(work?'Save work':bill?'Save bill':'Save entry')+'</button></div></form>',true);
}
function beginDiary(kind,existing=null) {
  const target=existing?farm:'mine';
  const context=view==='farming'&&selectedGroup!=='~unassigned'?selectedGroup:'';
  modalState={mode:'diary-form',kind,farm:target,id:existing?.id||null,initial:existing?JSON.stringify(existing):null};
  const f=recordForm(kind,readRecords(target),existing,context,farm==='sample');
  openModal(f.title,f.body,true);
}
function beginMove(kind) {
  const r=getRecord(modalState.farm,modalState.id);
  if(!r){closeModal();render();return}
  modalState={mode:'movement',kind,farm,id:r.id,initial:JSON.stringify(r)};
  const f=movementForm(r,kind);
  openModal(f.title,f.body);
}
function detail(id){
  const r=getRecord(farm,id);if(!r){toast('This entry has been removed.');render();return}
  modalState={mode:'detail',farm,id};
  if(specialTypes.includes(r.type)||r.type==='work'){openModal('Entry details',detailBody(r));return}
  const bill=['receivable','payable'].includes(r.type),work=r.type==='work';
  const facts=[['Date',dateText(r.date,{day:'numeric',month:'long',year:'numeric'})],['Category',t(r.category)],['Field or location',sampleText(r.field,farm)],['Buyer, supplier or worker',sampleText(r.person,farm)],['Quantity',sampleText(r.quantity,farm)],['Workers',r.workers],['Hours worked',r.hours],['Time',r.time],['Due date',r.due?dateText(r.due):''],['Notes',r.notes]];
  let body='<div class="detail-top"><small>'+t(labels[r.type])+'</small><h3>'+esc(sampleText(r.title,farm))+'</h3>'+(work?'<span class="pill">'+t(r.done?'Completed':'Planned')+'</span>':'<strong class="detail-amount">'+money(r.amount)+'</strong>')+'</div>';
  body+='<dl>'+facts.filter(x=>x[1]).map(([a,b])=>'<div><dt>'+t(a)+'</dt><dd>'+esc(b)+'</dd></div>').join('')+'</dl>';
  if(bill){body+='<div class="payment-history"><h3>'+t('Payment history')+'</h3>'+(r.payments.length?r.payments.map(p=>'<p><span>'+dateText(p.date,{day:'numeric',month:'short',year:'numeric'})+'</span><strong>'+money(p.amount)+'</strong></p>').join(''):'<p>'+t('No payments recorded.')+'</p>')+'<p class="due-total"><span>'+t(r.type==='payable'?'Still to pay':'Still to receive')+'</span><strong>'+money(remaining(r))+'</strong></p></div>'}
  body+='<div class="detail-actions">'+btn('confirm-delete','Delete','danger')+'<div>'+btn('edit','Edit entry','secondary')+(bill&&remaining(r)>0?btn('settle',r.type==='payable'?'Record money paid':'Record money received','primary'):'')+(work?btn('mark-detail',r.done?'Reopen work':'Mark complete','primary'):'')+'</div></div>';
  openModal('Entry details',body);
}
function settlement(){
  const r=getRecord(modalState.farm,modalState.id);if(!r||remaining(r)<=0){closeModal();render();return}
  modalState.mode='settle';modalState.initial=JSON.stringify(r);
  openModal(r.type==='payable'?'Record money paid':'Record money received','<p class="modal-desc">'+esc(sampleText(r.title,farm))+' · '+t('{amount} outstanding',{amount:money(remaining(r))})+'</p><form id="settle-form"><div class="form-grid">'+field('amount','Amount (₹)','number',remaining(r)/100,'required min="0.01" max="'+remaining(r)/100+'" step="0.01"')+field('date','Payment date','date',today(),'required min="'+r.date+'" max="'+today()+'"')+'</div><p class="form-note">'+t('This payment will appear in the cashbook.')+'</p><p class="error" id="form-error" role="alert"></p><div class="form-actions">'+btn('back-detail','Back','secondary')+'<button class="primary">'+t('Save payment')+'</button></div></form>');
}
function farmMenu(){
  modalState={mode:'farms'};
  const book=(key,name,desc)=>btn('switch','<span class="round-icon income">'+icon(key==='mine'?'home':'sprout')+'</span><span class="row-main"><strong>'+t(name)+'</strong><small>'+t(desc)+'</small></span>'+(farm===key?icon('check',18):''),'farm-option','data-value="'+key+'" aria-pressed="'+(farm===key)+'"');
  openModal('Farm books','<div class="farm-choices">'+book('mine','My farm','Your own records')+book('sample','Sample farm','Example money, work, and bills')+'</div><h3 class="backup-heading">'+t('Your records')+'</h3><p class="modal-desc">'+t('Records are saved on this device. Download a backup to keep a copy or move My farm to another device.')+'</p><div class="backup-actions">'+btn('backup',icon('download',16)+t('Back up My farm'),'secondary')+btn('restore',icon('upload',16)+t('Import backup'),'secondary')+'</div>'+offlineStatus());
}
function download(name,data,mime){
  const blob=new Blob([data],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function csv(){
  const tx=ledger(records).filter(r=>inPeriod(r.date,period)&&(moneyFilter==='all'||r.type===moneyFilter)&&matches(r));
  const rows=[['Date','Type','Description','Category','Amount (INR)','Person','Field','Quantity','Notes'].map(k=>t(k)),...tx.map(r=>[r.date,t(labels[r.type]),r.title,t(r.category),r.amount/100,r.person,r.field,r.quantity,r.notes])];
  const cell=v=>{let str=String(v??'');if(/^[\s]*[=+@-]/.test(str))str="'"+str;return '"'+str.replace(/"/g,'""')+'"'};
  download('fieldbook-'+farm+'-cashbook-'+today()+'.csv','\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');toast('Cashbook exported');
}
function withBookLock(book, callback) {
  return navigator.locks ? navigator.locks.request('fieldbook-write-'+book, callback) : callback();
}
function refreshAfterSave(f,msg){setFarm(f);closeModal();render();toast(msg)}
function toggle(id){
  const r=getRecord(farm,id);if(!r||r.type!=='work')return;
  put(farm,{...r,done:!r.done});render();toast(r.done?'Work reopened':'Work marked complete');
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-action]');if(!el)return;
  const a=el.dataset.action,val=el.dataset.value,id=el.dataset.id;
  const clickedFarm=farm, clickedState=modalState;
  const dispatch=()=>{
  if(farm!==clickedFarm || modalState!==clickedState)return;
  try{
    if(a==='language'){setLanguage(val);render();return}
    if(a==='install'){showInstall(openModal,toast);return}
    if(a==='diary-new'){beginDiary(val);return}
    if(a==='add-work'){beginDiary('work');return}
    if(a==='add'||a==='add-due'){beginEntry(a==='add-due'?'payable':'expense');return}
    if(a==='detail'){detail(id);return}
    if(a==='activity-filter'){activityFilter=val;render();return}
    if(a==='money-filter'){moneyFilter=val;render();return}
    if(a==='work-filter'){workFilter=val;render();return}
    if(a==='due-filter'){dueFilter=val;render();return}
    if(a==='toggle'){toggle(id);return}
    if(a==='close'){closeModal();return}
    if(a==='csv'){csv();return}
    if(a==='switch'){setFarm(val);closeModal();render();toast(val==='mine'?'Opened My farm':'Opened sample farm');return}
    if(a==='backup'){download('fieldbook-my-farm-'+today()+'.json',JSON.stringify({format:'fieldbook-1',records:readRecords('mine')},null,2),'application/json');toast('Farm backup downloaded');return}
    if(a==='restore'){$('#import-file').click();return}
    if(a==='import-choice'&&modalState?.mode==='import'){
      const state=modalState;
      withBookLock('mine',()=>{if(modalState===state)applyBackup(state.items,val==='backup',state.snapshot)});
      return
    }
    if(a==='entry-kind'){if(val==='work'){beginDiary('work');return}captureDraft();const d=modalState.draft;d.type=val==='bill'?'payable':val;d.category=groups[d.type][0];entryForm();return}
    const m=modalState;if(!m)return;
    if(a==='back-detail'){detail(m.id);return}
    const r=getRecord(m.farm,m.id);if(!r){closeModal();render();return}
    if(a==='edit'){if(r.type==='expense'&&isHome(r))beginDiary('house',r);else beginEntry(r.type,r);return}
    if(a==='diary-edit'){beginDiary(r.type,r);return}
    if(a==='diary-move'){beginMove(val);return}
    if(a==='full-repayment'){
      const a=account(r),f=$('#movement-form');
      f.elements.amount.value=a.principalLeft/100;f.elements.interest.value=a.interestLeft/100;
      updateEstimate(f);return
    }
    if(a==='confirm-undo'&&(r.moves||[]).length){
      m.mode='undo';m.initial=JSON.stringify(r);
      const last=r.moves.at(-1), name={payment:'payment',advance:'advance',delivery:'delivery',return:'return'}[last.kind];
      openModal(t('Undo last {kind}?',{kind:t(name)}), '<p class="modal-desc">'+esc(t('Remove the last {kind} for {title} from {date}? The linked balances will update.',{kind:t(name),title:sampleText(r.title,farm),date:shortDay(last.date)}))+'</p><div class="form-actions">'+btn('back-detail','Keep it','secondary')+btn('undo','Undo update','delete-btn')+'</div>');return
    }
    if(a==='undo'&&m.mode==='undo'){
      if(JSON.stringify(r)!==m.initial){detail(m.id);toast('The entry changed. Check the latest details.');return}
      put(m.farm,{...r,moves:r.moves.slice(0,-1)});render();detail(r.id);toast('Last update removed');return
    }
    if(a==='mark-detail'){toggle(m.id);detail(m.id);return}
    if(a==='settle'){settlement();return}
    if(a==='confirm-delete'){
      m.mode='delete';m.initial=JSON.stringify(r);
      openModal('Delete entry?','<p class="modal-desc">'+esc(t('Delete “{title}” from {farm}?',{title:sampleText(r.title,farm),farm:targetFarm()}))+' '+t(r.payments.length||r.moves?.length?'Its payments and updates will also be removed.':'This cannot be undone.')+'</p><div class="form-actions">'+btn('back-detail','Keep entry','secondary')+btn('delete','Delete entry','delete-btn')+'</div>');return
    }
    if(a==='delete'&&m.mode==='delete'){if(JSON.stringify(r)!==m.initial){detail(m.id);toast('This entry changed. Review it again.');return}remove(m.farm,m.id);refreshAfterSave(m.farm,'Entry deleted')}
  }catch{toast('Could not save the change. Check browser storage and try again.')}
  };
  if(['delete','undo','toggle','mark-detail'].includes(a))withBookLock(clickedFarm,dispatch);
  else dispatch();
});
document.addEventListener('invalid', e=>{
  const input=e.target;
  if(language()!=='ta'||!input.setCustomValidity)return;
  const state=input.validity;
  if(state.valueMissing)input.setCustomValidity(t('Fill in this field.'));
  else if(state.rangeUnderflow)input.setCustomValidity(t('Enter a value of at least {min}.',{min:input.min}));
  else if(state.rangeOverflow)input.setCustomValidity(t('Enter a value no greater than {max}.',{max:input.max}));
  else input.setCustomValidity(t('Enter a valid value.'));
},true);
document.addEventListener('change',e=>{
  if(e.target.setCustomValidity)e.target.setCustomValidity('');
  if(e.target.name==='settled'){
    const part=$('#part-amount');
    if(part){part.hidden=e.target.value!=='part';const input=part.querySelector('input');input.required=!part.hidden;input.disabled=part.hidden}
  }
  if(e.target.id==='period'){period=e.target.value;render()}
  if(e.target.id==='direction'){captureDraft();const d=modalState.draft;d.category=groups[d.type][0];entryForm()}
  if(e.target.name==='date'&&$('#entry-form')?.elements.due)$('#entry-form').elements.due.min=e.target.value;
});
document.addEventListener('input',e=>{
  if(e.target.setCustomValidity)e.target.setCustomValidity('');
  if(e.target.id==='person-search'){
  personSearch=e.target.value;
  const names=uniqueLabels(records,'person').filter(n=>[n,sampleText(n,farm)].some(v=>normalized(v).includes(normalized(personSearch))));
  $('#person-list').innerHTML=personRows(records,names);return
}
if(e.target.name==='units'&&modalState?.mode==='movement'&&modalState.kind==='return'){
  const r=getRecord(modalState.farm,modalState.id);
  if(r){const a=account(r),count=Math.round(Number(e.target.value)*1000),price=$('#movement-form').elements.value;
    if(price&&count>0&&count<=a.returnable)price.value=((count===a.returnable&&!a.undelivered?a.net:Math.min(a.net,Math.round(r.amount*count/r.units)))/100).toFixed(2)}
}
if(e.target.form)updateEstimate(e.target.form);
if(e.target.id==='search'){search=e.target.value;$('#results').innerHTML=view==='cashbook'?cashList():view==='work'?workList():payList()}});
function updateEstimate(form){
  const out=$('#balance-preview');if(!out||!modalState)return;
  const data=new FormData(form);
  if(form.id==='movement-form'){
    const r=getRecord(modalState.farm,modalState.id);
    try{
      const next=readMovement(r,modalState.kind,data), m=next.moves.at(-1);
      out.textContent=modalState.kind==='delivery'?t('Still to deliver')+' '+((account(next).undelivered)/1000)+' '+t(r.unit):
        t('Balance after saving')+' '+money(account(next).left)+(m.kind==='return'?' · '+t('Cash refund')+' '+money(m.refund):'');
    }catch{out.textContent=''}
    return
  }
  if(form.id!=='diary-form')return;
  const total=Math.round(Number(data.get('amount'))*100), mode=data.get('settled');
  const paid=mode==='full'?total:mode==='part'?Math.round(Number(data.get('part'))*100):0;
  const selling=modalState.kind==='sale';
  out.textContent=mode&&total>0&&paid>=0&&paid<=total?t(selling?'Still to collect':'Still to pay')+' '+money(total-paid):'';
}
document.addEventListener('submit',e=>{
  e.preventDefault();const m=modalState;if(!m)return;const data=new FormData(e.target),err=$('#form-error');
  withBookLock(m.farm,()=>{
  if(modalState!==m)return;
  try{
    const orig=m.id?getRecord(m.farm,m.id):null;
    if(m.id&&JSON.stringify(orig)!==m.initial){err.textContent=t('This record changed. Close this window and open the latest entry.');return}
    if(e.target.id==='diary-form'){
      let r;
      try{r=readEntry(m.kind,data,orig)}catch(error){err.textContent=t(error.message);return}
      if(m.kind==='plot'&&readRecords(m.farm).some(x=>normalized(x.field)===normalized(r.field))){
        err.textContent=t('This crop or field already has a book. Choose it in Farming.');return
      }
      put(m.farm,r);refreshAfterSave(m.farm,t('Saved to {farm}',{farm:t(m.farm==='mine'?'My farm':'Sample farm')}));
      if(m.kind==='plot')location.hash='farming/'+encodeURIComponent(r.field);
      return
    }
    if(e.target.id==='movement-form'){
      let r;
      try{r=readMovement(orig,m.kind,data)}catch(error){err.textContent=t(error.message);return}
      put(m.farm,r);render();detail(r.id);toast('Saved. Balances updated.');return
    }
    if(e.target.id==='settle-form'){
      const cents=Math.round(Number(data.get('amount'))*100),date=data.get('date');
      if(cents<=0||cents>remaining(orig)||date<orig.date||date>today()){err.textContent=t('Enter a valid payment amount and date.');return}
      put(m.farm,{...orig,payments:[...orig.payments,{amount:cents,date,created:Date.now()}]});refreshAfterSave(m.farm,'Payment saved to the cashbook');return
    }
    if(e.target.id!=='entry-form')return;
    captureDraft();const d=m.draft;const textKey=k=>String(d[k]||'').trim(),bill=['payable','receivable'].includes(d.type),work=d.type==='work';
    const r={id:m.id||uid(),type:d.type,title:textKey('title'),date:d.date,amount:work?0:Math.round(Number(d.amount)*100),category:d.category,field:textKey('field'),person:work?'':textKey('person'),notes:textKey('notes'),quantity:work?'':textKey('quantity'),workers:work?textKey('workers'):'',hours:work?textKey('hours'):'',time:work?textKey('time'):'',due:bill?textKey('due'):'',done:work&&!!d.done,payments:orig?.payments||[],created:orig?.created||Date.now()};
    if(!r.title){err.textContent=t('Enter a description for this record.');return}
    if(bill&&!r.person){err.textContent=t('Enter the buyer or supplier name.');return}
    if(r.payments.some(p=>p.date<r.date)){err.textContent=t('Use a bill date on or before its first payment.');return}
    if(!validateImport(r)){err.textContent=t('Check the entry details and the amount already paid.');return}
    put(m.farm,r);refreshAfterSave(m.farm,t('Saved to {farm}',{farm:t(m.farm==='mine'?'My farm':'Sample farm')}));
  }catch{err.textContent='Could not save this record. Check browser storage and try again.'}
  });
});
function applyBackup(items, useBackup=false, approved=null) {
  const current=new Map(readRecords('mine').map(r=>[r.id,JSON.stringify(r)]));
  const conflicts=items.filter(r=>current.has(r.id)&&current.get(r.id)!==JSON.stringify(r));
  if(conflicts.length&&(!approved||conflicts.some(r=>approved.get(r.id)!==current.get(r.id)))){
    modalState={mode:'import',items,snapshot:current};
    openModal('Choose which copies to keep','<p class="modal-desc">'+t('{n} records differ between this phone and the backup. New records will be added. Choose which version of the matching records to keep.',{n:conflicts.length})+'</p><div class="backup-actions">'+
      btn('import-choice','Keep phone copies','secondary','data-value="phone"')+
      btn('import-choice','Use backup copies','primary','data-value="backup"')+'</div>');
    return;
  }
  let changed=0;
  for(const r of items){
    if(!current.has(r.id)||(useBackup&&current.get(r.id)!==JSON.stringify(r))){
      put('mine',r);changed++;
    }
  }
  refreshAfterSave('mine',changed?t('{n} records restored.',{n:changed}):'Your records are up to date.');
}
$('#import-file').addEventListener('change',async e=>{
  const file=e.target.files[0];if(!file)return;e.target.value='';
  try{
    if(file.size>10000000)throw Error('This file is too large.');
    const data=JSON.parse(await file.text());
    if(data.format!=='fieldbook-1'||!Array.isArray(data.records)||!data.records.every(validateImport)||
       new Set(data.records.map(r=>r.id)).size!==data.records.length)throw Error('Choose a valid Fieldbook backup.');
    await withBookLock('mine',()=>applyBackup(data.records));
  }catch(err){toast(err instanceof SyntaxError?'Choose a valid Fieldbook backup.':err.message)}
});
$('#farm-menu').addEventListener('click',farmMenu);
dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal()});
dialog.addEventListener('close',()=>{if(!dialog.open)modalState=null});
window.addEventListener('hashchange',()=>{search='';personSearch='';if(dialog.open)closeModal();render();window.scrollTo(0,0)});
window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith('fieldbook.')){if(e.key==='fieldbook.active'&&dialog.open)closeModal();render()}});
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon,el.dataset.icon==='brand'?32:el.dataset.icon==='chevron'?15:19));
try{seed();seedDiary();render()}catch{$('#main').innerHTML='<div class="empty"><h1>'+t('Browser storage is unavailable')+'</h1><p>'+t('Allow storage for this page, then reload to open your farm book.')+'</p></div>'}

startMobile();
