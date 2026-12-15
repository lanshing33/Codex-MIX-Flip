'use strict';
const sheet=$('#sheet'),inside=$('#inside'),projectBtn=$('#project'),filesBox=$('#files'),rootEl=document.documentElement;
Object.assign(paths,{more:'M5 12h.1M12 12h.1M19 12h.1',clip:'M20 11L11 20A6 6 0 0 1 3 12L13 2A4 4 0 0 1 19 8L9 18A2 2 0 0 1 6 15L15 6',edit:'M4 16L16 4L20 8L8 20H4ZM13 7L17 11',doc:'M5 3H14L19 8V21H5ZM13 3V9H19M8 13H16M8 17H14',git:'M6 4V20M18 4V8Q18 14 6 14M4 4A2 2 0 1 0 8 4A2 2 0 1 0 4 4M16 4A2 2 0 1 0 20 4A2 2 0 1 0 16 4',prefs:'M4 5H20M4 12H20M4 19H20M9 3V7M15 10V14M8 17V21',export:'M12 3V15M7 10L12 15L17 10M4 16V21H20V16',share:'M12 16V3M7 8L12 3L17 8M6 11H3V21H21V11H18'});
$('#more').innerHTML=icon('more');$('#attach').innerHTML=icon('clip');
let returnTo=null,view='',archived=false,elapsed,startTime,focusPath='',activeBase='',choosing=false,settings=JSON.parse(localStorage.settings||'{}');
const notice=s=>Phone.notice(s),pathOf=x=>x.project||'',projectName=x=>pathOf(x)||'工作目录',titleOf=x=>x.title||x.messages.find(m=>m.role==='user')?.text?.slice(0,65)||x.draft?.slice(0,40)||'草稿';
function remember(){cur.uid ||= Date.now().toString(36)+Math.random().toString(36).slice(2,9);localStorage.active=cur.uid;localStorage.locationPath=pathOf(cur)}
function keep(){remember();if(!sessions.includes(cur)&&(cur.draft||cur.files?.length||cur.messages.length)){sessions.unshift(cur);cur.updated=Date.now()}sessions=sessions.filter(x=>isRunning(x)||x.messages.length||x.draft||x.files?.length);save()}
function sizeInput(){input.style.height='auto';input.style.height=Math.min(input.scrollHeight,128)+'px'}
function fill(s){input.value=s;input.oninput();input.focus()}
function blank(folder=pathOf(cur)){show({messages:[],project:folder});input.blur()}
function paint(){
 $('#chat').classList.toggle('busy',busy);$('#attach').disabled=busy||!online;
 projectBtn.innerHTML=icon('folder');el(projectBtn,'span',projectName(cur));projectBtn.insertAdjacentHTML('beforeend',icon('down'));
 filesBox.replaceChildren();for(let f of cur.files||[]){let b=el(filesBox,'button');el(b,'span',f.split('/').pop());b.insertAdjacentHTML('beforeend',icon('close'));b.onclick=()=>{cur.files=cur.files.filter(x=>x!==f);keep();paint()}}
}
function appearance(){let dark=settings.theme==='dark'||(!settings.theme&&Phone.dark());rootEl.classList.toggle('dark',dark);rootEl.style.setProperty('--font',(settings.font||16)+'px');Phone.appearance(dark);localStorage.settings=JSON.stringify(settings)}
function openSheet(title,back=null,id='menu'){
 view=id;returnTo=back;$('#prev').hidden=!back;$('#caption').textContent=title;inside.replaceChildren();if(!sheet.open)sheet.showModal();sheet.scrollTop=0
}
function previous(){if(returnTo)returnTo();else sheet.close()}
$('#prev').onclick=previous;$('#shut').onclick=()=>sheet.close();sheet.onclick=e=>{if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)sheet.close()};
function button(parent,label,fn,cl='',i){let b=el(parent,'button','',cl);if(i)b.innerHTML=icon(i);el(b,'span',label);b.onclick=fn;return b}
function entry(label,fn,i,detail){let b=button(inside,label,fn,'entry',i);if(detail)el(b,'small',detail);return b}
function bar(){return el(inside,'div','','bar')}
function question(title,desc,action,fn,back){openSheet(title,back);el(inside,'p',desc);button(inside,action,()=>{sheet.close();fn()},'yes')}
function nameBox(title,value,fn,back){openSheet(title,back);let field=el(inside,'input');field.value=value;field.maxLength=80;field.placeholder='输入名称';let b=entry('确定',()=>{if(!field.value.trim())return notice('请填写名称');fn(field.value.trim())},'tick');field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)b.click()};field.focus();field.select()}
function decorate(e,m){
 if(m.role==='user'){
  if(m.files?.length)el(e,'small',m.files.join(' · '));
  let a=el(chat,'div','','useractions');
  button(a,'编辑',()=>{if(busy)return;const edit=()=>{cur.files=[...(m.files||[])];fill(m.text);paint()};if(input.value||cur.files?.length)question('替换草稿','原消息会保留。编辑后可作为新消息发送。','替换',edit);else edit()},'action resend','edit');
  button(a,'复制',()=>Phone.copy(m.text),'action','copy')
 }
 if(m.role==='ai'||m.role==='error'){
  let original=cur.messages.slice(0,cur.messages.indexOf(m)).reverse().find(x=>x.role==='user');
  if(original)button(chat,m.role==='ai'?'重新生成':'重试',()=>{if(busy)return;question('重新发送请求','保留原回复，在当前对话中再次发送这条请求。涉及终端命令时请留意重复操作。','重新发送',()=>submit(original.text,original.files||[],true))},'action resend','refresh');
  if(m.role==='ai')button(chat,'朗读',()=>Phone.speak(m.text),'action');if(m.role==='ai')button(chat,'分享',()=>Phone.share(m.text),'action','share')
 }
}
function exportChat(x){
 let text='# '+titleOf(x)+'\n\n'+x.messages.map(m=>'## '+(m.role==='user'?'我':m.role==='ai'?'Codex':m.label||'提示')+'\n\n'+m.text+(m.files?.length?'\n\n附件：'+m.files.join('、'):'')).join('\n\n');
 Phone.exportText('Codex-'+new Date().toISOString().slice(0,10)+'.md',text)
}
function manage(x,fromList=false){if(isRunning(x))return notice('请先结束该任务');
 let again=()=>manage(x,fromList),finish=()=>{save();sheet.close();historyList()};
 openSheet('对话管理',fromList?null:menu);el(inside,'p',titleOf(x));
 entry('重命名',()=>nameBox('重命名',titleOf(x),v=>{x.title=v;finish()},again),'edit');
 entry(x.pinned?'取消置顶':'置顶',()=>{x.pinned=!x.pinned;finish()},'tick');
 entry(x.archived?'移回对话':'归档',()=>{x.archived=!x.archived;if(cur===x&&x.archived)blank();finish()},'folder');
 if(x.messages.length)entry('导出为 Markdown',()=>exportChat(x),'export');
 entry('从本机记录中移除',()=>question('移除对话','仅移除此界面的记录和草稿，保留项目文件和 Codex 端会话。','确认移除',()=>{sessions=sessions.filter(y=>y!==x);if(x===cur)blank();finish()},again),'close').classList.add('danger')
}
function historyList(){
 let list=$('#list'),key=$('#query').value.trim().toLowerCase();list.replaceChildren();
 [...$('#filters').children].forEach((b,i)=>{b.classList.toggle('on',!!i===archived);b.onclick=()=>{archived=!!i;historyList()}});
 for(let x of sessions.slice().sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(b.updated||0)-(a.updated||0))){
  if(!!x.archived!==archived)continue;
  if(key&&![titleOf(x),x.draft,pathOf(x),...x.messages.map(m=>m.text)].some(t=>t?.toLowerCase().includes(key)))continue;
  let row=el(list,'div','','hist'+(cur===x?' active':'')),b=el(row,'button',(x.pinned?'↑ ':'')+titleOf(x));
  el(b,'small',[x.draft||x.files?.length?'草稿':'',pathOf(x).split('/').pop(),x.model,x.updated&&new Date(x.updated).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})].filter(Boolean).join(' · '));
  b.onclick=()=>{drawer.close();show(x)};
  let more=el(row,'button','•••');more.setAttribute('aria-label','管理对话');more.onclick=()=>manage(x,true)
 }
 if(!list.children.length)el(list,'p',key?'未找到相关对话':archived?'暂无归档':'暂无对话')
}
function prefs(){
 openSheet('偏好设置',menu);
 function group(title,key,opts,defaultVal){
  el(inside,'h3',title);let a=bar();for(let [v,label] of opts)button(a,label,()=>{settings[key]=v;appearance();prefs()},(settings[key]??defaultVal)===v?'on':'')
 }
 group('外观','theme',[['','跟随系统'],['light','浅色'],['dark','深色']],'');
 group('对话字号','font',[[14,'小'],[16,'标准'],[18,'大'],[20,'特大']],16);
 group('回车键','enter',[[false,'换行'],[true,'发送']],false);
 el(inside,'p','按 Ctrl + Enter 发送，Shift + Enter 换行。');el(inside,'small','Codex 终端 1.2 · 本机 Termux')
}
function menu(){
 openSheet('更多');
 entry('权限与执行',accessMenu,'tune',profileName(nextAccess));
 entry('运行管理',dashboard,'terminal',Object.keys(runs).length+' 个运行中');
 entry('语音与系统集成',systemMenu,'prefs');
 if(cur.thread&&!busy&&online)entry('压缩当前上下文',()=>question('压缩上下文','保留本机消息，交由 Codex 总结当前线程。','压缩',()=>request('compact',{text:'压缩上下文',thread:cur.thread})), 'tune');
 if(!busy&&sessions.includes(cur))entry('对话管理',()=>manage(cur),'edit');
 if(cur.messages.length)entry('导出对话',()=>exportChat(cur),'export');
 if(online&&!busy){
  entry('项目文件',()=>browse(''),'folder',projectName(cur));
  entry('切换或新建项目',()=>browse('',true),'new');
  entry('查看 Git 更改',changes,'git')
 }
 entry('偏好设置',prefs,'prefs');
 if(!busy)entry('重新连接',()=>{sheet.close();online=false;update();connect()},'refresh')
}
function request(t,args={}){transmit({t,project:pathOf(cur),...args})}
function browse(path='',choose=false){
 choosing=choose;activeBase=choose?'':pathOf(cur);focusPath=path;
 openSheet(choose?'选择项目':'项目文件',path?()=>browse(path.split('/').slice(0,-1).join('/'),choose):menu,'files');
 el(inside,'p','正在读取…');request('ls',{path,project:activeBase})
}
function attach(path){
 let arr=cur.files||=[];if(arr.length>=5)return notice('每条消息最多附加 5 个文件');if(!arr.includes(path))arr.push(path);
 keep();paint();sheet.close()
}
function addFile(){
 openSheet('添加附件');entry('从手机导入',()=>{sheet.close();Phone.pick(pathOf(cur))},'clip');entry('从项目选择',()=>browse(''),'folder');
 el(inside,'p','导入文件会复制到当前项目的“附件”目录。每个文件最多 8 MB。发送时附上图片或文本，其他格式提供文件路径。')
}
function showFiles(d){
 if(view!=='files'||d.path!==focusPath)return;
 inside.replaceChildren();el(inside,'p',['~/work',activeBase,d.path].filter(Boolean).join('/'));let a=bar();
 if(choosing){
  button(a,'在此开始对话',()=>{sheet.close();blank(focusPath)},'on');
  button(a,'新建项目',()=>nameBox('新建项目','',name=>request('mkdir',{name,project:focusPath}),()=>browse(focusPath,true)))
 }else{
  button(a,'导入文件',()=>{sheet.close();Phone.pick(pathOf(cur))});
  button(a,'切换项目',()=>browse('',true));button(a,'Git 更改',changes)
 }
 let count=0;
 for(let item of d.items){
  if(choosing&&!item.folder)continue;
  let path=[d.path,item.name].filter(Boolean).join('/');count++;
  entry(item.name,()=>{if(item.folder)browse(path,choosing);else{view='preview';request('preview',{path})}},item.folder?'folder':'doc',item.folder?'›':(item.size/1024).toFixed(1)+' KB')
 }
 if(!count)el(inside,'p',choosing?'此处暂无子目录':'目录为空');if(d.more)el(inside,'small','仅显示前 500 项')
}
function changes(){openSheet('Git 更改',menu,'git');el(inside,'p','正在读取…');request('git')}
function incoming(d){
 if(d.t==='notice')notice(d.text);
 if(d.t==='created'){sheet.close();blank(d.path);notice('项目已创建')}
 if(d.t==='attached'){if(d.project===pathOf(cur)&&!busy)attach(d.path);else notice('文件已保存到项目')}
 if(d.t==='listing')showFiles(d);
 if(d.t==='preview'&&view==='preview'){
  openSheet(d.path.split('/').pop(),()=>browse(focusPath),'preview');let a=bar();
  button(a,'添加到消息',()=>attach(d.path),'on');button(a,'另存到手机',()=>request('download',{path:d.path}));
  if(d.text!=null){button(a,'复制',()=>Phone.copy(d.text));el(inside,'pre',d.text);if(d.more)el(inside,'small','预览仅显示前 64 KB')}else el(inside,'p','此格式暂未提供文本预览。')
 }
 if(d.t==='changes'&&view==='git'){
  inside.replaceChildren();el(inside,'pre',d.status||'当前目录没有可读取的 Git 仓库');
  for(let [key,label] of [['staged','已暂存'],['diff','未暂存']])if(d[key]){
   el(inside,'h3',label);let pre=el(inside,'pre');for(let line of d[key].split('\n'))el(pre,'div',line,line.startsWith('+')?'plus':line.startsWith('-')?'minus':'')
  }
  if(d.status)el(inside,'small','每项最多显示 48 KB。新文件仅列出文件名。')
 }
 return false
}
function submit(text,files=[],retry=false){
 if(!online||busy||(!text&&!files.length))return;
 if(paused){notice('队列已暂停，请先恢复');dashboard();return}
 let cfg=chosen();if(!retry){cur.files=[];cur.draft='';input.value='';sizeInput()}
 input.blur();text=text||'请查看附件并简要说明内容。';sessions=[cur,...sessions.filter(x=>x!==cur)];cur.updated=Date.now();cur.archived=false;
 if(cfg.model){cur.choice=cur.model=cfg.model;cur.level=cfg.effort}
 const access=takeAccess();save();dispatchMessage({text,files,thread:cur.thread,qid:unique(),...cfg,...access})
}
$('#query').oninput=historyList;$('#history').onclick=()=>{archived=false;$('#query').value='';historyList();drawer.showModal();$('#close').focus()};
$('#new').onclick=()=>blank();$('#close').onclick=()=>drawer.close();$('#more').onclick=menu;$('#attach').onclick=addFile;
projectBtn.onclick=()=>online?browse('',true):notice('请先连接');$('#browse').onclick=()=>online?browse(''):notice('请先连接');
input.oninput=()=>{sizeInput();cur.draft=input.value;keep()};
input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&(e.ctrlKey||settings.enter)){e.preventDefault();if(busy)enqueue();else $('form').requestSubmit()}};
document.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>fill(input.value+ b.dataset.q));
$('form').onsubmit=e=>{e.preventDefault();if(busy){stopRun(cur);return}submit(input.value.trim(),cur.files||[])};
main.onscroll=()=>{$('#bottom').hidden=main.scrollHeight-main.scrollTop-main.clientHeight<200;$('#bottom').style.bottom=($('footer').offsetHeight+8)+'px'};
$('#bottom').onclick=scroll;
function importText(text){
 if(busy||sheet.open||drawer.open||panel.open){
  sessions.unshift({messages:[],uid:Date.now().toString(36),updated:Date.now(),draft:text,project:pathOf(cur)});save();historyList();notice('分享的内容已保存在历史对话的草稿里');return
 }
 blank();fill(text);notice('已放入草稿，确认后发送')
}
if(Phone.history()&&localStorage.sessions)localStorage.removeItem('sessions');
