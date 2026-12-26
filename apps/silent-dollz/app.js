import {blankProject,copy,createRandom,defaultPlacement,centeredPosition,findAsset,visibleBox,growCanvas,validateProject,ORDER,LABELS} from './core.mjs';
import {createZip,readZip} from './zip.mjs';
import {saveProject,getProject,getProjects,deleteProject} from './storage.mjs';

const $=id=>document.getElementById(id);
const canvas=$('scene'),ctx=canvas.getContext('2d',{alpha:true});ctx.imageSmoothingEnabled=false;
let catalog=[],byId=new Map(),project=blankProject(),category='heads',tab='wardrobe';
let pendingId=null,selectedId=null,mode='browse',grid=false,history=[],future=[],pointer=null,renderVersion=0,toastTimer=0;
const imagePromises=new Map();

function toast(message){const el=$('toast');el.textContent=message;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3700);}
function on(id,event,fn){$(id).addEventListener(event,fn);}
function layer(id=selectedId){return project.layers.find(l=>l.id===id)||null;}
function asset(id){return byId.get(id);}
function cloneProject(){return copy(project);}
function commit(change,{selected=selectedId,hint=null}={}){
  const before=cloneProject();change(project);project.updated=new Date().toISOString();
  history.push(before);if(history.length>90)history.shift();future.length=0;
  selectedId=selected; updateState(hint);
}
function updateState(hint){
  try{localStorage.setItem('silent-dollz-draft-v1',JSON.stringify(project));}catch(e){}
  $('dollTitle').textContent=project.name;$('titleInput').value=project.name;
  $('undoBtn').disabled=!history.length;$('redoBtn').disabled=!future.length;
  updateHint(hint);refreshPanels();render();
}
function updateHint(extra){
 const messages={place:'Tap the canvas to place the selected original part.',move:'Tap to move the selected layer, or drag and nudge it.',browse:'Choose a part, or select an existing layer to move it.'};
 $('toolHint').textContent=extra||messages[mode];
}
function switchTab(next){tab=next;document.querySelectorAll('.tabContent').forEach(n=>n.hidden=n.dataset.tab!==next);
 document.querySelectorAll('[data-tab].navButton').forEach(n=>{let a=n.dataset.tab===next;n.classList.toggle('active',a);if(a)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});
 refreshPanels();}
