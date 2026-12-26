'use strict';
// The Button Garden. Original offline toy. No dependencies or network access.
(() => {
  const STORAGE_KEY = 'puter-button-garden-v1';
  const seeds = ['silver','pink','pearl'];
  const species = {
    moon: ['Thimblemoon','The moon has started keeping a garden in its pocket.'],
    blush: ['Blushbell','It rings only when no one is listening.'],
    daisy: ['Pearl Daisy','A daisy made from the spare buttons of winter.'],
    rose: ['Roselight','It glows with the confidence of a tiny parade.'],
    snow: ['Button Snow','The forecast called for one flower, and was correct.'],
    cloud: ['Candy Cloud','A cloud that has mistaken the soil for the sky.'],
    parade: ['The Petal Parade','Three colors agreed to disagree beautifully.']
  };
  const colors = { black:'#000000', pink:'#FF1493', light:'#FFB6D9', white:'#FFFFFF', silver:'#C0C0C0', gray:'#5E5E5E', dark:'#111111' };
  const $ = id => document.getElementById(id);
  const validPlot = p => p && seeds.includes(p.kind) && Number.isInteger(p.age) && p.age>=0 && p.age<=3 && (p.flowerId===null || Object.hasOwn(species,p.flowerId));
  const blank = () => ({ day:0, picked:0, seed:'silver', plots:Array(25).fill(null), found:[], lastPlant:null });
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!raw || !Array.isArray(raw.plots) || raw.plots.length!==25 || raw.plots.some(p=>p!==null&&!validPlot(p))) return blank();
      return { day:Math.max(0,Math.min(100000,Number(raw.day)||0)), picked:Math.max(0,Math.min(100000,Number(raw.picked)||0)), seed:seeds.includes(raw.seed)?raw.seed:'silver', plots:raw.plots, found:Array.isArray(raw.found)?raw.found.filter(x=>Object.hasOwn(species,x)):[], lastPlant:null };
    } catch { return blank(); }
  }
  let state = load();
  function save() { try { localStorage.setItem(STORAGE_KEY,JSON.stringify(state)); } catch { /* still playable without storage */ } }
  function message(s) { $('message').textContent=s; }
  const neighbors = i => [i%5>0?i-1:-1, i%5<4?i+1:-1, i>=5?i-5:-1, i<20?i+5:-1].filter(x=>x>=0);
  function flowerFor(i, plots) {
    const p=plots[i]; const nearby = new Set([p.kind,...neighbors(i).map(n=>plots[n]?.kind).filter(Boolean)]);
    if (nearby.size===3) return 'parade';
    if (nearby.has('silver') && nearby.has('pink')) return 'rose';
    if (nearby.has('silver') && nearby.has('pearl')) return 'snow';
    if (nearby.has('pink') && nearby.has('pearl')) return 'cloud';
    return {silver:'moon',pink:'blush',pearl:'daisy'}[p.kind];
  }
  function turn() {
    if (!state.plots.some(Boolean)) { message('The key turned. Nothing grew. The soil is pretending it did not notice.'); return; }
    const snapshot=state.plots.map(p=>p?{...p}:null);
    let blooms=0;
    state.plots=state.plots.map((p,i)=>{
      if (!p || p.age===3) return p;
      const age=p.age+1;
      if (age===3) { blooms++; return {...p,age,flowerId:flowerFor(i,snapshot)}; }
      return {...p,age};
    });
    state.day++; state.lastPlant=null;
    message(blooms ? `${blooms} ${blooms===1?'flower has':'flowers have'} opened. Tap a bloom to pick it.` : `Day ${state.day}. Something small is happening under the dirt.`);
    save(); render();
  }
  function plotClick(i) {
    const p=state.plots[i];
    if (!p) {
      state.plots[i]={kind:state.seed,age:0,flowerId:null}; state.lastPlant={i,day:state.day};
      message(`Planted a ${state.seed} button. It looks quite certain about its future.`);
    } else if (p.age===3) {
      const id=p.flowerId || flowerFor(i,state.plots);
      const [name,note]=species[id];
      state.found=Array.from(new Set([...state.found,id])); state.picked++;
      state.plots[i]=null; state.lastPlant=null;
      message(`Picked ${name}. ${note}`);
    } else {
      message(`Still growing: ${['just planted','a brave little sprout','a very serious bud'][p.age]}.`);
    }
    save(); render();
  }
  function pixel(ctx,x,y,w,h,color) { ctx.fillStyle=color; ctx.fillRect(x,y,w,h); }
  function drawPlant(ctx,p,scale=1) {
    ctx.save(); ctx.scale(scale,scale);
    if (!p) {
      pixel(ctx,21,30,6,2,colors.gray); pixel(ctx,25,26,2,2,colors.gray);
      pixel(ctx,12,35,3,2,colors.gray); pixel(ctx,32,13,2,2,colors.gray);
      ctx.restore(); return;
    }
    const c={silver:colors.silver,pink:colors.pink,pearl:colors.white}[p.kind];
    if (p.age===0) { pixel(ctx,20,29,8,6,c); pixel(ctx,22,31,2,2,colors.dark); pixel(ctx,26,31,2,2,colors.dark); }
    if (p.age>=1) {
      pixel(ctx,23,21,3,20,colors.silver);
      pixel(ctx,16,29,8,3,colors.gray); pixel(ctx,27,25,8,3,colors.gray);
      pixel(ctx,17,26,4,3,colors.silver); pixel(ctx,30,22,4,3,colors.silver);
    }
    if (p.age===2) { pixel(ctx,19,16,11,10,c); pixel(ctx,22,13,5,4,colors.light); }
    if (p.age===3) {
      const id=p.flowerId || 'moon';
      const petals=id==='parade'?[colors.pink,colors.white,colors.silver,colors.light]:
        id==='rose'?[colors.pink,colors.silver,colors.light,colors.pink]:
        id==='snow'?[colors.white,colors.silver,colors.white,colors.silver]:
        id==='cloud'?[colors.white,colors.pink,colors.light,colors.white]:[c,c,colors.light,c];
      pixel(ctx,18,7,12,9,petals[0]); pixel(ctx,8,16,12,9,petals[1]);
      pixel(ctx,28,16,12,9,petals[2]); pixel(ctx,18,25,12,9,petals[3]);
      pixel(ctx,16,14,16,13,c); pixel(ctx,20,17,8,7,colors.dark);
      pixel(ctx,22,18,2,2,colors.white); pixel(ctx,26,21,2,2,colors.white);
      pixel(ctx,23,24,3,13,colors.silver);
    }
    ctx.restore();
  }
  function drawIcon(canvas,p) { const ctx=canvas.getContext('2d'); ctx.clearRect(0,0,48,48); ctx.imageSmoothingEnabled=false; drawPlant(ctx,p); }
  function render() {
    const currentFocus = document.activeElement;
    const focusedPlot = currentFocus?.classList?.contains('plot') ? Array.from($('garden').children).indexOf(currentFocus) : -1;
    document.querySelectorAll('[data-seed]').forEach(b=>{
      const selected=b.dataset.seed===state.seed;
      b.classList.toggle('selected',selected); b.setAttribute('aria-pressed',String(selected));
    });
    $('day').textContent=state.day; $('picked').textContent=state.picked;
    $('undo').disabled=!(state.lastPlant && state.plots[state.lastPlant.i] && state.lastPlant.day===state.day);
    $('growing').textContent=`${state.plots.filter(Boolean).length} planted`;
    $('progress').textContent=`${state.found.length} / 7 discovered`;
    const garden=$('garden'); garden.replaceChildren();
    state.plots.forEach((p,i)=>{
      const button=document.createElement('button'); button.type='button'; button.className='plot'+(p?.age===3?' bloom':'');
      const status=!p?'empty':p.age===3?species[p.flowerId||'moon'][0]:`${p.kind} button, ${['seed','sprout','bud'][p.age]}`;
      button.setAttribute('aria-label',`Row ${Math.floor(i/5)+1}, column ${i%5+1}: ${status}`);
      button.title=status;
      const canvas=document.createElement('canvas'); canvas.width=48; canvas.height=48; canvas.setAttribute('aria-hidden','true');
      drawIcon(canvas,p); button.append(canvas); button.addEventListener('click',()=>plotClick(i)); garden.append(button);
    });
    if (focusedPlot >= 0) garden.children[focusedPlot]?.focus({preventScroll:true});
    const guide=$('collection'); guide.replaceChildren();
    for (const [id,[name]] of Object.entries(species)) {
      const found=state.found.includes(id); const li=document.createElement('li'); li.className=found?'found':'';
      const swatch=document.createElement('span'); swatch.className='swatch'; swatch.setAttribute('aria-hidden','true');
      const label=document.createElement('span'); label.textContent=found?name:'Undiscovered';
      li.append(swatch,label); guide.append(li);
    }
  }
  function exportPostcard() {
    const c=document.createElement('canvas'); c.width=720; c.height=820;
    const ctx=c.getContext('2d'); ctx.fillStyle=colors.black; ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle=colors.white; ctx.font='bold 36px monospace'; ctx.fillText('THE BUTTON GARDEN',44,65);
    ctx.fillStyle=colors.light; ctx.font='18px monospace'; ctx.fillText(`DAY ${state.day}  /  FLOWERS PICKED ${state.picked}`,44,100);
    const cell=114, gap=7, startX=46, startY=135;
    state.plots.forEach((p,i)=>{
      const x=startX+(i%5)*(cell+gap), y=startY+Math.floor(i/5)*(cell+gap);
      ctx.fillStyle=(i%2===0)?colors.dark:'#1A1A1A'; ctx.fillRect(x,y,cell,cell);
      ctx.save(); ctx.translate(x+9,y+9); drawPlant(ctx,p,2); ctx.restore();
    });
    ctx.fillStyle=colors.pink; ctx.font='18px monospace'; ctx.fillText(`${state.found.length} of 7 impossible flowers discovered`,44,775);
    ctx.fillStyle=colors.silver; ctx.font='12px monospace'; ctx.fillText('A tiny offline toy • Puter’s Playtime',44,798);
    const a=document.createElement('a'); a.href=c.toDataURL('image/png'); a.download='button-garden-postcard.png'; document.body.append(a); a.click(); a.remove();
    message('A postcard of the garden has been made.');
  }
  document.querySelectorAll('[data-seed]').forEach(b=>b.addEventListener('click',()=>{
    state.seed=b.dataset.seed; save(); render(); message(`Selected ${state.seed} buttons.`);
  }));
  $('turn').addEventListener('click',turn);
  $('undo').addEventListener('click',()=>{
    const last=state.lastPlant; if (!last || last.day!==state.day || !state.plots[last.i]) return;
    state.plots[last.i]=null; state.lastPlant=null; save(); render(); message('The button is back in the tin.');
  });
  $('postcard').addEventListener('click',exportPostcard);
  $('clear').addEventListener('click',()=>{
    if (!window.confirm('Start a new garden? This clears the planted patches and field guide.')) return;
    state=blank(); save(); render(); message('A fresh garden. The soil has forgiven everything.');
  });
  render();
})();
