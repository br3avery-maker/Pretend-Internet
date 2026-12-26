const STORE='dolls',DB='silent-dollz-room';
function db(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function transact(mode,fn){const d=await db();try{return await new Promise((resolve,reject)=>{const tx=d.transaction(STORE,mode);const req=fn(tx.objectStore(STORE));req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}finally{d.close();}}
export async function saveProject(p,preview){return transact('readwrite',s=>s.put({id:p.id,name:p.name,updated:p.updated,project:p,preview}));}
export async function getProject(id){return transact('readonly',s=>s.get(id));}
export async function getProjects(){return transact('readonly',s=>s.getAll());}
export async function deleteProject(id){return transact('readwrite',s=>s.delete(id));}