function makeButton(label,classes,cb){const el=document.createElement('button');el.textContent=label;el.className=classes||'';el.addEventListener('click',cb);return el;}
function imageUrl(item){return item?.imageData||asset(item?.assetId||item?.id)?.image||item?.image||null;}
async function loadImage(item){const url=imageUrl(item);if(!url)throw new Error('Missing image source');if(imagePromises.has(url))return imagePromises.get(url);
 const promise=new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Unable to load sprite '+url.slice(0,100)));im.src=url;});
 imagePromises.set(url,promise);return promise;
}
async function drawLayers(target,p,drawExtras=false){
 const seq=++renderVersion;
 const visible=p.layers.filter(l=>l.visible!==false);
 const images=await Promise.all(visible.map(async l=>{try{return await loadImage(l);}catch{return null;}}));
 if(target===ctx && seq!==renderVersion)return;
 const cv=target.canvas;cv.width=p.width;cv.height=p.height;target.imageSmoothingEnabled=false;target.clearRect(0,0,cv.width,cv.height);
 for(let i=0;i<visible.length;i++){
  const l=visible[i],img=images[i];if(!img)continue;
  target.drawImage(img,Math.round(l.x),Math.round(l.y),Math.round(img.naturalWidth*l.scale),Math.round(img.naturalHeight*l.scale));
 }
 if(drawExtras){
  if(grid){target.save();target.strokeStyle='#ff149328';target.lineWidth=1;target.beginPath();for(let x=0;x<cv.width;x+=16){target.moveTo(x+.5,0);target.lineTo(x+.5,cv.height);}for(let y=0;y<cv.height;y+=16){target.moveTo(0,y+.5);target.lineTo(cv.width,y+.5);}target.stroke();target.restore();}
  if(selectedId&&selectedId===layer()?.id){const l=layer(),info=asset(l.assetId),img=await loadImage(l);const b=info?.bounds||[0,0,img.naturalWidth,img.naturalHeight];target.save();target.strokeStyle='#ff1493';target.lineWidth=1;target.setLineDash([3,2]);target.strokeRect(Math.round(l.x+b[0]*l.scale)-.5,Math.round(l.y+b[1]*l.scale)-.5,Math.max(1,Math.round((b[2]-b[0])*l.scale)+1),Math.max(1,Math.round((b[3]-b[1])*l.scale)+1));target.restore();}
 }
}
async function render(){const frame=$('canvasFrame');frame.style.aspectRatio=`${project.width}/${project.height}`;try{await drawLayers(ctx,project,true);}catch(e){toast('Render error: '+e.message);}}
function refreshPanels(){
 $('itemCount').textContent=catalog.length.toLocaleString();$('layerCount').textContent=project.layers.length;
 if(tab==='wardrobe'){refreshCategories();refreshAssetGrid();}
 if(tab==='layers')refreshLayers();
 if(tab==='saved')refreshSaved();
}
function refreshCategories(){const out=$('categoryTabs');out.replaceChildren();for(const cat of ORDER){
 const count=catalog.filter(x=>x.category===cat).length;if(!count)continue;
 const btn=makeButton(`${LABELS[cat]} ${count}`,'categoryBtn'+(cat===category?' active':''),()=>{category=cat;pendingId=null;mode='browse';refreshPanels();updateHint();});
 out.append(btn);
 }}
