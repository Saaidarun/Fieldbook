import {t} from './i18n.js';
import {account, activity, dueSide, householdCategories, isLoan, isTrade, lastMoveDate, loanPurposes, loanSources, movementError, qtyText, displayQty, units} from './accounts.js';
import {groups, labels, money, newRecord, sampleText, shortDay, today, validDay, validateImport} from './data.js';
import {fieldNames, uniqueLabels} from './diary-pages.js';
import {btn, esc, field, label, options, select} from './ui.js';
const valueOf = (data,k) => String(data.get(k) || '').trim();
const cents = v => Math.round(Number(v || 0)*100);
const milli = v => Math.round(Number(v || 0)*1000);
const amountInput = (name,caption,value='',required=true) =>
  field(name,caption,'number',value,'inputmode="decimal" step="0.01" min="'+(required?'0.01':'0')+'" max="9999999999.99" '+(required?'required ':'')+'placeholder="0"');
const qtyInput = (caption,value=1,max=999999999) => field('units',caption,'number',value,'required inputmode="decimal" min="0.001" max="'+max+'" step="0.001"');
const textInput = (name,caption,value='',required=false,example='',cls='') => field(name,caption,'text',value,'maxlength="100" '+(required?'required ':'')+'placeholder="'+esc(t(example))+'"',cls);
const listInput = (name,caption,value,items,required=false) =>
  field(name,caption,'text',value,'list="suggest-'+name+'" maxlength="100" '+(required?'required':'')+' autocomplete="off"','span2')+
  '<datalist id="suggest-'+name+'">'+items.map(n=>'<option value="'+esc(n)+'"></option>').join('')+'</datalist>';
