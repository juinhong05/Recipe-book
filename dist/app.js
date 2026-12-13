import {recipes, ingredients, filterRecipes, matchRecipe, totalTime} from './recipes.js';
import {mountVideo, destroyVideo} from './video.js';

const $ = selector => document.querySelector(selector);
const book = $('#book'), panel = $('#panel'), body = $('#panel-body');
const mobile = matchMedia('(max-width: 760px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths = {
  book:'M12 6Q7 2 1 5v15q6-3 11 0 5-3 11 0V5q-6-3-11 1v14M3 4v14q4-2 9 2 5-4 9-2V4M15 15l4-7m-2 4q-2-1-1-3 2 1 1 3m0 0q2-2 3-1-1 2-3 1',
  search:'M17 10A7.5 7.5 0 1 1 2 10a7.5 7.5 0 1 1 15 0ZM15 15l7 7',
  bookmark:'M5 3h14v19l-7-5-7 5Z',
  sliders:'M2 6h4m4 0h12M2 18h12m4 0h4M10 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm9 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  back:'M15 4l-8 8 8 8',next:'M9 4l8 8-8 8',close:'M5 5l14 14M5 19 19 5',
  prep:'M2 20 10 12 20 2q2 5-1 8l-6 6-3-3-6 9Z',
  cook:'M4 10h16v8q0 3-3 3H7q-3 0-3-3ZM1 12h3m16 0h3M2 8h20M4 8q1-5 8-5t8 5M10 3V1h4v2',
  fire:'M11 2q2 4-2 8l-2 2-1-4Q0 18 9 21q-3-4 2-7l2-3q4 6 2 10 10-4 3-15l-1 4Q16 5 11 2Z',
  protein:'M3 17Q2 12 6 5L9 2l4 1v3l-4 1-1 6q3-3 6-1 5-4 8 2 1 5-5 7H9q-5 0-6-4ZM13 14q1-2 4-2',
  play:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM10 8l6 4-6 4Z',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10v.5'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));

function read(name, allowed) {
  try {
    const a = JSON.parse(localStorage.getItem('pp-'+name));
    if (Array.isArray(a)) return a.filter(x=>!allowed || allowed.includes(x));
  } catch {}
  return [];
}
function persist(key, list) {
  try { localStorage.setItem('pp-'+key, JSON.stringify(list)); }
  catch { toast('Changes will only last for this visit.'); }
}
let timer;
function toast(message) {
  $('#toast').textContent=message;
  $('#toast').hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>$('#toast').hidden=true,2000);
}
const saved = new Set(read('saved'));
const equipment = [...new Set(recipes.flatMap(r=>r.equipment))];
const defaults = () => ({pantry:[],equipment:[],time:9999,calories:9999,onlyHave:false,sort:'relevant',query:'',category:'All recipes',savedOnly:false});
const kitchen={pantry:read('pantry',ingredients),equipment:read('equipment',equipment)};
let filters={...defaults(),...kitchen};
const featured=['52963','52821','52773','53367','52855','52960','52871','53240'];
const order = id => featured.indexOf(id.slice(7))<0 ? featured.length : featured.indexOf(id.slice(7));
const catalogue=[...recipes].sort((a,b)=>order(a.id)-order(b.id));
const results = f => filterRecipes(f.savedOnly ? catalogue.filter(r=>saved.has(r.id)) : catalogue,f);
let list=results(filters), page=0, draft;
if (!list.length) {filters=defaults();list=catalogue;}
const progress = new Map();
const current = () => list[page];
const folio = n => String(n).padStart(2,'0');
const captions = {
  52963:'A one-pan favourite',52821:'A little heat, a lot of lime',52773:'Sweet, salty & golden',
  53367:'A second life for rice',52855:'Slow mornings, quick pancakes',52960:'Fresh from the pan',
  52871:'Noodles for two',53240:'A little extra crunch'
};
function caption(r) {
  return captions[r.id.slice(7)] || (!r.cook?'No cooking required':r.wait?'Worth the wait':
    totalTime(r)<=20?'Ready in a few minutes':r.servings>=4?'Made for sharing':
    r.category==='Vegetarian'?'From the vegetable patch':r.equipment.includes('Oven')?'Warm from the oven':'From the home kitchen');
}
const fact = (name,label,value)=>`<div>${icon(name)}<dt>${label}</dt><dd>${value}</dd></div>`;
function content(r, method=false) {
  const state=progress.get(r.id);
  if (method) return `<p class="equipment">${esc(r.equipment.join(' + ')||'No cooking equipment needed')} · ${totalTime(r)} min total${r.wait?' including '+r.wait+' min resting':''}</p>
    <ol>${r.steps.map(([title,text],i)=>`<li><label><input type="checkbox" data-step="${i}" ${state?.steps.has(i)?'checked':''}><span><b>${i+1}. ${esc(title)}</b>${esc(text)}</span></label></li>`).join('')}</ol>`;
  return r.ingredients.map(([key,,amount,name],i)=>{
    const label=name||key;
    return `<label class="ingredient"><input data-item="${i}" type="checkbox" ${state?.items.has(i)?'checked':''}>
      <span>${esc(label[0].toUpperCase()+label.slice(1))}${filters.pantry.includes(key)?'<small>In your kitchen</small>':''}</span>
      <i></i><span>${esc(amount)}</span></label>`;
  }).join('');
}