function refreshAssetGrid(){const q=$('searchInput').value.toLowerCase().trim();const filtered=catalog.filter(a=>a.category===category&&(!q||a.name.toLowerCase().includes(q)));
 $('listCount').textContent=filtered.length+' shown';const out=$('assetGrid');out.replaceChildren();
 // Render a bounded chunk; expanded incrementally on scroll for smooth phone performance.
 let shown=0;const append=()=>{let end=Math.min(filtered.length,shown+70);const fragment=document.createDocumentFragment();for(let i=shown;i<end;i++){
  const a=filtered[i],btn=document.createElement('button');btn.type='button';btn.role='listitem';btn.className='assetItem'+(pendingId===a.id?' active':'');btn.title=`${a.name} — ${a.width}×${a.height} original pixels`;
  btn.setAttribute('aria-label',`Place ${a.name}, ${a.width} by ${a.height} pixels`);
  const img=document.createElement('img');img.src=a.image;img.loading='lazy';img.alt='';
  const label=document.createElement('span');label.textContent=a.name;btn.append(img,label);btn.addEventListener('click',()=>{pendingId=a.id;mode='place';out.querySelectorAll('.assetItem.active').forEach(el=>el.classList.remove('active'));btn.classList.add('active');updateHint();});fragment.append(btn);
 }shown=end;out.append(fragment);};
 append();out.onscroll=()=>{if(out.scrollTop+out.clientHeight>=out.scrollHeight-350&&shown<filtered.length)append();};
}
function refreshLayers(){const out=$('layerList');out.replaceChildren();$('layerEmpty').hidden=project.layers.length>0;
 for(const l of [...project.layers].reverse()){
  const row=document.createElement('div');row.className='layerItem'+(selectedId===l.id?' active':'');
  const im=document.createElement('img');im.className='layerThumb';im.src=imageUrl(l)||'';im.alt='';
  const desc=document.createElement('button');desc.className='layerDesc';desc.style.background='transparent';desc.style.border='0';desc.style.textAlign='left';desc.style.padding='0';
  const strong=document.createElement('strong');strong.textContent=l.name;const small=document.createElement('small');small.textContent=`${LABELS[l.category]||l.category} · (${l.x}, ${l.y}) · ${l.scale}×`;desc.append(strong,small);
  desc.onclick=()=>{selectedId=l.id;pendingId=null;mode='move';refreshLayers();render();updateHint();};
  const visibility=makeButton(l.visible===false?'◌':'◉','layerToggle',()=>commit(p=>{const x=p.layers.find(x=>x.id===l.id);x.visible=x.visible===false;},{selected:l.id}));
  visibility.setAttribute('aria-label',l.visible===false?'Show layer':'Hide layer');row.append(im,desc,visibility);out.append(row);
 }
 const chosen=layer();$('inspector').hidden=!chosen;
 if(chosen){$('selectedName').textContent=chosen.name;$('scaleSlider').value=String(chosen.scale);$('scaleValue').textContent=chosen.scale+'×';}
}
async function refreshSaved(){const node=$('saveList');node.replaceChildren();let saved=[];try{saved=await getProjects();}catch(e){node.textContent='Local storage unavailable in this browser.';return;}
 if(tab!=='saved')return;
 saved.sort((a,b)=>b.updated.localeCompare(a.updated));if(!saved.length){node.className='saveList emptyPane';node.textContent='No dolls saved yet. Save your first experiment here.';return;}node.className='saveList';
 for(const item of saved){const row=document.createElement('div');row.className='savedItem';const info=document.createElement('div');info.className='savedInfo';const title=document.createElement('strong');title.textContent=item.name;const meta=document.createElement('small');meta.textContent=`${item.project.layers.length} layers · ${new Date(item.updated).toLocaleString()}`;info.append(title,meta);
 const actions=document.createElement('div');actions.className='savedActions';actions.append(makeButton('Open','',async()=>{project=copy(item.project);history=[];future=[];selectedId=null;pendingId=null;mode='browse';validateProject(project,catalog);updateState();switchTab('layers');toast('Loaded '+project.name);}),makeButton('Delete','',async()=>{if(!confirm('Delete saved doll "'+item.name+'" from this browser?'))return;await deleteProject(item.id);refreshSaved();}));row.append(info,actions);node.append(row);}
}
function stagePoint(evt){const r=canvas.getBoundingClientRect();return {x:Math.round((evt.clientX-r.left)*project.width/r.width),y:Math.round((evt.clientY-r.top)*project.height/r.height)};}
function placeAt(item,cx,cy){const a=asset(item?.id||item?.assetId);if(!a)return;const p=centeredPosition(a,cx,cy);const l=defaultPlacement(a,project);l.x=p.x;l.y=p.y;
 commit(proj=>proj.layers.push(l),{selected:l.id});pendingId=null;selectedId=l.id;mode='move';switchTab('layers');toast('Placed '+a.name+' · tap canvas to reposition');}
function moveSelectedTo(cx,cy){const l=layer();if(!l)return;const a=asset(l.assetId);const b=a?visibleBox(a):[0,0,30,30];const x=Math.round(cx-(b[0]+b[2])*l.scale/2),y=Math.round(cy-(b[1]+b[3])*l.scale/2);
 if(l.x===x&&l.y===y)return;
 commit(p=>{const t=p.layers.find(x=>x.id===l.id);t.x=x;t.y=y;},{selected:l.id});}
function hitAt(pt){for(const l of [...project.layers].reverse()){
 if(l.visible===false)continue;const a=asset(l.assetId);if(!a)continue;
 const b=visibleBox(a),sx=l.x+b[0]*l.scale,sy=l.y+b[1]*l.scale,ex=l.x+b[2]*l.scale,ey=l.y+b[3]*l.scale;
 if(pt.x>=sx&&pt.x<=ex&&pt.y>=sy&&pt.y<=ey)return l.id;
 }return null;}
