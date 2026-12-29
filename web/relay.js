// Public operations. The hosted intake does not contain the firm's key material.
// Versioned formats keep return files, personal drafts and staff exports distinct.
(() => {
  'use strict';
  const subtle=globalThis.crypto?.subtle;
  const text=s=>new TextEncoder().encode(s);
  const string=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  const encode=b=>IR.b64(new Uint8Array(b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const requireOK=(ok)=>{if(!ok) throw Error('Invalid, changed or incompatible file or invitation.')};
  function decode(s, expected=0) {
    requireOK(typeof s==='string' && /^[A-Za-z0-9_-]+$/.test(s));
    const data=IR.un64(s.replaceAll('-','+').replaceAll('_','/'));
    requireOK((!expected || data.length===expected) && encode(data)===s);
    return data;
  }
  function shape(x, fields) {
    requireOK(x && typeof x==='object' && !Array.isArray(x) &&
      Object.keys(x).length===fields.length && fields.every(k=>Object.hasOwn(x,k)));
  }
  const rsa={name:'RSA-OAEP',hash:'SHA-256'}, ec={name:'ECDSA',namedCurve:'P-256'};
  const signing={name:'ECDSA',hash:'SHA-256'};
  const profileFields=['firm','consultant','email','licence','logo','encrypt','verify'];
  async function identity(profile) {
    shape(profile,profileFields);
    const {firm,consultant,email,licence,logo,encrypt,verify}=profile;
    for(const s of [firm,consultant,email,licence,logo,encrypt,verify])
      requireOK(typeof s==='string' && s===s.trim() && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(s));
    requireOK(firm.length>0 && firm.length<=85 && consultant.length<=80 && licence.length<=24 &&
      email.length<=128 && (!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)));
    if(logo) {
      requireOK(logo.length<=3800);
      const jpg=decode(logo);
      requireOK(jpg[0]===255 && jpg[1]===216 && jpg[2]===255);
    }
    const publicKey=await subtle.importKey('spki',decode(encrypt),rsa,false,['encrypt']);
    requireOK(publicKey.algorithm.modulusLength===3072);
    const verificationKey=await subtle.importKey('raw',decode(verify,65),ec,false,['verify']);
    const digest=await subtle.digest('SHA-256',text(JSON.stringify(profileFields.map(f=>profile[f]))));
    const code=Array.from(new Uint8Array(digest).slice(0,8),b=>b.toString(16).padStart(2,'0'))
      .join('').toUpperCase().match(/.{4}/g).join('-');
    return {profile,code,publicKey,verificationKey};
  }
  async function readInvitation(token,destination) {
    requireOK(typeof token==='string' && token.length<=9000);
    const parts=token.split('.');
    requireOK(parts.length===2);
    const bytes=decode(parts[0]), invitation=JSON.parse(string(bytes));
    const {version,profile,requests,program}=invitation;
    requireOK(version===8||version===9||version===10);
    shape(invitation,['version','profile','destination','requests','program',...(version>=9?['caseRef']:[]),...(version===10?['pathway']:[])]);
    const pathway=version===10?invitation.pathway:'pnp';
    requireOK(invitation.destination===destination && PR_SCHEMA.pathways.some(p=>p.id===pathway&&p.program===program));
    const caseRef=version>=9?invitation.caseRef:'';
    requireOK(!caseRef&&version===8||typeof caseRef==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(caseRef));
    const firm=await identity(profile);
    requireOK(await subtle.verify(signing,firm.verificationKey,decode(parts[1],64),bytes));
    requireOK(Array.isArray(requests) && requests.length<=Object.keys(IR.extras).length &&
      new Set(requests).size===requests.length && requests.every(k=>typeof k==='string' && Object.hasOwn(IR.extras,k)));
    return {...firm,requests,caseRef,pathway,program};
  }
  const aad=code=>text('ImmiRelay return v8|'+code);
  function clientCase(record) {
    IR.validateCase(record);
    requireOK(!!IR.pathway(record) && !record.demo && !record.handoff && record.collection &&
      !record.attachments.length && !Object.keys(record.documents).length);
    return record;
  }
  async function sealReturn(firm,record) {
    clientCase(record);
    requireOK(!firm.caseRef||record.id===firm.caseRef);
    requireOK(IR.pathway(record)?.id===(firm.pathway||'pnp'));
    requireOK(JSON.stringify(record.collection.requests)===JSON.stringify(firm.requests));
    const bytes=text(JSON.stringify(record));
    requireOK(bytes.length<=12*1024*1024);
    const key=await subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']);
    const iv=random(12), binding=aad(firm.code);
    const ciphertext=await subtle.encrypt({name:'AES-GCM',iv,additionalData:binding},key,bytes);
    const wrapped=await subtle.encrypt({name:'RSA-OAEP',label:binding},firm.publicKey,await subtle.exportKey('raw',key));
    return JSON.stringify({format:'immirelay-return-v8',code:firm.code,iv:encode(iv),wrapped:encode(wrapped),body:encode(ciphertext)});
  }
  globalThis.Relay={text,string,random,encode,decode,requireOK,shape,rsa,ec,signing,identity,
    readInvitation,aad,clientCase,sealReturn};
})();
