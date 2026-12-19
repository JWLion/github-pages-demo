import http from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3002);
const assets = new Map([
  ['/index.html', 'text/html; charset=utf-8'],
  ['/styles.css', 'text/css; charset=utf-8'],
  ['/app.js', 'text/javascript; charset=utf-8'],
  ['/config.js', 'text/javascript; charset=utf-8'],
  ['/sample_plan.js', 'text/javascript; charset=utf-8'],
  ['/lesson_template.js', 'text/javascript; charset=utf-8'],
  ['/execution_guide.js', 'text/javascript; charset=utf-8'],
  ['/plan_content.js', 'text/javascript; charset=utf-8'],
  ['/context_assistant.js', 'text/javascript; charset=utf-8'],
  ['/context_controller.js', 'text/javascript; charset=utf-8'],
  ['/ui_feedback.js', 'text/javascript; charset=utf-8'],
  ['/context_sections.js', 'text/javascript; charset=utf-8'],
  ['/context_stage.js', 'text/javascript; charset=utf-8'],
  ['/context_options.js', 'text/javascript; charset=utf-8'],
  ['/plan_context.js', 'text/javascript; charset=utf-8'],
  ['/pdf_export.js', 'text/javascript; charset=utf-8'],
  ['/vendor/pdf/pdfmake.min.js', 'text/javascript; charset=utf-8'],
  ['/vendor/pdf/NanumGothic-Regular.ttf', 'font/ttf'],
  ['/vendor/pdf/NanumGothic-Bold.ttf', 'font/ttf'],
  ['/elementary_scope.js', 'text/javascript; charset=utf-8'],
  ['/case_sources.js', 'text/javascript; charset=utf-8'],
  ['/persona_catalog.js', 'text/javascript; charset=utf-8'],
  ['/persona_profile.js', 'text/javascript; charset=utf-8'],
  ['/lesson_opening.js', 'text/javascript; charset=utf-8'],
  ['/lesson_audio.js', 'text/javascript; charset=utf-8'],
  ['/persona_keywords.js', 'text/javascript; charset=utf-8'],
  ['/persona_big_five.js', 'text/javascript; charset=utf-8'],
  ['/persona_identity.js', 'text/javascript; charset=utf-8'],
  ['/lesson_scenes.js', 'text/javascript; charset=utf-8'],
  ['/simulation_view.js', 'text/javascript; charset=utf-8'],
  ['/checklist_stage.js', 'text/javascript; charset=utf-8'],
  ['/feedback_form.js', 'text/javascript; charset=utf-8'],
  ['/feedback_voice.js', 'text/javascript; charset=utf-8'],
  ['/final_review.js', 'text/javascript; charset=utf-8'],
  ['/plan_highlight.js', 'text/javascript; charset=utf-8'],
  ['/proposal_stage.js', 'text/javascript; charset=utf-8'],
  ['/proposal_review.js', 'text/javascript; charset=utf-8']
]);
for (const name of await readdir(path.join(root,'Rag')).catch(()=>[])) {
  if (name.toLowerCase().endsWith('.pdf')) assets.set(`/Rag/${name}`, 'application/pdf');
}

http.createServer(async (request, response) => {
  let pathname;
  try {pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);}
  catch {response.writeHead(400);response.end();return;}
  const name = pathname === '/' ? '/index.html' : pathname;
  const type = assets.get(name);
  if (!['GET', 'HEAD'].includes(request.method) || !type) {
    response.writeHead(404, { 'content-type':'text/plain; charset=utf-8' });
    response.end('찾을 수 없습니다.');
    return;
  }
  try {
    const bytes = await readFile(path.join(root, name.slice(1)));
    response.writeHead(200, { 'content-type':type, 'cache-control':'no-store' });
    response.end(request.method === 'HEAD' ? undefined : bytes);
  } catch {
    response.writeHead(500, { 'content-type':'text/plain; charset=utf-8' });
    response.end('파일을 읽지 못했습니다.');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`수업연구실 체험판: http://127.0.0.1:${port}/`);
  console.log('종료하려면 이 창에서 Ctrl+C를 누르세요.');
});
