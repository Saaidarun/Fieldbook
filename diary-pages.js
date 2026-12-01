import {t} from './i18n.js';
import {account, activity, dueSide, farmSummary, isHome, isLoan, isTrade, normalized, displayQty} from './accounts.js';
import {labels, money, sampleText, shortDay} from './data.js';
import {icon} from './icons.js';
import {action, btn, empty, esc} from './ui.js';

export const sections = {
  farming: ['Farming','Crops, costs & harvest','wheat','sage'],
  loans: ['Loans','Borrowed & lent money','wallet','gold'],
  trade: ['Buy or sell','Goods, payments & returns','bag','clay'],
  people: ['People & dues','Who owes whom','users','blue'],
  work: ['Daily work','Jobs, workers & wages','work','olive'],
  household: ['Home & village','Family & village spending','home','rose']
};

export function shortcuts() {
  return '<section class="diary-sections" aria-labelledby="diary-sections-title"><div class="section-head"><h2 id="diary-sections-title">'+t('Open a record book')+'</h2></div><div class="section-tiles">'+
    Object.entries(sections).map(([route,[name,helper,ic,tone]])=>
      '<a class="section-tile '+tone+'" href="#'+route+'"><span class="tile-icon">'+icon(ic,28)+'</span><span><strong>'+t(name)+'</strong><small>'+t(helper)+'</small></span></a>'
    ).join('')+'</div></section>';
}
function header(title, subtitle, actions='') {
  return '<header class="book-head"><div><h1>'+esc(title)+'</h1>'+(subtitle?'<p>'+esc(t(subtitle))+'</p>':'')+'</div><div class="book-actions">'+actions+'</div></header>';
}
function back(route,label) {
  return '<a class="book-back" href="#'+route+'">'+icon(route==='overview'?'overview':'book',15)+esc(t(label))+'</a>';
}
function panel(title,body,tools='') {
  return '<section class="panel full diary-panel"><div class="panel-head"><h2>'+esc(t(title))+'</h2>'+tools+'</div>'+body+'</section>';
}
function counters(items) {
  return '<div class="book-counters">'+items.map(([key,val])=>'<div><span>'+esc(t(key))+'</span><strong>'+esc(val)+'</strong></div>').join('')+'</div>';
}
const sortNewest = (a,b) => b.date.localeCompare(a.date) || b.created-a.created;
const totalDue = (records,side) => records.filter(r=>dueSide(r)===side).reduce((sum,r)=>sum+account(r).left,0);
function dues(records) {return counters([['I owe',money(totalDue(records,'pay'))],['They owe me',money(totalDue(records,'receive'))]]);}
function sectionLink(route, value) {return '#'+route+'/'+encodeURIComponent(value);}
function entryList(records,fallback) {
  if (!records.length) return empty(fallback, fallback==='Nothing owed'?'All recorded amounts with this person are settled.':'New entries will appear here.');
  return records.slice().sort(sortNewest).map(r=>{
    const a=account(r);
    const owes = dueSide(r);
    const info = [t(labels[r.type]),sampleText(r.person),shortDay(r.date)].filter(Boolean).join(' · ');
    let state = r.type==='work'?(r.done?t('Completed'):t('Planned')):'';
    if (owes) state=a.left?t(owes==='pay'?'I owe {amount}':'I can collect {amount}',{amount:money(a.left)}):t('Paid in full');
    else if(r.type==='harvest')state=displayQty(r.units,r.unit);
    if(isTrade(r)&&a.undelivered>0)state+=' · '+t(r.type==='purchase'?'{quantity} to receive':'{quantity} to deliver',{quantity:displayQty(a.undelivered,r.unit)});
    const ic=isLoan(r)?'wallet':isTrade(r)?'bag':r.type==='work'?'work':r.type==='harvest'?'wheat':isHome(r)?'home':'book';
    return btn('detail','<span class="round-icon '+(owes==='pay'||r.type==='expense'?'expense':'income')+'">'+icon(ic,19)+'</span><span class="row-main"><strong>'+esc(sampleText(r.title))+'</strong><small>'+esc(info)+'</small></span><span class="pay-amount">'+(r.amount?'<strong>'+money(r.amount)+'</strong>':'')+'<small>'+esc(state)+'</small></span>','record-row','data-id="'+esc(r.id)+'"');
  }).join('');
}
function timeline(records) {
  const lines=records.flatMap(activity).sort(sortNewest);
  if(!lines.length) return empty('No activity yet','Saved entries will appear here.');
  return lines.map(l=>btn('detail','<span class="row-main"><strong>'+esc(t(l.label))+'</strong><small>'+esc([sampleText(l.title),sampleText(l.quantity),shortDay(l.date)].filter(Boolean).join(' · '))+'</small></span>'+(l.amount?'<span class="amount '+l.flow+'">'+(l.flow==='income'?'+':l.flow==='expense'?'−':'')+money(l.amount)+'</span>':''),'record-row','data-id="'+esc(l.id)+'"')).join('');
}
export function uniqueLabels(records,key) {
  const names=new Map();
  for(const r of records){const value=r[key]?.trim();if(value && !names.has(normalized(value)))names.set(normalized(value),value);}
  return [...names.values()].sort((a,b)=>a.localeCompare(b));
}
export function fieldNames(records){return uniqueLabels(records.filter(r=>!isHome(r)),'field');}
function groupCard(route,key,name,subtitle,ic,amount='') {
  return '<a class="group-row" href="'+esc(sectionLink(route,key))+'"><span class="round-icon income">'+icon(ic,21)+'</span><span class="row-main"><strong>'+esc(name)+'</strong><small>'+esc(subtitle)+'</small></span>'+(amount?'<span class="group-amount">'+esc(amount)+'</span>':'')+'</a>';
}
function farmRecords(records){return records.filter(r=>!isHome(r)&&(!isLoan(r)||r.field));}
export function farmPage(records,selected) {
  const farm=farmRecords(records);
  const unassigned=selected==='~unassigned';
  const list=selected?farm.filter(r=>normalized(r.field)===normalized(unassigned?'':selected)):farm;
  const totals=farmSummary(list);
  const names=fieldNames(farm);
  const info=counters([['Farm costs',money(totals.costs)],['Sales & farm income',money(totals.sales)],['Money collected on sales & income',money(totals.received)],['Still to pay',money(totals.pay)],['Still to collect',money(totals.receive)]]);
  if(!selected) {
    let cards=names.map(n=>{
      const items=farm.filter(r=>normalized(r.field)===normalized(n));
      const jobs=items.filter(r=>r.type==='work'&&!r.done).length;
      return groupCard('farming',n,sampleText(n),t(jobs===1?'{n} unfinished job':'{n} unfinished jobs',{n:jobs}),'field',t('{amount} costs',{amount:money(farmSummary(items).costs)}));
    }).join('');
    if(farm.some(r=>!r.field))cards+=groupCard('farming','~unassigned',t('Other farm records'),t('Entries without a crop or field'),'book');
    return back('overview','Diary home')+header(t('Farming'),'Choose a crop or field to see its money and work.',action('plot','Add crop or field'))+
      panel('My crops and fields',cards||empty('Add your first crop or field','For example, Wheat in North field.'))+panel('All farm amounts',info);
  }
  const harvest=[...totals.harvest].map(([unit,n])=>displayQty(n,unit)).join(' · ');
  const costs=new Map();
  for(const r of list){
    let amount=0, category=r.category;
    if (['purchase','expense','payable','work'].includes(r.type)) {
      amount=account(r).net; if(r.type==='work')category='Wages';
    } else if(r.type==='borrowed'){amount=account(r).interestPaid; category='Loan interest paid';}
    if(amount)costs.set(category,(costs.get(category)||0)+amount);
  }
  const breakdown=[...costs].map(([k,n])=>'<div><dt>'+esc(t(k))+'</dt><dd>'+money(n)+'</dd></div>').join('');
  const commands=action('purchase','Buy supplies','bag')+action('sale','Sell produce','wheat','secondary')+action('work','Add work','work','secondary')+action('harvest','Record harvest','sprout','secondary');
  return back('farming','All crops and fields')+header(unassigned?t('Other farm records'):sampleText(selected),'Money and work for this crop or field.',commands)+info+
    panel('Harvest',harvest?'<strong class="harvest-total">'+esc(harvest)+'</strong>':empty('No harvest recorded','Enter the quantity when you harvest.'))+
    (breakdown?panel('Costs by type','<dl>'+breakdown+'</dl>'):'')+
    panel('Related work',entryList(list.filter(r=>r.type==='work'),'No work recorded'))+
    panel('Money records',entryList(list.filter(r=>!['plot','work','harvest'].includes(r.type)),'No money records'));
}
export function loansPage(records) {
  const loans=records.filter(isLoan);
  return back('overview','Diary home')+header(t('Loans'),'Choose who gave the money.',action('borrowed','I borrowed','in')+action('lent','I lent','out','secondary'))+dues(loans)+panel('My loans',entryList(loans,'No loans recorded'));
}
export function tradePage(records) {
  const deals=records.filter(isTrade);
  return back('overview','Diary home')+header(t('Buy or sell'),'Record goods, advances, part-payments and returns.',action('purchase','I bought','bag')+action('sale','I sold','wheat','secondary'))+dues(deals)+panel('My purchases and sales',entryList(deals,'No purchases or sales recorded'));
}
export function peoplePage(records,person,query='') {
  if(!person) {
    const names=uniqueLabels(records,'person').filter(n=>[n,sampleText(n)].some(v=>normalized(v).includes(normalized(query))));
    const search='<label class="search">'+icon('search',17)+'<input id="person-search" placeholder="'+t('Find a person')+'" aria-label="'+t('Find a person')+'" value="'+esc(query)+'"></label>';
    return back('overview','Diary home')+header(t('People & dues'),'Tap a name to see money, goods and payments.','<a class="secondary" href="#payments">'+t('All dues')+'</a>')+
      dues(records)+panel('People','<div id="person-list">'+personRows(records,names)+'</div>',search);
  }
  const list=records.filter(r=>normalized(r.person)===normalized(person));
  return back('people','All people')+header(sampleText(person),'Your records with this person.')+dues(list)+
    panel('Still open',entryList(list.filter(r=>account(r).left>0),'Nothing owed'))+
    panel('History by date',timeline(list));
}
export function personRows(records,names) {
  if(!names.length)return empty('No matching people','Names are added when you save a loan, purchase, sale or wage.');
  return names.map(n=>{
    const list=records.filter(r=>normalized(r.person)===normalized(n));
    return groupCard('people',n,sampleText(n),t('I owe {amount}',{amount:money(totalDue(list,'pay'))})+' · '+t('They owe me {amount}',{amount:money(totalDue(list,'receive'))}),'users');
  }).join('');
}
export function householdPage(records) {
  const items=records.filter(isHome);
  const spent=items.filter(r=>['expense','payable','purchase','work'].includes(r.type)).reduce((s,r)=>s+account(r).net,0);
  const cash=items.flatMap(activity).reduce((s,l)=>s+(l.flow==='expense'?l.amount:l.flow==='income'?-l.amount:0),0);
  return back('overview','Diary home')+header(t('Home & village'),'Keep family and village costs together.',action('house','Add spending','plus')+action('homePurchase','Buy on credit','bag','secondary'))+
    counters([['Total costs',money(spent)],['Net cash spent',money(cash)],['Still to pay',money(totalDue(items,'pay'))]])+
    panel('Home and village records',entryList(items,'No household costs recorded'));
}