function choice(name,caption,items,selected) {
  return '<fieldset class="radio-options span2"><legend>'+esc(t(caption))+'</legend><div>'+Object.entries(items).map(([v,l])=>
    '<label><input type="radio" name="'+name+'" value="'+esc(v)+'" '+(v===selected?'checked':'')+'><span>'+esc(t(l))+'</span></label>'
  ).join('')+'</div></fieldset>';
}
function formBody(fields,more,labelText,notice='') {
  return '<div class="form-grid">'+fields+'</div>'+(more?'<details><summary>'+t('More details')+'</summary><div class="form-grid">'+more+'</div></details>':'')+
    notice+'<p class="error" id="form-error" role="alert"></p><div class="form-actions">'+btn('close','Cancel','secondary')+'<button class="primary" type="submit">'+esc(t(labelText))+'</button></div>';
}
const titles={borrowed:'I borrowed money',lent:'I lent money',purchase:'I bought goods',homePurchase:'I bought for home',sale:'I sold goods',plot:'Add crop or field',harvest:'Record harvest',work:'Add daily work',house:'Add household spending'};
export function recordForm(kind, records, existing, context, sample) {
  const r=existing || {};
  const trade=['purchase','sale','homePurchase'].includes(kind);
  const loan=['borrowed','lent'].includes(kind);
  const selling=kind==='sale', work=kind==='work';
  const date=field('date',work?'Work date':'Date','date',r.date||today(),'required '+(work?'':'max="'+today()+'"'));
  const due=field('due','Due date (optional)','date',r.due,'');
  const person=(title,required=true)=>listInput('person',title,r.person||'',uniqueLabels(records,'person'),required);
  const plot=(required=false)=>listInput('field',required?'Crop or field':'Crop or field (optional)',r.field||context||'',fieldNames(records),required);
  const notes=label('Notes (optional)','<textarea name="notes" maxlength="1000" rows="2">'+esc(r.notes)+'</textarea>','span2');
  let fields='', more='',save='Save entry';
  if(kind==='plot') {
    fields=textInput('crop','Crop or field name','',true,'e.g. Wheat','span2')+textInput('plotName','Field name (optional)','','','e.g. North field','span2');
    save='Save crop or field';
  } else if(kind==='harvest') {
    fields=plot(true)+qtyInput('Harvest quantity',r.units?r.units/1000:'')+select('unit','Unit',options(units),r.unit||'kg')+date;
    more=notes; save='Save harvest';
  } else if(loan) {
    fields=person(kind==='borrowed'?'Who gave you the money?':'Who did you lend to?')+
      amountInput('amount','Loan amount (₹)',r.amount?r.amount/100:'')+date+
      select('loanKind','Type of loan',options(loanPurposes),r.loanKind||loanPurposes[0])+
      amountInput('interest','Total agreed interest (₹, optional)',r.interest?r.interest/100:'',false)+
      textInput('title','What is the loan for?',r.title,false,'e.g. Buying seeds','span2');
    more=select('source',kind==='borrowed'?'Lender':'Borrower',options(loanSources),r.source||loanSources[0])+due+plot()+notes;save='Save loan';
  } else if(trade) {
    const home=kind==='homePurchase'||householdCategories.includes(r.category);
    const type=selling?'sale':'purchase';
    const cats=home?householdCategories:groups[type];
    fields=textInput('title','What product?',r.title,true,selling?'e.g. Wheat':'e.g. Fertiliser','span2')+
      person(selling?'Buyer name':'Seller or shop name')+
      qtyInput('Quantity',r.units?r.units/1000:1)+select('unit','Unit',options(units),r.unit||'piece')+
      amountInput('amount','Total price (₹)',r.amount?r.amount/100:'')+date;
    fields+=choice('delivery',selling?'Have you given the goods?':'Have you received the goods?',
      {now:selling?'Given':'Received',later:selling?'Give later':'Receive later'},existing?(r.delivered?'now':'later'):'now');
    if(!existing) fields+=paymentChoices(selling?'receive':'pay',kind==='homePurchase'?'later':'full');
    if(!home) fields+=plot();
    more=select('category','Category',options(cats),r.category||cats[0])+due+notes;
    save=selling?'Save sale':'Save purchase';
  } else if(work) {
    fields=textInput('title','What work?',r.title,true,'e.g. Water the wheat field','span2')+plot()+
      date+select('category','Kind of work',options(groups.work),r.category||'Field care')+
      choice('done','Is it finished?',{'no':'Planned','yes':'Completed'},r.done?'yes':'no');
    const hasWages=(r.amount||0)>0;
    fields+='<details class="span2 wage-details" '+(hasWages||r.workers||r.hours?'open':'')+'><summary>'+t('Workers, hours and wages')+'</summary><div class="form-grid">'+
      field('workers','Number of workers','number',r.workers,'min="1" max="99999" step="1"')+
      field('hours','Hours worked','number',r.hours,'min="0.01" max="10000" step="0.01"')+
      person('Worker or group name',false)+amountInput('amount','Total wages (₹)',hasWages?r.amount/100:'',false)+
      (!existing?paymentChoices('pay','later'):'')+'</div></details>';
    more=field('time','Time (optional)','time',r.time)+notes;save='Save work';
  } else if(kind==='house') {
    fields=textInput('title','What did you spend on?',r.title,true,'e.g. School books','span2')+
      amountInput('amount','Amount paid (₹)',r.amount?r.amount/100:'')+date+
      select('category','What kind of spending?',options(householdCategories),r.category||'Groceries','span2');
    more=person('Who did you pay? (optional)',false)+notes;save='Save spending';
  }
  const estimate=!existing&&(trade||work)?'<p id="balance-preview" class="balance-preview" role="status"></p>':'';
  const notice=sample&&!existing?'<p class="form-note">'+t('Your new entry will go into My farm.')+'</p>':'';
  return {title:existing?(loan?'Edit loan':trade?'Edit order':'Edit entry'):titles[kind],
    body:'<form id="diary-form">'+formBody(fields,more,save,estimate+notice)+'</form>'};
}
function paymentChoices(side,defaultValue) {
  const paid=side==='pay';
  return choice('settled',paid?'How did you pay?':'How were you paid?',
    {full:paid?'Paid in full':'Got it all',part:paid?'Paid part':'Got part',later:paid?'Pay later':'Get it later'},defaultValue)+
    '<div class="span2" id="part-amount" hidden>'+amountInput('part',paid?'Amount paid now (₹)':'Amount received now (₹)','',false)+'</div>';
}
export function readEntry(kind,data,old=null) {
  const val=k=>valueOf(data,k);
  const type=kind==='homePurchase'?'purchase':kind==='house'?'expense':kind;
  const r=old?{...old}:newRecord(type);
  const isNew=!old;
  r.date=val('date')||today();r.title=val('title');r.person=val('person');r.field=val('field');r.notes=val('notes');r.due=val('due');
  r.category=val('category')||groups[type][0];r.amount=cents(val('amount'));
  r.moves=old?.moves||[];
  if(kind==='plot'){
    if(!val('crop'))throw Error('Enter the crop or field name.');
    r.title=[val('crop'),val('plotName')].filter(Boolean).join(' · ');
    if(r.title.length>100)throw Error('Please use a shorter crop and field name.');
    r.field=r.title;
  } else if(isLoan(r)) {
    r.title=r.title||t(type==='borrowed'?'Money borrowed':'Money lent');
    r.source=val('source')||loanSources[0];r.loanKind=val('loanKind')||old?.loanKind||'Other';r.interest=cents(val('interest'));
  } else if(isTrade(r)||type==='harvest'){
    r.units=milli(val('units'));r.unit=val('unit');r.quantity=qtyText(r.units,r.unit);
    if(type==='harvest')r.title=t('{field} harvest',{field:r.field}).slice(0,100);
    else r.delivered=val('delivery')==='now'?r.units:0;
  } else if(type==='work') {
    r.workers=val('workers');r.hours=val('hours');r.time=val('time');r.done=val('done')==='yes';
    if(r.amount>0&&!r.person)throw Error('Enter the worker or group name for these wages.');
  }
  if(type!=='work'&&r.date>today())throw Error('Choose today or an earlier date.');
  if(!r.title.trim())throw Error('Give this entry a name.');
  if((isTrade(r)||isLoan(r))&&!r.person)throw Error('Enter the person or shop name.');
  if(r.due&&r.due<r.date)throw Error('Choose a due date on or after the entry date.');
  if(isNew&&(isTrade(r)||type==='work')&&r.amount){
    const choice=val('settled')||'later';
    const paid=choice==='full'?r.amount:choice==='part'?cents(val('part')):0;
    if(choice==='part'&&!(paid>0&&paid<r.amount))throw Error('For a part-payment, enter more than zero and less than the total.');
    if(paid)r.moves=[{kind:isTrade(r)&&!r.delivered?'advance':'payment',amount:paid,date:r.date>today()?today():r.date,created:r.created}];
  }
  if(!validateImport(r))throw Error('Check the amounts, names and dates. Saved payments and returns must still fit this entry.');
  return r;
}

