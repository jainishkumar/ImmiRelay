// Only fixed English collection items, household roles and enumerated states are
// printed. The portable PDF deliberately excludes names and all form answers.
globalThis.checklistPDF = function(c) {
  'use strict';
  IR.validateCase(c);
  const pages=[], plan=IR.checklist(c);
  let stream='', y=0, group='';
  const ink='0.06 0.12 0.20', mint='0 0.42 0.33', muted='0.25 0.34 0.42';
  const label=(x,top,s,size=10,bold=false,color=ink)=>{
    const safe=s.replace(/[^\x20-\x7e]/g,' ').replace(/[()\\]/g,'\\$&');
    stream+=color+' rg BT /'+(bold?'B':'R')+' '+size+' Tf '+x+' '+(792-top)+' Td ('+safe+') Tj ET\n';
  };
  const box=(x,top,w,h,color)=>{stream+=color+' rg '+x+' '+(792-top-h)+' '+w+' '+h+' re f\n'};
  function start(){
    stream='q .108 0 0 -.108 42 765 cm 0 .81 .64 rg 72 0 m 165 0 l 202 0 227 19 240 56 c 251 56 l 251 37 l 294 76 l 251 114 l 251 96 l 240 96 l 234 115 221 131 200 143 c 245 208 l 200 208 l 161 152 l 125 152 l 125 165 l 89 134 l 125 103 l 125 116 l 169 116 l 169 126 l 227 76 l 169 26 l 169 37 l 122 37 l 103 37 87 42 72 53 c h f '+ink+' rg 0 134 m 44 94 l 44 113 l 55 113 l 65 76 88 58 124 58 c 170 58 l 170 46 l 205 76 l 170 106 l 170 93 l 125 93 l 125 83 l 66 134 l 125 183 l 125 208 l 90 206 67 188 55 153 c 44 153 l 44 173 l h f Q\n';
    label(79,45,'Immi',17,true);label(118,45,'Relay',17,true,'0 .64 .5');
    label(398,43,'NON-EXPRESS ENTRY  /  PNP',10,true,mint);
    label(42,82,'Your document checklist',23,true);
    label(42,103,'Collect applicable records and confirm uncertain items with your consultant. Keep this unencrypted PDF private.',9.7,false,muted);
    label(42,119,'Use the official IMM 0199 checklist with your representative before filing. Follow the current photo and translation rules.',9.2,false,muted);
    y=136;group='';
  }
  function finish(){
    box(42,739,528,1,'0.8 .87 .89');
    label(42,758,'ImmiRelay by Flownex   /   Personal planning copy   /   '+new Date().toISOString().slice(0,10),9,false,muted);
    label(520,758,'Page '+(pages.length+1),9,true,mint);pages.push(stream);
  }
  start();
  for(const item of plan){
    const lines=[''];
    for(const word of item.label.split(' ')){
      if(lines.at(-1).length+word.length>=58)lines.push('');
      lines[lines.length-1]+=(lines.at(-1)?' ':'')+word;
    }
    const height=Math.max(39,lines.length*14+14);
    if(y+height+(group===item.group?0:34)>728){finish();start()}
    if(group!==item.group){
      group=item.group;
      box(42,y,528,27,'.89 .97 .95');label(52,y+18,group,11,true,mint);
      label(426,y+18,'YOUR STATUS',8,true,mint);y+=31;
    }
    lines.forEach((s,n)=>label(52,y+14+n*14,s,10));
    label(426,y+13,c.collection.status[item.key]||'To check',10,true);
    label(426,y+26,item.kind,8,false,muted);
    y+=height;box(42,y-3,528,.55,'.84 .89 .92');
  }
  finish();
  const objects=['','<< /Type /Catalog /Pages 2 0 R >>','',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  const children=[];
  for(const content of pages){
    const n=objects.length;
    children.push(n+' 0 R');
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents '+(n+1)+' 0 R >>',
      '<< /Length '+content.length+' >>\nstream\n'+content+'endstream');
  }
  objects[2]='<< /Type /Pages /Kids ['+children.join(' ')+'] /Count '+pages.length+' >>';
  let pdf='%PDF-1.4\n',xref='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
  for(let i=1;i<objects.length;i++){
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
    pdf+=i+' 0 obj\n'+objects[i]+'\nendobj\n';
  }
  return new Blob([pdf+xref+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'],{type:'application/pdf'});
};