canvas.addEventListener('pointerdown',evt=>{if(evt.button&&evt.button!==0)return;evt.preventDefault();const pt=stagePoint(evt);
 pointer={id:evt.pointerId,start:pt,last:pt,original:layer()?{...layer()}:null,moved:false,pending:pendingId,hit:hitAt(pt),before:cloneProject()};
 try{canvas.setPointerCapture(evt.pointerId);}catch{};
});
canvas.addEventListener('pointermove',evt=>{if(!pointer||pointer.id!==evt.pointerId)return;const pt=stagePoint(evt);pointer.last=pt;
 if(Math.abs(pt.x-pointer.start.x)+Math.abs(pt.y-pointer.start.y)<2&&!pointer.moved)return;
 if(pendingId)return;
 const l=layer();if(!l)return;
 if(mode==='move'&&pointer.original&&l.id===pointer.original.id){
  const dx=pt.x-pointer.start.x,dy=pt.y-pointer.start.y;
  l.x=Math.round(pointer.original.x+dx);l.y=Math.round(pointer.original.y+dy);pointer.moved=true;render();
 }
});
canvas.addEventListener('pointerup',evt=>{
 if(!pointer||pointer.id!==evt.pointerId)return;const p=pointer;pointer=null;const pt=stagePoint(evt);
 if(p.pending&&pendingId){placeAt(asset(p.pending),pt.x,pt.y);return;}
 if(p.moved){history.push(p.before);future.length=0;project.updated=new Date().toISOString();updateState();return;}
 if(mode==='move'&&layer()){moveSelectedTo(pt.x,pt.y);return;}
 if(p.hit){selectedId=p.hit;pendingId=null;mode='move';switchTab('layers');updateState();return;}
});
canvas.addEventListener('pointercancel',()=>{pointer=null;render();});
canvas.addEventListener('keydown',evt=>{if(!selectedId)return;const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(moves[evt.key]){evt.preventDefault();nudge(...moves[evt.key]);}});
function nudge(dx,dy){const l=layer();if(!l)return;commit(p=>{const t=p.layers.find(x=>x.id===l.id);t.x+=dx;t.y+=dy;},{selected:l.id});}
function reorder(where){const l=layer();if(!l)return;const i=project.layers.findIndex(x=>x.id===l.id);if(i<0)return;let j=where==='front'?project.layers.length-1:where==='back'?0:where==='up'?i+1:i-1;j=Math.max(0,Math.min(project.layers.length-1,j));if(i===j)return;
 commit(p=>{p.layers.splice(j,0,p.layers.splice(i,1)[0]);},{selected:l.id});}
function randomize(){const next=createRandom(catalog,Math.random,project);commit(p=>{p.layers=next.layers;},{selected:null,hint:'Random composition · tap a part to adjust its fit.'});selectedId=null;pendingId=null;mode='browse';switchTab('layers');toast('New random composition · adjust any mismatched parts');}
function rerollCategory(){const subset=catalog.filter(x=>x.category===category);if(!subset.length)return;const picked=subset[Math.floor(Math.random()*subset.length)];const old=layer(),replace=old&&old.category===category?old:null;
 if(!replace){pendingId=picked.id;mode='place';switchTab('wardrobe');updateHint();toast(picked.name+' selected · tap the canvas to place');return;}
 const oldA=asset(replace.assetId),b=visibleBox(oldA),cx=replace.x+(b[0]+b[2])*replace.scale/2,cy=replace.y+(b[1]+b[3])*replace.scale/2;
 const pt=centeredPosition(picked,cx,cy);
 commit(p=>{const l=p.layers.find(x=>x.id===replace.id);Object.assign(l,{assetId:picked.id,name:picked.name,category:picked.category,sourceUrl:picked.url,sourceSha256:picked.sha256,x:pt.x,y:pt.y,scale:1});},{selected:replace.id});toast('Replaced with '+picked.name+' · check fit');}