export function detailBody(r) {
  const a=account(r),loan=isLoan(r),trade=isTrade(r),work=r.type==='work',borrowed=r.type==='borrowed',purchase=r.type==='purchase';
  const owing=dueSide(r)==='pay';
  const rows=[['Person',sampleText(r.person)],['Date',shortDay(r.date)],['Crop or field',sampleText(r.field)],['Category',t(r.category)],
    ['Loan type',t(r.loanKind)],[borrowed?'Lender type':'Borrower type',t(r.source)],['Due date',r.due?shortDay(r.due):''],['Workers',r.workers],['Hours',r.hours],['Time',r.time],['Notes',r.notes]];
  if(loan)rows.push(['Original principal',money(r.amount)],['Principal left',money(a.principalLeft)],['Agreed interest',money(r.interest||0)],['Interest paid',money(a.interestPaid)],['Interest left',money(a.interestLeft)]);
  if(trade)rows.push(['Ordered',displayQty(r.units,r.unit)],['Original price',money(r.amount)],[t('Price per {unit}',{unit:t(r.unit)}),money(Math.round(r.amount/(r.units/1000)))],['Value after returns',money(a.net)],['Delivered',displayQty(a.delivered,r.unit)],['Returned',displayQty(a.returnedUnits,r.unit)],['Cash after refunds',money(a.netPaid)]);
  if(work&&r.amount)rows.push(['Agreed wages',money(r.amount)],['Wages paid',money(a.paid)]);
  if(r.type==='harvest')rows.push(['Harvest quantity',displayQty(r.units,r.unit)]);
  let html='<div class="detail-top"><small>'+esc(t(labels[r.type]))+'</small><h3>'+esc(sampleText(r.title))+'</h3>';
  if(dueSide(r))html+='<p class="outstanding"><span>'+t(owing?'I still owe':'Still owed to me')+'</span><strong>'+money(a.left)+'</strong></p>';
  html+='</div><div class="book-actions detail-operations">';
  if(a.left>0) html+=btn('diary-move',loan?(borrowed?'I paid back':'They paid me back'):owing?'I paid':'I received','primary','data-value="payment"');
  if(trade&&a.undelivered>0)html+=btn('diary-move',purchase?'Receive goods':'Deliver goods','secondary','data-value="delivery"');
  if(trade&&a.returnable>0&&a.net>0)html+=btn('diary-move','Return goods','secondary','data-value="return"');
  if(work)html+=btn('mark-detail',r.done?'Reopen work':'Mark complete','secondary');
  html+='</div><dl>'+rows.filter(([,v])=>v!==undefined&&v!=='').map(([k,v])=>'<div><dt>'+esc(t(k))+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
  const lines=activity(r);
  if(lines.length>1)html+='<div class="payment-history"><h3>'+t('History')+'</h3>'+lines.slice().reverse().map(l=>'<p><span>'+esc(t(l.label))+'<small>'+esc(shortDay(l.date)+(l.quantity?' · '+sampleText(l.quantity):''))+'</small></span>'+(l.amount?'<strong>'+money(l.amount)+'</strong>':'')+'</p>').join('')+'</div>';
  return html+'<div class="detail-actions">'+btn('confirm-delete','Delete entry','danger')+'<div>'+((r.moves||[]).length?btn('confirm-undo','Undo last update','secondary'):'')+btn('diary-edit','Edit entry','secondary')+'</div></div>';
}

export function movementForm(r,kind) {
  const a=account(r),loan=isLoan(r),pay=dueSide(r)==='pay';
  let fields='',title='',save='';
  if(kind==='payment'){
    title=loan?(pay?'I paid back':'They paid me back'):pay?'I paid':'I received';
    if(loan)fields+='<div class="repayment-hint span2"><span>'+t('Principal left')+' '+money(a.principalLeft)+' · '+t('Interest left')+' '+money(a.interestLeft)+'</span>'+btn('full-repayment','Fill full balance','text-link')+'</div>'+amountInput('amount','Principal repaid (₹)','',false)+amountInput('interest','Interest paid (₹)','',false);
    else fields+=amountInput('amount','Amount (₹)',a.left/100);
    save='Save payment';
  } else if(kind==='delivery'){
    title=r.type==='purchase'?'Receive goods':'Deliver goods';
    fields=qtyInput(t('Quantity ({unit})',{unit:t(r.unit)}),a.undelivered/1000,a.undelivered/1000);
    save='Save delivery';
  } else {
    title='Return goods';
    fields=qtyInput(t('Quantity returned ({unit})',{unit:t(r.unit)}),'',a.returnable/1000)+amountInput('value','Value of goods returned (₹)')+
      choice('method','What happens to the money?',{credit:'Reduce the balance',refund:'Cash refund',split:'Clear the balance, refund the rest'},a.left?'credit':'refund');
    save='Save return';
  }
  const min=lastMoveDate(r);
  fields+=field('date','Date','date',today(),'required '+(min?'min="'+esc(min)+'" ':'')+'max="'+today()+'"');
  return {title,body:'<p class="modal-desc">'+esc(sampleText(r.title))+' · '+esc(sampleText(r.person))+' · '+t('{amount} left',{amount:money(a.left)})+'</p><form id="movement-form">'+formBody(fields,'',save,'<p id="balance-preview" class="balance-preview" role="status"></p>')+'</form>'};
}
export function readMovement(r,kind,data) {
  const val=k=>valueOf(data,k), a=account(r);
  const m={kind,date:val('date'),created:Date.now()};
  if(kind==='payment') {
    m.amount=cents(val('amount'));
    if(isLoan(r)) m.interest=cents(val('interest'));
    if(isTrade(r)&&a.undelivered>0)m.kind='advance';
  } else if(kind==='delivery'){
    m.units=milli(val('units'));
  } else {
    m.units=milli(val('units'));m.value=cents(val('value'));
    m.refund=val('method')==='refund'?m.value:val('method')==='split'?Math.max(0,m.value-a.left):0;
  }
  const error=movementError(r,m,validDay,today());
  if(error)throw Error(error);
  return {...r,moves:[...(r.moves||[]),m]};
}
