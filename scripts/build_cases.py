"""Build elementary lesson exemplars from supplied PDF/DOCX files (pypdfium2, pypdf).
Raw documents stay local. Generated excerpts, source locations and the manifest ship.
"""
import hashlib, json, re, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
import pypdfium2 as pdf
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
FOLDER = next((p for p in (ROOT/'Rag').iterdir() if p.is_dir() and re.sub(r'\s','',p.name)=='우수수업지도안'), None)
if not FOLDER: raise RuntimeError('우수 수업지도안 폴더를 찾을 수 없습니다.')
CACHE=ROOT/'.rag-cache'/'cases'; CACHE.mkdir(parents=True,exist_ok=True)
SUBJECTS=['국어','도덕','사회','수학','과학','실과','영어','정보','음악','미술','체육','통합','창체']
SECONDARY=re.compile(r'중학교|고등학교|중등|고등|중[·ㆍ⋅/]고|유치원|유아|\[(?:9|10|11|12)[가-힣]')
TEACHING=re.compile(r'수업|학습|활동|발문|평가|모둠|토론|성찰|피드백|탐구|성취기준')
def compact(t): return re.sub(r'\s+',' ',t).strip()
def grades(t):
    found=set()
    for a,b in re.findall(r'([1-6])\s*[~∼～\-]\s*([1-6])\s*학년',t): found.update(range(int(a),int(b)+1))
    found.update(int(value) for pair in re.findall(r'([1-6])\s*학년|학년\s*([1-6])',t) for value in pair if value)
    return sorted(found)
def scope(t):
    squeezed=re.sub(r'\s','',t)
    if re.search(r'학교급(?:중학교|고등학교|중등|고등|중학|고교)',squeezed): return 'other'
    if re.search(r'학교급초(?:등|소속|학교|학년)|초등학교|초등[1-6]|초등학생',squeezed): return 'elementary'
    return ''
def title(t,default):
    match=re.search(r'(?:수업\s*명|수업\s*제목|프로그램\s*명)\s*[:：]?\s*([^\n]{4,100})',t)
    return compact(match.group(1)).split('교과')[0][:80] if match else default

def subjects(t):
    labels=' '.join(re.findall(r'(?:서식\(|(?:^|\n|\s)교과\s*[:：]?\s*)([^\n]{1,90})',t))
    labels=re.split(r'단원|수업 일자|수업 목표',labels)[0]
    found={s for s in SUBJECTS if s in labels}
    codes={'국':'국어','도':'도덕','사':'사회','수':'수학','과':'과학','실':'실과','영':'영어','정':'정보','음':'음악','미':'미술','체':'체육'}
    found.update(codes[c] for c in re.findall(r'\[[246]([국도사수과실영정음미체])\d',t))
    return [s for s in SUBJECTS if s in found]
def extract(path,digest):
    cache=CACHE/(digest+'.json')
    if cache.exists():return json.loads(cache.read_text(encoding='utf8'))
    if path.suffix.lower()=='.docx':
        with zipfile.ZipFile(path) as z: root=ET.fromstring(z.read('word/document.xml'))
        ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
        paragraphs=[''.join(n.text or '' for n in p.findall('.//w:t',ns)).strip() for p in root.findall('.//w:body//w:p',ns)]
        pages=[];text='';start=1
        for i,p in enumerate(paragraphs,1):
            if not p:continue
            if len(text)+len(p)>1800 and text:
                pages.append({'text':text,'location':f'본문 문단 {start}–{i-1}','page':None});text='';start=i
            text+=p+'\n'
        if text:pages.append({'text':text,'location':f'본문 문단 {start}–{len(paragraphs)}','page':None})
    else:
        reader=pdf.PdfDocument(str(path));fallback=None;pages=[]
        for i in range(len(reader)):
            page=reader[i];tp=page.get_textpage();text=tp.get_text_range();tp.close();page.close()
            if len(re.findall(r'[\u2200-\u2bff\ue000-\uf8ff\ufffd]',text))>max(12,len(text)*.015):
                if fallback is None:fallback=PdfReader(path)
                text=fallback.pages[i].extract_text() or text
            pages.append({'text':text.replace('\r',''),'location':f'PDF {i+1}쪽','page':i+1})
        reader.close()
    cache.write_text(json.dumps(pages,ensure_ascii=False),encoding='utf8')
    return pages

