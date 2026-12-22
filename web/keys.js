// Firm-only operations. No server registration, server recovery or persistent browser storage.
(() => {
  'use strict';
  const {text,string,random,encode,decode,requireOK,shape,rsa,ec,signing,identity,aad,clientCase}=Relay;
  const api=globalThis.crypto?.subtle;
  const format='immirelay-office-v8';
  async function protect(data,password,slot,box) {
    const salt=box?decode(box.salt,16):random(16), iv=box?decode(box.iv,12):random(12);
    const secret=await api.importKey('raw',text(password),'PBKDF2',false,['deriveKey']);
    const op=box?'decrypt':'encrypt';
    const k=await api.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},
      secret,{name:'AES-GCM',length:256},false,[op]);
    const payload=await api[op]({name:'AES-GCM',iv,additionalData:text(format+'|'+slot)},k,
      box?decode(box.body):data);
    return box?payload:{salt:encode(salt),iv:encode(iv),body:encode(payload)};
  }
  async function backup(data,password) {
    if(typeof password!=='string'||password.trim().length<14||password.length>256)
      throw Error('Choose a master password of 14 to 256 characters.');
    const recovery=encode(random(24));
    const primary=await protect(data,password,'password');
    const rescue=await protect(data,recovery,'recovery');
    return {backup:JSON.stringify({format,primary,rescue}),recovery};
  }
  async function create(details,password) {
    const enc=await api.generateKey({...rsa,modulusLength:3072,publicExponent:new Uint8Array([1,0,1])},
      true,['encrypt','decrypt']);
    const sig=await api.generateKey(ec,true,['sign','verify']);
    const profile={...details,encrypt:encode(await api.exportKey('spki',enc.publicKey)),
      verify:encode(await api.exportKey('raw',sig.publicKey))};
    await identity(profile);
    const data=text(JSON.stringify({profile,dec:encode(await api.exportKey('pkcs8',enc.privateKey)),
      sig:encode(await api.exportKey('pkcs8',sig.privateKey))}));
    try{return await backup(data,password)}finally{data.fill(0)}
  }
  async function open(raw,secret,newPassword) {
    let bytes;
    try {
      requireOK(typeof raw==='string' && raw.length<64000 && typeof secret==='string' && secret.length<=256);
      const box=JSON.parse(raw);
      shape(box,['format','primary','rescue']);
      requireOK(box.format===format);
      for(const s of [box.primary,box.rescue]) shape(s,['salt','iv','body']);
      const reset=newPassword!==undefined;
      bytes=new Uint8Array(await protect(null,secret,reset?'recovery':'password',reset?box.rescue:box.primary));
      const inner=JSON.parse(string(bytes));
      shape(inner,['profile','dec','sig']);
      const firm=await identity(inner.profile);
      const dec=await api.importKey('pkcs8',decode(inner.dec),rsa,false,['decrypt']);
      const sig=await api.importKey('pkcs8',decode(inner.sig),ec,false,['sign']);
      // Confirm both private keys match the stored public identity before use.
      const challenge=random(32);
      const trial=await api.encrypt({name:'RSA-OAEP'},firm.publicKey,challenge);
      requireOK(encode(await api.decrypt({name:'RSA-OAEP'},dec,trial))===encode(challenge));
      requireOK(await api.verify(signing,firm.verificationKey,await api.sign(signing,sig,challenge),challenge));
      return reset?await backup(bytes,newPassword):{...firm,dec,sig};
    } catch {
      throw Error('Could not unlock this workspace. Check the backup, password or recovery code.');
    } finally {bytes?.fill(0)}
  }
  async function invite(firm,destination,requests) {
    if(destination!=='offline'){
      const url=new URL(destination);
      if(url.protocol!=='https:' || url.username || url.password || url.search || url.hash ||
         !url.pathname.endsWith('.html') || url.href!==destination)
        throw Error('Use the exact HTTPS address of your deployed HTML file, without a query or fragment.');
    }
    const bytes=text(JSON.stringify({version:8,profile:firm.profile,program:'pnp',destination,requests}));
    const token=encode(bytes)+'.'+encode(await api.sign(signing,firm.sig,bytes));
    await Relay.readInvitation(token,destination);
    return token;
  }
  async function readReturn(firm,raw) {
    try {
      requireOK(typeof raw==='string' && raw.length<=17*1024*1024);
      const x=JSON.parse(raw);
      shape(x,['format','code','iv','wrapped','body']);
      requireOK(x.format==='immirelay-return-v8' && x.code===firm.code);
      const binding=aad(x.code);
      const rawKey=await api.decrypt({name:'RSA-OAEP',label:binding},firm.dec,decode(x.wrapped,384));
      const key=await api.importKey('raw',rawKey,'AES-GCM',false,['decrypt']);
      const data=await api.decrypt({name:'AES-GCM',iv:decode(x.iv,12),additionalData:binding},key,decode(x.body));
      return clientCase(JSON.parse(string(data)));
    }catch{
      throw Error('Cannot import this return. Check the firm, file integrity and type. Personal drafts and staff exports are separate files.');
    }
  }
  globalThis.FirmKeys={create,open,invite,readReturn};
})();
