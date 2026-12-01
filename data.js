import {locale, t} from './i18n.js';
import {account, activity, householdCategories, validateDiary} from './accounts.js';
import {cloudRecord, cloudRecords, writeCloudRecord} from './cloud.js';
export const groups = {
  income:['Crop sale','Dairy sale','Livestock','Equipment hire','Other income'],
  expense:['Farm supplies','Seeds','Fertiliser','Labour','Fuel','Equipment','Transport',...householdCategories,'Other expense'],
  work:['Irrigation','Field care','Livestock','Harvest','Equipment','Household','Other work'],
  receivable:['Crop sale','Dairy sale','Equipment hire','Other income'],
  payable:['Farm supplies','Seeds','Fertiliser','Labour','Equipment','Household','Other expense'],
  borrowed:['Loan'], lent:['Loan'],
  purchase:['Farm supplies','Seeds','Fertiliser','Equipment','Feed',...householdCategories,'Other expense'],
  sale:['Crop sale','Dairy sale','Livestock','Other income'],
  plot:['Crop or field'], harvest:['Harvest']
};
export const labels={income:'Money in',expense:'Money out',work:'Farm work',receivable:'To receive',payable:'To pay',borrowed:'I borrowed',lent:'I lent',purchase:'I bought',sale:'I sold',plot:'Crop or field',harvest:'Harvest'};
export function isoDate(date=new Date()){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')}
export const today=()=>isoDate();
export function offsetDay(days){const date=new Date();date.setDate(date.getDate()+days);return isoDate(date)}
export function dateText(s,options={day:'numeric',month:'short'}){return new Date(s+'T12:00:00').toLocaleDateString(locale(),options)}
export function shortDay(s){return s===today()?t('Today'):s===offsetDay(-1)?t('Yesterday'):s===offsetDay(1)?t('Tomorrow'):dateText(s,{day:'numeric',month:'short',...(s.slice(0,4)!==today().slice(0,4)?{year:'numeric'}:{})})}
export function money(paise){return new Intl.NumberFormat(locale(),{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}).format(paise/100)}
export function validDay(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00');return !Number.isNaN(+d)&&isoDate(d)===s}
export const uid=()=>crypto.randomUUID();
const prefix='fieldbook.v1.';
let usingCloud = false;
export function readRecords(farm) {
  const ns = prefix+farm+'.';
  const records = farm==='cloud' ? cloudRecords() : Object.keys(localStorage)
    .filter(key=>key.startsWith(ns)).map(key=>JSON.parse(localStorage.getItem(key)));
  return records.sort((a,b)=>b.date.localeCompare(a.date)||b.created-a.created);
}
export function put(farm,rec){
  if(farm==='cloud')return writeCloudRecord(rec.id,rec,validateImport);
  localStorage.setItem(prefix+farm+'.'+rec.id,JSON.stringify(rec));
}
export function getRecord(farm,id){
  return farm==='cloud' ? cloudRecord(id) : JSON.parse(localStorage.getItem(prefix+farm+'.'+id)||'null');
}
export function remove(farm,id){
  if(farm==='cloud')return writeCloudRecord(id,null,validateImport);
  localStorage.removeItem(prefix+farm+'.'+id);
}
export function activeFarm(){return usingCloud?'cloud':globalThis.localStorage?.getItem('fieldbook.active')==='sample'?'sample':'mine'}
// Sample names are translated only when shown. Group links and editable values use the saved text.
export function sampleText(value, book=activeFarm()) {
  return book==='sample' ? t(value) : value;
}
export function setFarm(farm){
  if(farm!=='cloud')localStorage.setItem('fieldbook.active',farm);
  usingCloud=farm==='cloud';
}
export const remaining = r => account(r).left;
export function ledger(records) {
  return records.flatMap(r => activity(r).filter(entry => entry.flow).map(entry => ({
    ...r, type:entry.flow, amount:entry.amount, date:entry.date, created:entry.created,
    category:['receivable','payable'].includes(r.type)?r.category:entry.label, quantity:entry.quantity
  }))).sort((a,b) => b.date.localeCompare(a.date) || b.created-a.created);
}
export function newRecord(type, values={}) {
  return {
    id:uid(), type, title:'', category:groups[type][0], date:today(), created:Date.now(),
    amount:0, field:'', person:'', notes:'', quantity:'', workers:'', hours:'', time:'',
    due:'', done:false, payments:[], ...values
  };
}

export function inPeriod(s,p){
  const now=today();if(p==='all')return true;if(p==='today')return s===now;if(p==='week')return s>=offsetDay(-6)&&s<=now;
  if(p==='last'){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);return s.slice(0,7)===isoDate(d).slice(0,7)}
  return s.slice(0,7)===now.slice(0,7);
}
export function seed(){
  if(localStorage.getItem('fieldbook.sample.ready'))return;
  const dom=new Date().getDate(); const rows=[];
  function sample(type,title,category,amount,day,field,extra={}){
    const row={id:'sample-'+(rows.length+1),type,title,category,amount:Math.round(amount*100),date:offsetDay(day),field,person:'',notes:'',quantity:'',workers:'',hours:'',time:'',due:'',done:false,payments:[],created:1000-rows.length,...extra};
    rows.push(row);
  }
  sample('income','Wheat harvest sale','Crop sale',24500,0,'North field',{person:'Market cooperative',quantity:'10 quintals'});
  sample('expense','Fertiliser purchase','Farm supplies',3200,0,'North field',{person:'Village farm store',quantity:'4 bags'});
  sample('expense','Tractor diesel','Fuel',1850,-Math.min(1,dom-1),'',{quantity:'20 litres'});
  sample('income','Morning milk sale','Dairy sale',1800,-Math.min(1,dom-1),'Dairy shed',{quantity:'40 litres'});
  sample('expense','Weeding labour','Labour',2400,-Math.min(2,dom-1),'East plot',{workers:'4'});
  sample('income','Vegetable market sale','Crop sale',12700,-Math.min(4,dom-1),'East plot');
  sample('expense','Seed purchase','Seeds',6500,-Math.min(6,dom-1),'North field');
  sample('income','Paddy sale','Crop sale',9500,-Math.min(9,dom-1),'South field');
  sample('expense','Pump repair','Equipment',4800,-Math.min(12,dom-1),'South field');
  sample('work','Water the wheat field','Irrigation',0,0,'North field',{time:'07:00',icon:'water'});
  sample('work','Check the vegetable beds','Field care',0,0,'East plot',{time:'11:30'});
  sample('work','Feed the cattle','Livestock',0,0,'Dairy shed',{time:'06:00',done:true});
  sample('work','Prepare beds for planting','Field care',0,1,'South field',{time:'08:00'});
  sample('receivable','Paddy sale balance','Crop sale',6000,-2,'South field',{person:'Market cooperative',due:offsetDay(2)});
  sample('payable','Seed supplier bill','Seeds',1500,-1,'North field',{person:'Village farm store',due:offsetDay(3)});
  for(const row of rows)put('sample',row);
  localStorage.setItem('fieldbook.sample.ready','1');
}
export function validateImport(r){
  const str=(v,max=500)=>typeof v==='string'&&v.length<=max;
  if(!r||!Object.hasOwn(groups,r.type)||!str(r.title,100)||!r.title.trim()||!validDay(r.date)||!groups[r.type].includes(r.category)||!Number.isSafeInteger(r.amount)||r.amount<0||r.amount>999999999999||!Number.isFinite(r.created))return false;
  if(!['field','person','notes','quantity','workers','hours','time','due'].every(k=>str(r[k],1000)))return false;
  if(typeof r.done!=='boolean'||!Array.isArray(r.payments)||typeof r.id!=='string'||!/^[-a-zA-Z0-9]{1,100}$/.test(r.id))return false;
  if(!['work','harvest','plot'].includes(r.type)&&r.amount<=0)return false;
  if(r.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))return false;
  if(r.due&&!validDay(r.due))return false;
  if(!['receivable','payable'].includes(r.type)&&r.payments.length)return false;
  return r.payments.every(p=>p&&validDay(p.date)&&Number.isSafeInteger(p.amount)&&p.amount>0&&Number.isFinite(p.created))&&remaining(r)>=0&&validateDiary(r,validDay,today());
}


export function seedDiary() {
  if (localStorage.getItem('fieldbook.sample.diary-ready')) return;
  const d=offsetDay(-2), plot='Wheat · West plot';
  const examples = [
    newRecord('plot',{id:'example-wheat', title:plot,field:plot}),
    newRecord('borrowed',{id:'example-loan',title:'Seeds for sowing',source:'Family or friend',person:'Meena',field:plot,date:d,amount:100000,interest:0,moves:[]}),
    newRecord('purchase',{id:'example-order',title:'Fertiliser',person:'Ravi',field:plot,date:d,category:'Fertiliser',amount:300000,units:6000,unit:'bag',quantity:'6 bags',delivered:6000,moves:[
      {kind:'payment',amount:100000,date:d,created:2000},
      {kind:'return',units:1000,value:50000,refund:0,date:today(),created:2001}
    ]}),
    newRecord('harvest',{id:'example-harvest',title:'Wheat harvest',field:plot,units:125000,unit:'kg',quantity:'125 kg'}),
    newRecord('expense',{id:'example-home',title:'Weekly groceries',category:'Groceries',person:'Ravi',amount:35000}),
  ];
  for(const r of examples)put('sample',r);
  localStorage.setItem('fieldbook.sample.diary-ready','1');
}