documents=[];chunks=[];manifest=[]
files=sorted(p for p in FOLDER.iterdir() if p.suffix.lower() in ['.pdf','.docx'])
for number,path in enumerate(files,1):
    print(f'[{number}/{len(files)}] {path.name[:12]}',flush=True)
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    try:pages=extract(path,digest)
    except Exception as e:
        manifest.append({'file':path.name,'status':'extraction-error','reason':str(e)[:160]});continue
    heading='\n'.join(p['text'] for p in pages[:3])[:6000]
    state=scope(heading);docgrades=grades(heading[:2000]);docsubjects=subjects(heading[:3500])
    if not state and re.search(r'초[ _),]',path.stem):state='elementary'
    docid='case-'+digest[:12];doctitle=title(heading,re.match(r'C\d+',path.name).group()+' 초등 수업사례' if re.match(r'C\d+',path.name) else path.stem)
    candidates=[];seen=set();thin=0
    currenttitle=doctitle;currentgrades=docgrades;currentsubjects=docsubjects
    for p in pages:
        text=p['text'];newscope=scope(text[:2200])
        if newscope:state=newscope
        currenttitle=title(text[:2200],currenttitle)
        currentgrades=grades(text[:1000]) or currentgrades
        currentsubjects=subjects(text[:2200]) or currentsubjects
        if len(compact(text))<100:thin+=1;continue
        if state!='elementary':continue
        pagegrades=currentgrades
        # Preserve document locations; exclude secondary content instead of adapting it silently.
        for offset in range(0,len(text),800):
            part=compact(text[offset:offset+1050])
            if len(part)<130 or SECONDARY.search(part) or len(TEACHING.findall(part))<2:continue
            if part in seen:continue
            seen.add(part)
            score=len(set(TEACHING.findall(part)))+len(re.findall(r'성취기준|도입|전개|정리|수업 목표|지도상|교수학습|수업 성찰|평가 방법',part))*2
            candidates.append({'id':f'{docid}-{p["page"] or len(candidates)+1}-{offset}','document':docid,'title':currenttitle,'text':part,'page':p['page'],'location':p['location'],'grades':pagegrades,'subjects':currentsubjects,'elementary':True,'score':score})
    # Keep representative teaching excerpts from multiple pages, including longer casebooks.
    limit=48 if len(pages)>60 else 18
    selected=[];locations={}
    for candidate in sorted(candidates,key=lambda c:-c['score']):
        loc=candidate['location']
        if locations.get(loc,0)>=2:continue
        locations[loc]=locations.get(loc,0)+1
        selected.append(candidate)
        if len(selected)>=limit:break
    for c in selected:c.pop('score')
    status='included' if selected else 'unreadable' if thin==len(pages) else 'elementary-unconfirmed'
    manifest.append({'file':path.name,'sha256':digest,'status':status,'locations':len(pages),'thinLocations':thin,'chunks':len(selected)})
    if selected:
        documents.append({'id':docid,'file':path.name,'title':doctitle,'grades':docgrades,'subjects':docsubjects,'sha256':digest})
        chunks.extend(selected)
index={}
for i,c in enumerate(chunks):
    for token in set(w[:2].lower() for w in re.findall(r'[가-힣a-zA-Z]{2,}',c['text'])):index.setdefault(token,[]).append(i)
payload={'documents':documents,'chunks':chunks,'index':index}
(ROOT/'worker'/'case_data.js').write_text('// Generated by scripts/build_cases.py. Elementary excerpts only.\nexport default '+json.dumps(payload,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
(ROOT/'scripts'/'case_manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(json.dumps({'files':len(files),'included':len(documents),'chunks':len(chunks),'excluded':[{'file':m['file'],'status':m['status']} for m in manifest if m['status']!='included']},ensure_ascii=False),flush=True)
