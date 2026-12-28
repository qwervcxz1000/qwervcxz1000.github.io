'use strict';
const $ = id => document.getElementById(id);
const labels = ['HP','攻撃','防御','特攻','特防','素早さ'];
const letters = 'HABCDS';
const indices = ['物理火力','特殊火力','物理耐久','特殊耐久','耐久合計'];
const fmt = new Intl.NumberFormat('ja-JP',{maximumFractionDigits:3});
const key = 'weld.poke.v1';
const initial = ['テツノカイナ',100,80,1.5,1,1,31,31,31,31,31,31,252,252,0,0,4,0,1,1,1,1,1];
let ref=null;
const fields=['lv','power','stab','atk','def'];
for(const prefix of ['iv','ev','nat']){
 for(let i=prefix==='nat'?1:0;i<6;i++) fields.push(prefix+i);
}
for(const [i,label] of labels.entries()){
 const row=$('stats').insertRow();
 row.innerHTML=`<td>${label}</td><td id="base${i}"></td>
 <td><input aria-label="${label}個体値" type="number" inputmode="numeric" min="0" max="31" id="iv${i}"></td>
 <td><input aria-label="${label}努力値" type="number" inputmode="numeric" min="0" max="252" id="ev${i}"></td>
 <td>${i?`<select aria-label="${label}性格補正" id="nat${i}"><option value="1">無</option><option value="1.1">↑</option><option value="0.9">↓</option></select>`:'—'}</td>
 <td id="stat${i}"></td>`;
}
for(const i of [0,2,4]){
 const button=document.createElement('button');
 button.textContent=letters[i]+'252';
 button.onclick=()=>{for(const j of [0,2,4]) $('ev'+j).value=i===j?252:0; update()};
 $('sets').append(button);
}
const kana=s=>s.normalize('NFKC').replace(/\s/g,'').replace(/[ぁ-ゖ]/g,x=>String.fromCharCode(x.charCodeAt(0)+96)).toLowerCase();
const catalog=species.map(([name],i)=>({name,no:dexIds[i],key:kana(name)}));
const byName=new Map(catalog.map((p,i)=>[p.name,i]));
const alpha=new Intl.Collator('ja');
const alphabetical=[...catalog].sort((a,b)=>alpha.compare(a.key,b.key));
const numbered=[...catalog].sort((a,b)=>a.no-b.no);
function options(q,selected){
 const list=document.createDocumentFragment(),term=kana(q);
 const numeric=/^\d+$/.test(term);
 const matches=(numeric||$("dexSort").checked?numbered:alphabetical).filter(p=>numeric?p.no===Number(term):p.key.includes(term));
 if(term&&!numeric)matches.sort((a,b)=>Number(b.key.startsWith(term))-Number(a.key.startsWith(term)));
 for(const {name,no} of matches){
  list.append(new Option(name.replace(/\n/g,'')+'　No.'+String(no).padStart(4,'0'),name,false,name===selected));
 }
 if(!matches.length)list.append(new Option('該当なし',''));
 $('mon').replaceChildren(list);
}
$('dexSort').onchange=()=>{options($('query').value,$('mon').value);update()};
Array.from($('levels').children).forEach((el,i)=>el.onclick=()=>{$('lv').value=i?100:50;update()});
function read(){return [$('mon').value,...fields.map(id=>Number($(id).value))]}
function valid(a){
 if(!Array.isArray(a)||a.length!==initial.length||!species.some(p=>p[0]===a[0]))return false;
 return fields.every((id,i)=>{
  const x=a[i+1],el=$(id);
  if(!Number.isFinite(x))return false;
  if(el.tagName==='SELECT')return Array.from(el.options).some(o=>Number(o.value)===x);
  return x>=+el.min&&x<=+el.max&&(el.step==='any'||Number.isInteger(x));
 });
}
function calc(a){
 const [name,lv,power,stab,atk,def]=a;
 const base=species[byName.get(name)].slice(1);
 const ev=a.slice(12,18);
 const stat=base.map((v,i)=>{
  const raw=Math.floor((2*v+a[6+i]+Math.floor(ev[i]/4))*lv/100);
  if(!i&&name==='ヌケニン')return 1;
  return i?Math.floor((raw+5)*Math.round(a[17+i]*10)/10):raw+lv+10;
 });
 const [h,A,b,c,d]=stat;
 const values=[A*power*stab*atk,c*power*stab*atk,h*b*def,h*d*def,h*(b+d)*def];
 const spread=ev.map((v,i)=>v?letters[i]+v:'').join(' ')||'無振り';
 return {stat,values,spread};
}
// Each effective stat is represented by the cheapest EV investment that attains it.
function bestSpreads(a){
 const budget=510-a[13]-a[15]-a[17];
 if(budget<0||a[5]===0)return [];
 const opts=[0,2,4].map(i=>{
  const unique=new Map();
  for(let ev=0;ev<=252;ev+=4){
   const sample=a.slice();sample[12+i]=ev;
   const value=calc(sample).stat[i];
   if(!unique.has(value))unique.set(value,ev);
  }
  return [...unique].map(([value,ev])=>({value,ev}));
 });
 const best=[];
 for(const h of opts[0]){
  let j=opts[2].length-1;
  for(const b of opts[1]){
   // For fixed H and B, the greatest feasible D wins or ties all objectives.
   while(j>=0&&h.ev+b.ev+opts[2][j].ev>budget)j--;
   if(j<0)break;
   const d=opts[2][j],used=h.ev+b.ev+d.ev;
   const phys=h.value*b.value,spec=h.value*d.value,sum=phys+spec;
   [phys,spec,Math.min(phys,spec)].forEach((score,k)=>{
    const x=best[k];
    if(!x||score>x.score||(score===x.score&&(sum>x.sum||(sum===x.sum&&used<x.used))))
     best[k]={score,sum,used,ev:[h.ev,b.ev,d.ev],phys:phys*a[5],spec:spec*a[5]};
   });
  }
 }
 return best;
}
function plans(a){
 const box=$('plans');box.replaceChildren();
 const best=a?bestSpreads(a):[];
 if(!best.length){box.textContent='各入力値と固定する努力値、防御補正を確認してください。';return}
 best.forEach((x,i)=>{
  const row=document.createElement('div');row.className='line';
  const text=document.createElement('div');
  text.innerHTML='<b>'+['物理','特殊','両受け'][i]+'</b>　H'+x.ev[0]+' B'+x.ev[1]+' D'+x.ev[2]+'<br><small>物理 '+fmt.format(x.phys)+' ／ 特殊 '+fmt.format(x.spec)+'</small>';
  const button=document.createElement('button');button.textContent='適用';
  button.setAttribute('aria-label',['物理','特殊','両受け'][i]+'の配分を適用');
  button.onclick=()=>{[0,2,4].forEach((j,k)=>$('ev'+j).value=x.ev[k]);update()};
  row.append(text,button);box.append(row);
 });
}
$('optimizer').ontoggle=()=>{if($('optimizer').open)update(false)};
function apply(a,b){
 $('query').value='';options('',a[0]);
 fields.forEach((id,i)=>$(id).value=a[i+1]);
 ref=b;update(false);
}
function update(changed=true){
 if(changed && location.hash)history.replaceState(null,'',location.pathname+location.search);
 $('notice').textContent='';
 const a=read(),p=species.find(v=>v[0]===a[0]);
 const sum=a.slice(12,18).reduce((x,y)=>x+y,0);
 $('meter').value=sum;
 $('points').textContent='努力値 '+sum+' / 510'+(sum<=510?'　残り '+(510-sum):'');
 $('name').textContent=p?'No.'+String(dexIds[byName.get(p[0])]).padStart(4,'0')+' '+p[0]:'';
 $('total').textContent=p?'種族値合計 '+p.slice(1).reduce((x,y)=>x+y):'';
 const error=!p?'ポケモンが見つかりません。':fields.some(id=>$(id).value===''||!$(id).checkValidity())?'数値を確認してください。個体値は0〜31、努力値は0〜252です。':!valid(a)?'入力値を確認してください。':'';
 const nature=a.slice(18);
 const warning=error||(sum>510?'努力値が'+(sum-510)+'超過しています。':nature.filter(x=>x>1).length>1||nature.filter(x=>x<1).length>1||nature.filter(x=>x!==1).length===1?'実際の性格は↑と↓を1つずつ、または全て無補正にしてください。':'');
 $('warning').textContent=warning;
 $('pin').disabled=$('share').disabled=!!error;
 $('unpin').disabled=!ref;
 const now=error?null:calc(a),old=ref&&calc(ref);
 for(let i=0;i<6;i++){
  $('base'+i).textContent=p?p[i+1]:'—';
  $('stat'+i).textContent=now?now.stat[i]:'—';
  if(i)$('nat'+i).className=a[17+i]>1?'up':a[17+i]<1?'down':'';
 }
 $('spread').textContent=now?now.spread:'—';
 $('ref').textContent=old?'基準：'+ref[0]+' Lv.'+ref[1]+' ／ '+old.spread+' ／ 威力'+ref[2]+'・一致×'+ref[3]+'・攻×'+ref[4]+'・防×'+ref[5]:'基準を設定すると、振り替え前との差を表示します。';
 $('output').replaceChildren();
 indices.forEach((label,i)=>{
  const row=$('output').insertRow();
  row.insertCell().textContent=label;
  row.insertCell().textContent=now?fmt.format(now.values[i]):'—';
  const cell=row.insertCell();
  if(!now||!old){cell.textContent='—';return}
  const delta=Number((now.values[i]-old.values[i]).toFixed(3));
  cell.textContent=(delta>0?'+':'')+fmt.format(delta);
  cell.className=delta>0?'up':delta<0?'down':'';
 });
 if($('optimizer').open)plans(error?null:a);
 if(!error&&changed)try{localStorage.setItem(key,JSON.stringify([a,ref]))}catch{}
}
$('query').oninput=()=>{options($('query').value,$('mon').value);update()};
$('query').onkeydown=e=>{if(e.key==='Enter'&&$('mon').value)$('mon').focus()};
for(const id of ['mon',...fields])$(id).oninput=()=>update();
$('clear').onclick=()=>{labels.forEach((_,i)=>$('ev'+i).value=0);update()};
$('pin').onclick=()=>{ref=read();update()};
$('unpin').onclick=()=>{ref=null;update()};
$('reset').onclick=()=>{apply(initial,null);update()};
$('share').onclick=async()=>{
 const url=location.href.split('#')[0]+'#v1='+encodeURIComponent(JSON.stringify([read(),ref]));
 try{await navigator.clipboard.writeText(url);$('notice').textContent='共有URLをコピーしました。'}
 catch{window.prompt('このURLをコピーしてください',url)}
};
function load(){
 const shared=location.hash.startsWith('#v1=');
 try{
  const pair=JSON.parse(shared?decodeURIComponent(location.hash.slice(4)):localStorage.getItem(key));
  if(pair&&valid(pair[0])&&(pair[1]===null||valid(pair[1])))return apply(...pair);
 }catch{}
 apply(initial,null);
 if(shared)$('notice').textContent='共有条件を読み込めなかったため、初期設定を表示しています。';
}
window.addEventListener('hashchange',load);
load();