function filename(text){return (text||'doll').toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48)||'doll';}
function downloadBlob(blob,file){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=file;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);}
function canvasToBlob(cv){return new Promise((resolve,reject)=>cv.toBlob(b=>b?resolve(b):reject(new Error('PNG export failed')),'image/png'));}
function dataUrl(bytes,type='image/png'){let s='';const chunk=0x6000;for(let i=0;i<bytes.length;i+=chunk)s+=String.fromCharCode(...bytes.subarray(i,i+chunk));return `data:${type};base64,${btoa(s)}`;}
async function exportDoll(){if(!project.layers.length){toast('Place some parts before exporting');return;}
 const btn=$('exportBtn');btn.disabled=true;btn.textContent='Packing…';try{
  const raw=copy(project);validateProject(raw,catalog);
  const exportCanvas=document.createElement('canvas');const out=exportCanvas.getContext('2d',{alpha:true});
  await drawLayers(out,raw,false);const preview=await canvasToBlob(exportCanvas);
  const files=[{name:'composition.png',bytes:new Uint8Array(await preview.arrayBuffer())}];
  const manifest={...raw,format:'silent-assembly-v1',exported:new Date().toISOString(),images:[]};
  for(let i=0;i<raw.layers.length;i++){
   const l=raw.layers[i],src=asset(l.assetId),img=await loadImage(l);
   const isolated=document.createElement('canvas');isolated.width=img.naturalWidth;isolated.height=img.naturalHeight;
   const c=isolated.getContext('2d',{alpha:true});c.imageSmoothingEnabled=false;c.drawImage(img,0,0);
   const bytes=new Uint8Array(await (await canvasToBlob(isolated)).arrayBuffer());
   const path=`layers/${String(i+1).padStart(2,'0')}-${filename(l.name)}.png`;
   files.push({name:path,bytes});manifest.images.push({layerId:l.id,path,originalUrl:src?.url||l.sourceUrl||null,sourceSha256:src?.sha256||l.sourceSha256||null});
  }
  files.push({name:'project.json',bytes:JSON.stringify(manifest,null,2)});
  files.push({name:'README.txt',bytes:'SILENT DOLLZ ASSEMBLY ROOM\n\nThis ZIP is portable. Upload the whole ZIP to ChatGPT so the layers and exact positions can be inspected.\n\ncomposition.png: flattened view\nproject.json: canvas size, layer order, original source, coordinates, and scale\nlayers/: unscaled transparent sprites for every placed layer\n\nSource: historical Blossom Silent Dollmaker GIFs recovered with Scrapebackmachine. Keep source-art circulation personal unless reuse rights are verified.\n'});
  downloadBlob(createZip(files),`${filename(project.name)}-silent-dollz.zip`);toast('Exported ZIP with PNG + original layers + placement recipe');
 }catch(e){console.error(e);toast('Export failed: '+e.message)}finally{btn.disabled=false;btn.textContent='Export ↗';}
}
async function importDoll(f){if(!f)return;try{
 let doc;
 if(f.name.toLowerCase().endsWith('.zip')){const zip=readZip(new Uint8Array(await f.arrayBuffer()));const json=zip.get('project.json');if(!json)throw new Error('Missing project.json');doc=JSON.parse(new TextDecoder().decode(json));
   for(const l of doc.layers||[]){const image=doc.images?.find(x=>x.layerId===l.id);if(image?.path && zip.has(image.path)){
     const content=zip.get(image.path);if(content.length>2_000_000)throw new Error('Layer image exceeds safety limit');
     if(!asset(l.assetId))l.imageData=dataUrl(content);
   }}
 }else{doc=JSON.parse(await f.text());}
 validateProject(doc,catalog);project=copy(doc);delete project.images;history=[];future=[];selectedId=null;pendingId=null;mode='browse';updateState();switchTab('layers');toast('Imported '+project.layers.length+' editable layers');
 }catch(e){console.error(e);toast('Import failed: '+e.message)}finally{$('importFile').value='';}}
