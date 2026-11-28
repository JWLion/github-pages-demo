export const LESSON_VOICE_RATE=1.15;
// Preserve sentence order; keep each generation request short enough to retry cheaply.
export function splitLessonScript(value,max=600){
  let rest=String(value||'').trim();const parts=[];
  while(rest.length>max){
    const head=rest.slice(0,max);
    let end=Math.max(head.lastIndexOf('\n'),...['. ','? ','! ','。','！','？'].map(mark=>{const i=head.lastIndexOf(mark);return i<0?-1:i+1;}));
    if(end<max*.45)end=head.lastIndexOf(' ');
    if(end<max*.45)end=max;
    parts.push(rest.slice(0,end).trim());rest=rest.slice(end).trim();
  }
  if(rest.length<40&&parts.length)parts[parts.length-1]+=' '+rest;
  else if(rest)parts.push(rest);
  return parts;
}