function spread(index) {
  const r=list[index], marked=saved.has(r.id);
  const size=r.title.length>32?'long':r.title.length>20?'medium':r.title.length>13?'short':'';
  return `<section class="leaf left">
    <div class="photo"><img draggable="false" src="${esc(r.image)}" alt="${esc(r.title)}" ${r.id==='mealdb-52963'?'class="skillet"':''}></div>
    <div class="caption"><img draggable="false" src="./assets/sprig.svg" alt=""><span>${caption(r)}</span></div>
    <span class="folio">${folio(2*index+1)}</span>
  </section>
  <section class="leaf right">
    <button class="ribbon" aria-label="${marked?'Unsave':'Save'} ${esc(r.title)}" aria-pressed="${marked}" data-save>${icon('bookmark')}</button>
    <div class="heading"><h1 class="${size}">${esc(r.title)}</h1>
    <p>${esc(r.area)}<i>·</i>${r.easy?'Easy':'More involved'}<i>·</i>Serves ${r.servings}</p></div>
    <dl aria-label="Preparation and nutrition per serving">${fact('prep','Prep',r.prep+' min')}${fact('cook','Cook',r.cook+' min')}${fact('fire','Calories',r.kcal+' kcal')}${fact('protein','Protein',r.protein+' g')}</dl>
    ${r.wait?`<p class="wait">+${r.wait} min ${esc(r.waitLabel.toLowerCase())} · ${totalTime(r)} min total</p>`:''}
    <div class="tabs"><button data-tab="items" aria-pressed="true">Ingredients</button>
    <button data-tab="steps" aria-pressed="false">Method</button>
    <button data-video>${icon('play')}<span>Watch video</span></button></div>
    <div class="reading" tabindex="0" aria-label="Ingredients">${content(r)}</div>
    <div class="folio">${folio(2*index+2)}</div>
    <button class="notes" data-notes aria-label="Recipe notes, nutrition and sources" title="Recipe notes, nutrition and sources">${icon('info')}</button>
  </section>`;
}
function updateNavigation() {
  const r=current();
  $('#position').textContent=(page+1)+' / '+list.length;
  $('#index-name').textContent=filters.savedOnly?'Saved recipes':list.length===recipes.length?'Recipe index':'Matching recipes';
  $('#announcement').textContent=`${r.title}, recipe ${page+1} of ${list.length}`;
  document.querySelectorAll('[data-turn]').forEach(b=>b.disabled=list.length<2);
  $('#kitchen').classList.toggle('active',!!(filters.pantry.length||filters.equipment.length||filters.time<9999||filters.calories<9999||filters.onlyHave));
  $('#saved').classList.toggle('active',filters.savedOnly);
  for (const d of [1,-1]) new Image().src=list[(page+d+list.length)%list.length].image;
}
function showPage() {
  book.innerHTML=spread(page);
  updateNavigation();
}
function checkProgress(input) {
  const id=current().id;
  if (!progress.has(id)) progress.set(id,{steps:new Set(),items:new Set()});
  const set=progress.get(id)[input.hasAttribute('data-step')?'steps':'items'];
  const key=Number(input.dataset.step??input.dataset.item);
  if(input.checked) set.add(key); else set.delete(key);
  if(set.size===current().steps.length && input.hasAttribute('data-step'))toast('All done. Enjoy your meal!');
}

