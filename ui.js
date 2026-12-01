import {t} from './i18n.js';
import {icon} from './icons.js';
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => (
  {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]
));
export function btn(action, text, cls='', attrs='') {
  return '<button type="button" class="'+cls+'" data-action="'+action+'" '+attrs+'>'+t(text)+'</button>';
}
export function label(text, element, cls='') {
  return '<label class="control '+cls+'"><span>'+t(text)+'</span>'+element+'</label>';
}
export function field(name,title,type,value='',attrs='',cls='') {
  return label(title,'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'>',cls);
}
export function empty(title,detail) {
  return '<div class="empty">'+icon('sprout',26)+'<strong>'+esc(t(title))+'</strong><span>'+esc(t(detail))+'</span></div>';
}
export function select(name,title,items,current,cls='') {
  return label(title,'<select name="'+name+'">'+Object.entries(items).map(([val,text])=>
    '<option value="'+esc(val)+'" '+(val===current?'selected':'')+'>'+esc(t(text))+'</option>').join('')+'</select>',cls);
}
export const options = values => Object.fromEntries(values.map(v=>[v,v]));
export function action(type,label,ic='plus',style='primary') {
  return btn('diary-new',icon(ic,18)+esc(t(label)),style,'data-value="'+type+'"');
}
