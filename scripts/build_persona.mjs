import {readFile,writeFile} from 'node:fs/promises';
// The supplied CSV is CP949, with quoted multiline cells. Keep the source intact.
const source=new URL('../Rag/persona_creation.csv',import.meta.url);
const bytes=await readFile(source);
let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{text=new TextDecoder('euc-kr').decode(bytes);}
const rows=[];let row=[],cell='',quoted=false;
for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
  else if(!quoted&&(c===','||c==='\n')){row.push(cell.replace(/\r$/,''));cell='';if(c==='\n'){rows.push(row);row=[];}}
  else cell+=c;
}
if(cell||row.length){row.push(cell);rows.push(row);}
const ids=['priorKnowledge','misconceptions','achievement','bigFive','personality','motivation','goalCommitment','selfEfficacy','stress','interest','emotion','questionBehavior','learningDifficulties','languageStyle','name','gender','grade','age','major','family','hobbies','knowledgeChange','memory'];
const items=rows.slice(2).filter(r=>r[1]?.trim());
if(items.length!==ids.length)throw Error('CSV 항목 수가 변경되었습니다. 필드 대응을 확인하세요.');
const catalog=items.map((r,i)=>({id:ids[i],category:r[0],label:r[1].replace(/\*|\?| \(신규\)/g,'').replace('(emotional states)','').trim(),guidance:r[3],ask:r[8].includes('질문하기'),usage:r[8]}));
await writeFile(new URL('../persona_catalog.js',import.meta.url),'// Generated from Rag/persona_creation.csv by scripts/build_persona.mjs.\nexport const PERSONA_CRITERIA = '+JSON.stringify(catalog,null,2)+';\n','utf8');
console.log(`Persona catalog: ${catalog.length} source items.`);
