// Tiny ZIP STORE implementation for portable doll packages; no network/dependencies.
const encode=(s)=>new TextEncoder().encode(s);
const decode=(b)=>new TextDecoder().decode(b);
const table=new Uint32Array(256);
for(let i=0;i<256;i++){let x=i;for(let b=0;b<8;b++)x=x&1?(x>>>1)^0xedb88320:x>>>1;table[i]=x>>>0;}
export function crc32(bytes){let x=0xffffffff;for(let b of bytes)x=table[(x^b)&255]^(x>>>8);return (x^0xffffffff)>>>0;}
function write16(b,o,v){b[o]=v&255;b[o+1]=(v>>>8)&255;}
function write32(b,o,v){write16(b,o,v&65535);write16(b,o+2,Math.floor(v/65536));}
function read16(b,o){return b[o]|b[o+1]<<8;}
function read32(b,o){return (b[o]|(b[o+1]<<8)|(b[o+2]<<16)|(b[o+3]<<24))>>>0;}
function payload(data){if(typeof data==='string')return encode(data);if(data instanceof Uint8Array)return data;if(data instanceof ArrayBuffer)return new Uint8Array(data);throw new Error('Expected text or Uint8Array');}
export function createZip(input){
 const entries=Array.isArray(input)?input:Object.entries(input).map(([name,bytes])=>({name,bytes}));
 if(entries.length>160)throw new Error('Too many ZIP files');
 let locals=[],centrals=[],offset=0;
 for(const item of entries){
  const name=item.name;
  if(!name||name.includes('..')||name.startsWith('/')||name.includes('\\')||name.length>180)throw new Error('Unsafe ZIP name');
  const n=encode(name),data=payload(item.bytes),crc=crc32(data);
  const local=new Uint8Array(30+n.length);write32(local,0,0x04034b50);write16(local,4,20);write16(local,6,0x800);write16(local,8,0);write32(local,14,crc);write32(local,18,data.length);write32(local,22,data.length);write16(local,26,n.length);local.set(n,30);locals.push(local,data);
  const central=new Uint8Array(46+n.length);write32(central,0,0x02014b50);write16(central,4,20);write16(central,6,20);write16(central,8,0x800);write16(central,10,0);write32(central,16,crc);write32(central,20,data.length);write32(central,24,data.length);write16(central,28,n.length);write32(central,42,offset);central.set(n,46);centrals.push(central);offset+=local.length+data.length;
 }
 const cSize=centrals.reduce((n,x)=>n+x.length,0),end=new Uint8Array(22);write32(end,0,0x06054b50);write16(end,8,entries.length);write16(end,10,entries.length);write32(end,12,cSize);write32(end,16,offset);
 return new Blob([...locals,...centrals,end],{type:'application/zip'});
}
export function readZip(bytes){
 const b=payload(bytes),out=new Map();let offset=0;
 if(b.length>70_000_000)throw new Error('ZIP too large');
 while(offset+4<=b.length){const signature=read32(b,offset);if(signature!==0x04034b50)break;
  if(offset+30>b.length)throw new Error('Truncated ZIP header');
  const flags=read16(b,offset+6),method=read16(b,offset+8),size=read32(b,offset+18),nameLen=read16(b,offset+26),extraLen=read16(b,offset+28),storedCrc=read32(b,offset+14);
  if(flags&0x8||method!==0)throw new Error('Only packages exported by this app (uncompressed ZIP) are supported');
  const st=offset+30+nameLen+extraLen,end=st+size;
  if(end>b.length)throw new Error('Truncated ZIP content');
  const name=decode(b.subarray(offset+30,offset+30+nameLen));
  if(!name||name.includes('..')||name.startsWith('/')||name.includes('\\')||out.has(name))throw new Error('Invalid ZIP filename');
  const data=b.slice(st,end);if(crc32(data)!==storedCrc)throw new Error('ZIP CRC mismatch: '+name);
  if(out.size>160)throw new Error('Too many ZIP entries');out.set(name,data);offset=end;
 }
 if(!out.size)throw new Error('No files found in portable ZIP');return out;
}