// Both sides of a turning leaf are real pages. The stationary halves change
// underneath it so the next photograph appears on the back of the turning page.
let turn=null, gesture=null;
function beginTurn(target,direction) {
  if(turn||target===page||panel.open) return false;
  const next=document.createElement('div');
  next.innerHTML=spread(target);
  if(reduced.matches) {page=target;showPage();if(mobile.matches)window.scrollTo(0,0);return false;}
  const sheet=document.createElement('div');
  sheet.className='sheet '+(direction>0?'forward':'backward');
  sheet.inert=true;
  const one=mobile.matches;
  const oldNodes=[...book.children], nextNodes=[...next.children];
  const front=document.createElement('div'),back=document.createElement('div');
  front.className='face front';back.className='face back';
  if(one) {
    front.append(...oldNodes);
    back.classList.add('blank');
    book.append(...nextNodes);
  } else {
    const moving=direction>0?1:0;
    front.append(oldNodes[moving]);
    back.append(nextNodes[1-moving]);
    book.append(nextNodes[moving]);
  }
  sheet.append(front,back);
  book.append(sheet);
  turn={target,direction,sheet,oldNodes,nextNodes,amount:0,one};
  drawTurn(0);
  return true;
}
function drawTurn(amount) {
  turn.amount=amount;
  turn.sheet.style.transform='rotateY('+(-turn.direction*amount*180)+'deg)';
  turn.sheet.style.setProperty('--shade',Math.sin(amount*Math.PI)*.34);
}
function finishTurn(commit) {
  const t=turn;
  if(!t)return;
  cancelAnimationFrame(t.frame);
  if(commit)page=t.target;
  book.replaceChildren(...(commit?t.nextNodes:t.oldNodes));
  turn=null;
  updateNavigation();
  if(commit&&mobile.matches)window.scrollTo(0,0);
}
function release(commit) {
  if(!turn)return;
  const start=performance.now(),from=turn.amount,to=commit?1:0;
  const duration=150+Math.abs(to-from)*530;
  function tick(now) {
    const x=Math.min(1,(now-start)/duration);
    drawTurn(from+(to-from)*(.5-.5*Math.cos(Math.PI*x)));
    if(x<1)turn.frame=requestAnimationFrame(tick);
    else finishTurn(commit);
  }
  turn.frame=requestAnimationFrame(tick);
}
function flip(d) {
  if(list.length<2||turn||gesture||panel.open)return;
  if(beginTurn((page+d+list.length)%list.length,d))release(true);
}
mobile.addEventListener('change',()=>{gesture=null;finishTurn(false);});
window.addEventListener('keydown',e=>{
  if(panel.open||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();flip(e.key==='ArrowRight'?1:-1);}
});
book.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||turn||list.length<2||e.target.closest('button,input,a'))return;
  gesture={x:e.clientX,y:e.clientY,id:e.pointerId};
});
book.addEventListener('pointermove',e=>{
  const g=gesture;
  if(!g||e.pointerId!==g.id)return;
  const dx=g.x-e.clientX,dy=g.y-e.clientY;
  if(!g.dir){
    if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){gesture=null;return;}
    if(Math.abs(dx)<12||Math.abs(dx)<Math.abs(dy)*1.4)return;
    g.dir=Math.sign(dx);
    book.setPointerCapture(g.id);
    if(!reduced.matches)beginTurn((page+list.length+g.dir)%list.length,g.dir);
  }
  g.distance=dx*g.dir;
  if(turn)drawTurn(Math.min(.99,Math.max(0,g.distance/(book.clientWidth*.8))));
});
function endGesture(e) {
  if(!gesture||gesture.id!==e.pointerId)return;
  const g=gesture;gesture=null;
  if(!g.dir)return;
  const commit=e.type==='pointerup'&&g.distance>Math.min(72,book.clientWidth*.12);
  if(turn)release(commit);
  else if(commit)flip(g.dir);
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])book.addEventListener(type,endGesture);
book.addEventListener('pointerleave',()=>{if(!gesture?.dir)gesture=null;});
book.addEventListener('change',e=>{if(e.target.matches('[type=checkbox]'))checkProgress(e.target);});