async function saveLocal(){try{const preview=canvas.toDataURL('image/png');await saveProject(copy(project),preview);toast('Saved locally: '+project.name);refreshSaved();}catch(e){toast('Local save failed: '+e.message);}}
function setup(){
 on('shuffleBtn','click',randomize);on('navRandom','click',randomize);on('rerollBtn','click',rerollCategory);
 on('undoBtn','click',()=>{if(!history.length)return;future.push(copy(project));project=history.pop();selectedId=null;mode='browse';pendingId=null;updateState();});
 on('redoBtn','click',()=>{if(!future.length)return;history.push(copy(project));project=future.pop();selectedId=null;mode='browse';pendingId=null;updateState();});
 on('clearBtn','click',()=>{if(!project.layers.length)return;if(!confirm('Clear all layers on this canvas? Saved dolls will stay saved.'))return;commit(p=>p.layers=[],{selected:null});selectedId=null;mode='browse';});
 on('growBtn','click',()=>{if(project.width>=960||project.height>=960){toast('Canvas expansion limit reached');return;}commit(p=>Object.assign(p,growCanvas(p,64,64)));toast('Canvas expanded: all layers kept their relative positions');});
 on('gridBtn','click',()=>{grid=!grid;$('gridBtn').setAttribute('aria-pressed',String(grid));render();});
 on('titleInput','change',e=>{const name=e.target.value.trim()||'Untitled doll';commit(p=>p.name=name);});
 on('searchInput','input',refreshAssetGrid);
 for(const b of document.querySelectorAll('[data-tab].navButton'))b.addEventListener('click',()=>switchTab(b.dataset.tab));
 for(const b of document.querySelectorAll('[data-nudge]'))b.addEventListener('click',()=>{let [x,y]=b.dataset.nudge.split(',').map(Number);nudge(x,y);});
 on('toBackBtn','click',()=>reorder('back'));on('downBtn','click',()=>reorder('down'));on('upBtn','click',()=>reorder('up'));on('toFrontBtn','click',()=>reorder('front'));
 on('scaleSlider','change',e=>{const l=layer();if(!l)return;const n=Number(e.target.value);commit(p=>p.layers.find(x=>x.id===l.id).scale=n,{selected:l.id});});
 on('dropLayerBtn','click',()=>{const l=layer();if(!l)return;commit(p=>{p.layers=p.layers.filter(x=>x.id!==l.id);},{selected:null});selectedId=null;mode='browse';});
 on('saveLocalBtn','click',saveLocal);on('exportBtn','click',exportDoll);on('exportBtn2','click',exportDoll);on('navExport','click',exportDoll);
 on('importBtn','click',()=>$('importFile').click());on('importFile','change',e=>importDoll(e.target.files?.[0]));
 on('helpBtn','click',()=>$('helpDialog').showModal());
 document.addEventListener('keydown',e=>{if(['INPUT','TEXTAREA'].includes(document.activeElement?.tagName))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?$('redoBtn'):$('undoBtn')).click();}});
}
async function main(){setup();try{
 const r=await fetch('assets/catalog.json');if(!r.ok)throw new Error('Asset catalog HTTP '+r.status);
 const data=await r.json();catalog=data.assets||[];byId=new Map(catalog.map(x=>[x.id,x]));if(catalog.length<900)throw new Error('Incomplete recovered asset catalog');
 let draft=null;try{draft=JSON.parse(localStorage.getItem('silent-dollz-draft-v1')||'null');if(draft)validateProject(draft,catalog);}catch(e){draft=null;}
 project=draft||createRandom(catalog);mode='browse';selectedId=null;
 $('saveState').textContent=`${catalog.length} originals · offline`;updateState();
 if(!draft)toast(`${catalog.length} original Silent Dollz parts · tap to arrange ♡`);
 if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./service-worker.js').catch(()=>{});
 }catch(e){$('saveState').textContent='Cannot load assets';toast('Failed to start: '+e.message);console.error(e);}}
main();
