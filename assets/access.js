'use strict';
const defaults=()=>localStorage.engineering==='1'?{root:true,auto:true,dual:true,viaTermux:false}:{root:false,auto:false};
let nextAccess=defaults();
function profileName(p){
 return (p?.dual?'双 Root':p?.root?(p.viaTermux?'Root · Termux':'Root · 应用'):'普通')+' · '+(p?.auto?'全自动':'逐次确认')
}
function clearAccess(){nextAccess=defaults()}
function takeAccess(){const p=nextAccess;clearAccess();return p}
function paintAccess(){
 const p=runs[cur.uid]||nextAccess;
 const b=$('#access');b.textContent=profileName(p);b.classList.toggle('raised',!!p.root||!!p.auto);
 b.setAttribute('aria-label','权限与执行 '+profileName(p));
 $('#enqueue').textContent=nextAccess.root||nextAccess.auto?'排队 · '+profileName(nextAccess):'排队发送'
}
function accessMenu(){
 const draft={...nextAccess},target=cur;
 function drawChoices(){
  openSheet('权限与执行',null,'access');
  const run=runs[target.uid];
  if(run)el(inside,'p','当前任务 '+profileName(run)+'。以下设置只用于下一条排队消息。');
  el(inside,'h3','执行身份');
  function choice(label,active,select,info){
   const b=entry(label,()=>{select();drawChoices()},active?'tick':'tune',info);
   b.classList.toggle('chosen',active);b.setAttribute('aria-pressed',String(active))
  }
  choice('双 Root',!!draft.dual,()=>{draft.root=true;draft.dual=true;draft.viaTermux=false},'应用和 Termux');
  choice('普通用户',!draft.root,()=>{draft.dual=false;draft.root=false;draft.viaTermux=false},'Termux');
  choice('Root · Termux',draft.root&&!draft.dual&&!!draft.viaTermux,()=>{draft.dual=false;draft.root=true;draft.viaTermux=true},'Termux 授权');
  choice('Root 超级用户',draft.root&&!draft.dual&&!draft.viaTermux,()=>{draft.dual=false;draft.root=true;draft.viaTermux=false},'应用授权');
  if(draft.dual)el(inside,'p','应用和 Termux 分别申请 Root，每条命令只执行一次。全自动时 CLI 使用完整访问权限。');
  else if(draft.root)el(inside,'p','仅终端命令以 UID 0 运行。请在 SukiSU 中授权「'+(draft.viaTermux?'Termux':'Codex 终端')+'」。拒绝授权将结束本次任务。');
  el(inside,'h3','任务执行');
  choice('逐次确认',!draft.auto,()=>draft.auto=false,'运行前审批');
  choice('全自动',draft.auto,()=>draft.auto=true,'连续执行');
  el(inside,'p',draft.auto?'自动执行命令和文件修改，保留操作记录。需要登录或补充信息时仍会询问。':'每条终端命令都会展示完整内容，允许一次或拒绝。');
  const apply=()=>{if(target!==cur)return;nextAccess={...draft};sheet.close();paintAccess()};
  const confirm=()=>{
   if(!draft.auto&&!draft.root)return apply();
   question('仅授权下一条任务',profileName(draft)+'。'+(draft.root?'超级用户命令可以读取私人数据、修改系统或删除文件。':'命令可访问 Termux 有权读写的文件和网络。')+(draft.auto?'AI 将自行执行命令，无需逐条批准。请核实任务内容和附件来源。':'请仔细审阅每条命令。')+'停止任务会阻止后续操作，已完成的更改仍会保留。','确认使用',apply,drawChoices)
  };
  button(inside,'应用于下一条消息',confirm,'yes');
  const enabled=localStorage.engineering==='1';
  button(inside,enabled?'恢复普通默认设置':'默认使用双 Root · 全自动',()=>{
   if(enabled){localStorage.removeItem('engineering');clearAccess();sheet.close();paintAccess();return}
   question('启用工程机默认设置','后续任务默认使用双 Root 和全自动审批，允许系统级修改。新对话和重新打开应用后持续生效。','设为默认',()=>{
    localStorage.engineering='1';clearAccess();sheet.close();paintAccess()
   },drawChoices)
  })
 }
 drawChoices()
}
$('#access').onclick=accessMenu;