function openPanel(title,markup,kind='') {
  if(turn)finishTurn(true);
  $('#panel-title').textContent=title;
  panel.className=kind;
  body.innerHTML=markup;
  if(!panel.open)panel.showModal();
  body.scrollTop=0;
  panel.scrollTop=0;
}
panel.addEventListener('close',()=>{destroyVideo();body.replaceChildren();});
panel.addEventListener('click',e=>{if(e.target===panel) {
  const r=panel.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
}});
function showVideo(r) {
  openPanel(r.title,`<div id="video-mount"><button class="video-poster" aria-label="Play tutorial" data-play>
    <img src="${esc(r.image)}" alt="">${icon('play')}</button></div>
    <p id="video-status" role="status">Press play to watch here.</p><button class="solid" data-play id="retry-video" hidden>Try again</button><p>${esc(r.videoNote)}</p>`,'video');
}
function showNotes(r) {
  openPanel('Recipe notes',`<h3>${esc(r.title)}</h3><p>Makes ${r.servings} ${r.servings===1?'serving':'servings'}. Ingredient quantities are for the whole recipe.</p>
    <p>${esc(r.equipment.join(' + ')||'No cooking equipment needed')} · ${totalTime(r)} min total</p>
    <p>${esc(r.timingNote)}</p><h3>Nutrition per serving</h3>
    <p>${r.kcal} kcal · ${r.protein} g protein</p><p>${esc(r.nutritionNote)}</p>
    ${(r.reviewNotes||[]).map(note=>`<p>${esc(note)}</p>`).join('')}
    <h3>Sources</h3><p><a href="${esc(r.photoSource)}" target="_blank" rel="noopener">Recipe and photograph · ${esc(r.photoCredit)}</a></p>
    ${r.originalSource?`<p><a href="${esc(r.originalSource)}" target="_blank" rel="noopener">Original recipe</a></p>`:''}
    <p><a href="${esc(r.nutritionSource)}" target="_blank" rel="noopener">Nutrition reference</a></p>`);
}
function save() {
  const r=current(),was=saved.has(r.id);
  if(was)saved.delete(r.id);else saved.add(r.id);
  persist('saved',[...saved]);
  const ribbon=book.querySelector('.ribbon');
  ribbon.setAttribute('aria-pressed',String(!was));
  ribbon.setAttribute('aria-label',(was?'Save ':'Unsave ')+r.title);
  if(filters.savedOnly&&was) {
    list=results(filters);
    if(!list.length){filters=defaults();list=catalogue;page=list.indexOf(r);}
    else page=Math.min(page,list.length-1);
    showPage();
  }
  toast(was?'Removed from saved recipes':'Recipe saved');
}
function apply(id) {
  // An exact search jumps to a spread without trapping the reader on one page.
  if(draft.query.trim()&&results(draft).length===1)draft.query='';
  const matches=results(draft);
  const index=matches.findIndex(r=>r.id===id);
  if(index<0)return;
  const same=list.length===matches.length&&list.every((r,i)=>r===matches[i]);
  filters=draft;list=matches;
  panel.close();
  if(same&&page!==index){
    if(beginTurn(index,index>page?1:-1))release(true);
  } else {
    page=index;showPage();
    if(mobile.matches)window.scrollTo(0,0);
  }
}
function select(name,label,options) {
  return `<label>${label}<select name="${name}">${options.map(([v,t])=>`<option value="${v}" ${String(draft[name])===String(v)?'selected':''}>${t}</option>`).join('')}</select></label>`;
}
function showIndex(mode) {
  if(mode==='saved')draft={...defaults(),savedOnly:true};
  else if(mode==='search')draft=defaults();
  else if(mode!=='draft')draft=structuredClone(filters);
  const categories=['All recipes','Easy meals','Asian','Quick & easy','Vegetarian','High protein','With video'];
  openPanel(draft.savedOnly?'Saved recipes':'Recipe index',`
    <div class="find"><label class="field">${icon('search')}<input type="search" id="query" aria-label="Search recipes or ingredients" placeholder="Search recipes or ingredients" value="${esc(draft.query)}"></label>
    <div class="choices">${select('category','Collection',categories.map(c=>[c,c]))}
    ${select('sort','Sort by',[['relevant','Most relevant'],['time','Quickest first'],['calories','Lowest calories']])}</div>
    <div class="index-actions"><span role="status" id="count"></span><button data-pane="kitchen">My kitchen</button><button data-pane="clear">All recipes</button></div></div>
    <div id="results"></div>`,'index');
  renderResults();
  if(mode==='search')$('#query').focus();
}
function renderResults() {
  const rows=results(draft);
  body.scrollTop=0;
  $('#count').textContent=rows.length+' recipe'+(rows.length===1?'':'s');
  $('#results').innerHTML=rows.map((r,i)=>{
    const m=matchRecipe(r,draft.pantry);
    return `<button class="entry" data-open="${r.id}">
    <img loading="lazy" src="${esc(r.image)}" alt=""><span>${esc(r.title)}
    <small>${totalTime(r)} min · ${r.kcal} kcal · ${r.protein} g protein${draft.pantry.length?' · '+m.have+'/'+m.total+' in your kitchen':''}</small></span><i></i><b>${folio(i+1)}</b></button>`;
  }).join('')||`<p class="empty">${draft.savedOnly&&!catalogue.some(r=>saved.has(r.id))?'Use the ribbon at the top of a recipe to save it here.':'No matches. Try another ingredient or clear your filters.'}</p>`;
}
function chips(list,group) {
  return list.map(x=>`<button data-group="${group}" data-value="${esc(x)}" aria-pressed="${draft[group].includes(x)}">${esc(x)}${draft[group].includes(x)?' ×':' +'}</button>`).join('');
}
function showKitchen() {
  openPanel('My kitchen',`
    <h3>What do you have?</h3><div id="selected" class="chips"></div>
    <label class="field">${icon('search')}<input type="search" id="ingredient" placeholder="Add an ingredient" aria-label="Add an ingredient"></label>
    <div id="suggestions" class="chips"></div>
    <label class="only"><input type="checkbox" name="onlyHave" ${draft.onlyHave?'checked':''}>Only recipes I can make now</label>
    <small>Salt, pepper, water and cooking oil are pantry basics.</small>
    <h3>Equipment</h3><div class="chips" id="equipment">${chips(equipment,'equipment')}</div>
    <small>Leave this blank to include all equipment.</small>
    <div class="choices">${select('time','Total time',[[9999,'Any time'],...[15,30,45,60].map(t=>[t,'Up to '+t+' min'])])}
    ${select('calories','Calories per serving',[[9999,'Any amount'],...[350,450,550,650].map(c=>[c,'Up to '+c+' kcal'])])}</div>
    <div class="kitchen-actions"><button data-pane="reset">Reset</button><button class="solid" data-pane="results"></button></div>`,'kitchen');
  kitchenCount();suggest();
}
function kitchenCount() {
  const n=results(draft).length;
  $('[data-pane="results"]').textContent='View '+n+(n===1?' recipe':' recipes');
}
function suggest() {
  const q=$('#ingredient').value.trim().toLowerCase();
  const popular=['Chicken','Eggs','Rice','Pasta','Tomato','Garlic','Spinach','Tofu','Salmon','Chickpeas'];
  $('#selected').innerHTML=chips(draft.pantry,'pantry');
  $('#suggestions').innerHTML=chips((q?ingredients:popular).filter(x=>!draft.pantry.includes(x)&&x.toLowerCase().includes(q)).slice(0,12),'pantry')||(q?'<small>No more matching ingredients</small>':'');
}
panel.addEventListener('input',e=>{
  if(e.target.id==='query'){draft.query=e.target.value;renderResults();}
  if(e.target.id==='ingredient')suggest();
});
panel.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.id==='ingredient'&&e.target.value.trim())$('#suggestions button')?.click();
  if(e.key==='Enter'&&e.target.id==='query')$('#results button')?.click();
});
panel.addEventListener('change',e=>{
  if(!e.target.name)return;
  draft[e.target.name]=e.target.type==='checkbox'?e.target.checked:e.target.value;
  if(panel.className==='index')renderResults();else kitchenCount();
});

