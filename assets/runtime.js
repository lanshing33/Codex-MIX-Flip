'use strict';
let connectionError='',paused=false,runs={},queues={},retries=0,retryTimer,closing=false,waitingImage=false;
const unique=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const isRunning=x=>!!(runs[x.uid]||queues[x.uid]?.length||x.sending);
for(const x of sessions)delete x.sending;
function highlight(p,s){
 for(const part of s.split(/("[^"\n]*"|'[^'\n]*'|\b(?:def|class|return|let|const|function|import|if|else|for|while|try|catch|from|async|await|true|false|None|public|void|new|int|String|var)\b|\b\d+(?:\.\d+)?\b)/g).entries()){
  if(part[0]%2)el(p,'span',part[1],/^["'\d]/.test(part[1])?'lit':'kw');else p.append(document.createTextNode(part[1]))
 }
}
function mathText(p,s){
 for(const [i,t] of s.split(/(\$\$[^$]+\$\$|\$[^$\n]+\$|\\\(.+?\\\)|\\\[.+?\\\])/g).entries()){
  if(!(i%2)){p.append(document.createTextNode(t));continue}
  const m=el(p,'span','','formula'),symbols={pi:'π',alpha:'α',beta:'β',theta:'θ',sum:'∑',int:'∫',to:'→',infty:'∞',times:'×',le:'≤',ge:'≥',ne:'≠',forall:'∀',exists:'∃'};
  const v=t.slice(t.startsWith('$')&&!t.startsWith('$$')?1:2,t.startsWith('$')&&!t.startsWith('$$')?-1:-2).replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g,'($1)⁄($2)').replace(/\\sqrt\{([^{}]+)\}/g,'√($1)').replace(/\\([a-z]+)/g,(a,k)=>symbols[k]||a);
  for(const [j,a] of v.split(/([_^](?:\{[^{}]+\}|.))/g).entries())if(j%2)el(m,a[0]==='^'?'sup':'sub',a.slice(1).replace(/^\{|\}$/g,''));else m.append(document.createTextNode(a))
 }
}
function syncCurrent(){
 busy=isRunning(cur);pending=(runs[cur.uid]?.pending||[]).map(p=>({...p,runId:runs[cur.uid].runId}));if(modal.open&&modal.dataset.run!==runs[cur.uid]?.runId)modal.close();
 if(!pending.length)modal.close();
 if(pending.length&&!modal.open){sheet.close();drawer.close();panel.close();confirmNext()}
}
function stopRun(x){
 question('停止任务','将中断本轮并取消该对话的排队消息。已完成的文件操作会保留。','停止',()=>{
  for(const j of queues[x.uid]||[])transmit({t:'cancel',uid:x.uid,qid:j.qid});
  if(runs[x.uid])transmit({t:'stop',uid:x.uid,runId:runs[x.uid].runId})
 },dashboard)
}
function dashboard(){
 openSheet('运行管理',null,'runs');
 const count=Object.keys(runs).length;
 row(inside,online?'服务已连接':'已断开',count+' / 3');
 if(!online&&connectionError)el(inside,'p',connectionError);
 if(!online)entry('Termux 自启动设置',()=>Phone.system('autostart'),'prefs');
 if(online)entry(paused?'恢复排队任务':'暂停队列',()=>transmit({t:'pause',paused:!paused}),'terminal',paused?'已暂停':'当前任务继续');
 for(const x of sessions.filter(isRunning)){
  const run=runs[x.uid],jobs=queues[x.uid]||[];
  entry(run?titleOf(x):jobs[0]?.text.slice(0,42)||titleOf(x),()=>{sheet.close();show(x)},'terminal',run?.phase||'排队中');
  el(inside,'small',projectName(x)+' · '+profileName(run||jobs[0])+' · '+(run?Math.floor((Date.now()-run.started)/1000)+' 秒 · ':'')+jobs.length+' 条排队');
  for(const j of jobs)entry(profileName(j)+' · '+j.text.slice(0,46),()=>transmit({t:'cancel',qid:j.qid,uid:x.uid}),'close','取消排队');
  if(run)entry('停止此任务',()=>stopRun(x),'stop')
 }
 if(!count)el(inside,'p',paused?'已暂停派发，恢复后继续。':'当前没有运行中的任务');
 if(!Phone.alertsEnabled())entry('打开任务通知',()=>Phone.system('notifications'),'prefs','当前关闭');
 entry('刷新状态',()=>online?transmit({t:'sync'}):connect(),'refresh');
 entry('重新连接',()=>{sheet.close();connect()},'refresh');
 if(!count&&online&&!Object.values(queues).some(q=>q.length))entry('退出后台服务',()=>{sheet.close();transmit({t:'exit'})},'close');
 el(inside,'h3','最近结束');
 for(const x of sessions.filter(x=>x.outcome&&!isRunning(x)).slice(0,6))entry(titleOf(x),()=>{sheet.close();show(x)},'doc',x.outcome)
}
function systemMenu(){
 openSheet('语音与系统集成',menu);
 for(const [label,action] of [['选择默认数字助理','assist'],[Phone.alertsEnabled()?'任务通知 · 已开启':'任务通知 · 已关闭','notifications'],['输入法与语音输入','ime'],[Phone.canSpeak()?'朗读引擎 · 已就绪':'配置朗读引擎','tts'],['悬浮球权限','overlay'],['显示或关闭悬浮球','bubble'],['添加快捷设置磁贴','tile'],['添加桌面小组件','widget'],['停止朗读','quiet']])entry(label,()=>Phone.system(action),'prefs');
 entry('自动朗读',()=>{settings.read=!settings.read;appearance();systemMenu()},'check',settings.read?'开启':'关闭');
 el(inside,'p','语音识别和朗读使用系统提供的服务。外屏会随可用窗口自动调整。')
}
const outbox=new Map();
function dispatchMessage(job){
 const x=cur;
 x.sending=job.qid;
 outbox.set(job.qid,{x,job});
 syncCurrent();update();
 request('send',job);
 setTimeout(()=>{if(outbox.has(job.qid)&&online)transmit({t:'sync'})},4000);
 setTimeout(()=>{if(outbox.has(job.qid))settle(job.qid,'未收到回执，请核实任务状态后再发送')},12000)
}
function settle(qid,error){
 const item=outbox.get(qid);if(!item)return;
 const {x,job}=item;outbox.delete(qid);
 if(x.sending===qid)delete x.sending;
 if(error){
  x.draft=[job.text,x.draft].filter(Boolean).join('\n');
  x.files=[...new Set([...(job.files||[]),...(x.files||[])])];
  if(cur===x){input.value=x.draft;sizeInput()}
  save();notice(error)
 }
 syncCurrent();update()
}
function refreshRuns(){if(online&&(busy||Object.keys(runs).length))transmit({t:'status'})}
setInterval(refreshRuns,5000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&online)transmit({t:'sync'})});
function enqueue(){
 const text=input.value.trim();if(!text||!online)return;
 if((queues[cur.uid]?.length||0)>=12)return notice('排队已满');
 if(paused){notice('队列已暂停，请先恢复');dashboard();return}
 if(cur.sending)return notice('正在等待发送回执');
 dispatchMessage({text,thread:cur.thread,qid:unique(),...chosen(),...takeAccess()});fill('')
}
$('#enqueue').onclick=enqueue;$('#tasks').onclick=dashboard;
$('#steer').onclick=()=>{if(input.value.trim()&&runs[cur.uid])request('steer',{runId:runs[cur.uid].runId,text:input.value.trim()})};
$('#voice').onclick=()=>{input.focus();Phone.voice()};
function dictated(s){fill(input.value+s)}
function sharedImage(){waitingImage=true;if(online)acceptImage()}
function acceptImage(){
 waitingImage=false;
 question('导入分享的图片','复制到当前项目的附件目录，确认发送后才会提交给模型。','导入',()=>{blank();Phone.importImage(pathOf(cur))})
}
function offline(reason=''){
 connectionError=reason;
 clearTimeout(retryTimer);
 online=false;update();
 if(!closing&&reason)$('#foot').textContent=reason;
 if(sheet.open&&view==='runs')dashboard();
 if(!closing&&retries++<4)retryTimer=setTimeout(()=>connect(true),Math.min(12000,1500*retries))
}
function connect(automatic=false){if(automatic!==true)retries=0;online=false;update();clearTimeout(retryTimer);closing=false;state.textContent='连接中';Phone.connect()}
state.onclick=dashboard;
function receive(d){
 if(d.t==='bye'){clearTimeout(retryTimer);closing=true;Phone.shutdown();return}
 if(d.t==='hello'){transmit({t:'sync'});return}
 if(d.t==='ready'){connectionError='';online=true;retries=0;update();if(waitingImage)acceptImage();return}
 if(d.t==='accepted')return;
 if(d.t==='rejected'){settle(d.qid,d.text);return}
 if(d.t==='runs'){
  paused=d.paused;runs=d.runs;queues=d.queues;
  for(const r of [...Object.values(runs),...Object.values(queues).flat()])settle(r.qid);
  syncCurrent();update();if(sheet.open&&view==='runs')dashboard();return
 }
 if(!d.uid){incoming(d);handle(d);return}
 const x=sessions.find(a=>a.uid===d.uid);
 const ack=()=>{if(d.serial)transmit({t:'ack',serial:d.serial})};
 if(!x||x.seen?.includes(d.serial)){ack();return}
 const log=(role,text,fields={})=>{const m={role,text,...fields};x.messages.push(m);if(x===cur)draw(m);return m};
 if(d.t==='started'){if(outbox.has(d.qid)&&!runs[x.uid])runs[x.uid]={qid:d.qid,phase:'启动中',started:Date.now(),...d};settle(d.qid);x.outcome='';log('user',d.text,{files:d.files});if(d.root||d.auto)log('log','本轮授权 · '+profileName(d),{label:profileName(d)});if(x===cur)scroll()}
 if(d.t==='thread'){x.thread=d.id;x.model=d.model}
 if(d.t==='tokens')x.tokens=d.usage;
 if(d.t==='notice')notice(d.text);
 if(d.t==='steered'){log('user',d.text);if(x===cur&&input.value.trim()===d.text)fill('')}
 if(d.t==='routed')log('log',d.model,{label:'本次实际模型'});
 if(d.t==='autoLog')log('log',d.text,{label:d.root?'Root · 自动执行':'自动执行'});
 if(d.t==='output')log('log',d.text,{label:'执行结果'});
 if(d.t==='message'||d.t==='delta'){
  let stick=main.scrollHeight-main.clientHeight-main.scrollTop<120;
  const m=x.messages.find(a=>a.id===d.id)||log('ai','',{id:d.id});
  m.text=d.t==='delta'?m.text+d.text:d.text;
  if(x===cur){if(d.t==='message')format(elements.get(m),m.text);else elements.get(m).textContent=m.text;if(stick)scroll()}
  if(d.t==='delta')return
 }
 if(['error','end','stopped'].includes(d.t)){
  const active=runs[x.uid];
  if(active&&(d.runId?active.runId===d.runId:active.qid===d.qid))delete runs[x.uid];
  if(queues[x.uid])queues[x.uid]=queues[x.uid].filter(j=>j.qid!==d.qid);
  settle(d.qid);syncCurrent();update();
  x.outcome={error:'失败',end:'已完成',stopped:'已停止'}[d.t];
  if(d.t==='error')log('error',d.text);
  if(d.t==='stopped')log('log','已停止，排队消息已取消',{label:'已停止'});
  if(settings.read&&d.t==='end'&&x===cur&&!document.hidden&&x.messages.at(-1)?.role==='ai')Phone.speak(x.messages.at(-1).text)
 }
 if(d.serial){x.seen=[...(x.seen||[]),d.serial].slice(-64);save();ack()}
}
setInterval(()=>{if(online&&busy&&runs[cur.uid])$('#foot').textContent=runs[cur.uid].phase+' · '+Math.floor((Date.now()-runs[cur.uid].started)/1000)+' 秒 · 排队 '+(queues[cur.uid]?.length||0)},1000);
appearance();show(sessions.find(x=>x.uid&&x.uid===localStorage.active)||{messages:[],project:localStorage.locationPath||''});connect();
