// Pure, DOM-free composition functions. Original artwork pixels remain immutable.
export const DEFAULT_WIDTH=256, DEFAULT_HEIGHT=224;
export const ORDER=['wings','bodies','pants','skirts','tops','heads','access','furniture','words'];
export const LABELS={wings:'Wings',bodies:'Bodies',pants:'Pants',skirts:'Skirts',tops:'Tops',heads:'Heads',access:'Accessories',furniture:'Furniture',words:'Words'};
export function blankProject(){return {format:'silent-assembly-v1',id:`doll-${Date.now().toString(36)}`,name:'Untitled doll',width:DEFAULT_WIDTH,height:DEFAULT_HEIGHT,created:new Date().toISOString(),updated:new Date().toISOString(),layers:[]};}
export function copy(value){return JSON.parse(JSON.stringify(value));}
export function findAsset(catalog,id){return catalog.find(x=>x.id===id);}
export function choose(items,rng=Math.random){return items.length?items[Math.min(items.length-1,Math.floor(rng()*items.length))]:null;}
export function visibleBox(a){return Array.isArray(a.bounds)&&a.bounds.length===4?a.bounds:[0,0,a.width,a.height];}
export function layerSize(layer,asset){return {width:asset.width*(layer.scale||1),height:asset.height*(layer.scale||1)};}
export function baseLayer(asset,x,y){return {id:`layer-${Math.random().toString(36).slice(2,11)}`,assetId:asset.id,name:asset.name,category:asset.category,sourceUrl:asset.url,sourceSha256:asset.sha256,x:Math.round(x),y:Math.round(y),scale:1,visible:true};}
export function centeredPosition(asset,cx,cy,scale=1){let b=visibleBox(asset);return {x:Math.round(cx-(b[0]+b[2])*scale/2),y:Math.round(cy-(b[1]+b[3])*scale/2)};}
export function defaultPlacement(asset,project){let p=centeredPosition(asset,project.width/2,project.height/2);return baseLayer(asset,p.x,p.y);}
export function moveLayer(layer,x,y){return {...layer,x:Math.round(x),y:Math.round(y)};}
export function fitScore(body,part){let bw=visibleBox(body)[2]-visibleBox(body)[0],pw=visibleBox(part)[2]-visibleBox(part)[0];if(bw<=0||pw<=0)return Infinity;return Math.abs(Math.log(pw/bw));}
export function pickSimilar(items,body,rng=Math.random,{min=0.45,max=1.6}={}){
  if(!items?.length)return null;
  const matches=items.filter(x=>{let ratio=(visibleBox(x)[2]-visibleBox(x)[0])/(visibleBox(body)[2]-visibleBox(body)[0]);return ratio>=min&&ratio<=max});
  const candidates=matches.length?matches:items;
  const best=[...candidates].sort((a,b)=>fitScore(body,a)-fitScore(body,b));
  const pool=best.slice(0,Math.max(1,Math.min(best.length,Math.ceil(best.length*.5))));
  return choose(pool,rng);
}
export function createRandom(catalog,rng=Math.random,old=null){
 const p=blankProject(); if(old){p.width=old.width;p.height=old.height;p.name=old.name; p.id=old.id;p.created=old.created;}
 const cats=Object.groupBy?Object.groupBy(catalog,a=>a.category):catalog.reduce((r,a)=>((r[a.category]??=[]).push(a),r),{});
 const bodies=(cats.bodies||[]).filter(a=>a.height>=52 && a.height<=90 && a.width<=65);
 const body=choose(bodies.length?bodies:cats.bodies||[],rng);
 if(!body)return p;
 const bb=visibleBox(body),bh=bb[3]-bb[1],bw=bb[2]-bb[0];
 const cx=p.width/2,bodyTop=Math.round(p.height/2-bh*.35),by=bodyTop-bb[1];
 const bc=(bb[0]+bb[2])/2, bx=Math.round(cx-bc);
 const bLayer=baseLayer(body,bx,by);
 const add=(asset,centerX,visibleTop)=>{
   if(!asset)return;
   const ab=visibleBox(asset);
   const x=Math.round(centerX-(ab[0]+ab[2])/2),y=Math.round(visibleTop-ab[1]);
   p.layers.push(baseLayer(asset,x,y));
 };
 // Wings are behind the body; all other slots are guesses requiring human correction.
 if(rng()<.36)add(pickSimilar(cats.wings||[],body,rng,{min:.7,max:3}),cx,bodyTop-18);
 p.layers.push(bLayer);
 const chooseBottom=rng()<.54?'pants':'skirts';
 const bottom=pickSimilar(cats[chooseBottom]||[],body,rng,{min:.45,max:1.6});
 add(bottom,cx,bodyTop+bh*.43);
 add(pickSimilar(cats.tops||[],body,rng,{min:.4,max:1.8}),cx,bodyTop+bh*.035);
 const head=pickSimilar(cats.heads||[],body,rng,{min:.32,max:1.3});
 if(head){const hb=visibleBox(head);add(head,cx,bodyTop-(hb[3]-hb[1])*.78);}
 if(rng()<.35)add(choose(cats.access||[],rng),cx+bw*.22,bodyTop+bh*.25);
 p.updated=new Date().toISOString();return p;
}
export function growCanvas(p,extraX=64,extraY=64){const dx=Math.floor(extraX/2),dy=Math.floor(extraY/2);return {...p,width:p.width+extraX,height:p.height+extraY,layers:p.layers.map(l=>({...l,x:l.x+dx,y:l.y+dy}))};}
export function validateProject(p,catalog){
 if(p?.format!=='silent-assembly-v1')throw new Error('Unknown project file format');
 if(!Number.isSafeInteger(p.width)||!Number.isSafeInteger(p.height)||p.width<64||p.width>2048||p.height<64||p.height>2048)throw new Error('Unsupported canvas size');
 if(!Array.isArray(p.layers)||p.layers.length>150)throw new Error('Invalid layer count');
 if(typeof p.name!=='string'||p.name.length>120)throw new Error('Invalid doll name');
 for(const l of p.layers){
  if(typeof l.id!=='string'||typeof l.assetId!=='string')throw new Error('Invalid layer identity');
  if(!Number.isFinite(l.x)||!Number.isFinite(l.y)||!Number.isFinite(l.scale)||l.scale<0.25||l.scale>8)throw new Error('Invalid layer geometry');
  if(!findAsset(catalog,l.assetId)&&!l.imageData)throw new Error('This project references an unavailable original: '+l.assetId);
 }
 return true;
}