document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b)return;
  const d=b.dataset;
  if(d.turn){flip(Number(d.turn));return;}
  if(turn)return;
  if(b.id==='search'||b.id==='index'||b.id==='saved')showIndex(b.id);
  if(b.id==='kitchen'){draft=structuredClone({...filters,...kitchen});showKitchen();}
  if(d.close!==undefined)panel.close();
  if(d.open)apply(d.open);
  if(d.save!==undefined)save();
  if(d.video!==undefined)showVideo(current());
  if(d.play!==undefined)mountVideo(current().videoId,current().title);
  if(d.notes!==undefined)showNotes(current());
  if(d.tab){
    book.querySelectorAll('[data-tab]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
    const area=book.querySelector('.reading');
    area.innerHTML=content(current(),d.tab==='steps');
    area.setAttribute('aria-label',b.textContent);
    area.scrollTop=0;
  }
  if(d.group){
    const a=draft[d.group],i=a.indexOf(d.value);
    if(i===-1)a.push(d.value);else a.splice(i,1);
    if(d.group==='pantry'){$('#ingredient').value='';suggest();}
    else $('#equipment').innerHTML=chips(equipment,'equipment');
    kitchenCount();
  }
  if(d.pane==='clear'){draft=defaults();showIndex('draft');}
  if(d.pane==='reset'){draft=defaults();showKitchen();}
  if(d.pane==='kitchen'){Object.assign(draft,structuredClone(kitchen));showKitchen();}
  if(d.pane==='results'){
    for(const key of ['pantry','equipment']){
      kitchen[key]=[...draft[key]];
      persist(key,kitchen[key]);
    }
    showIndex('draft');
  }
});
showPage();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
