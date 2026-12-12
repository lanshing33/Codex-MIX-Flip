const panel=$('#panel'),body=$('#body'),refresh=$('#refresh'),levels={none:'关闭',minimal:'最低',low:'低',medium:'中',high:'高',xhigh:'超高',max:'最大',ultra:'极致',persistent:'持续'};
Object.assign(paths,{down:'M6 9L12 15L18 9',usage:'M4 19V13M12 19V5M20 19V9',tick:'M4 12L9 17L20 6',refresh:'M20 11A8 8 0 1 0 18 17M20 5V11H14',tune:'M3 7H9M13 7H21M3 17H13M17 17H21M9 4V10M17 14V20'});
let catalog=[],pref=JSON.parse(localStorage.prefs||'{}'),mode='',limits=null,stats=null,stamp='',waiting=new Set(),timer,activeDay='';
function el(parent,tag,txt='',cl=''){let e=document.createElement(tag);e.textContent=txt;e.className=cl;parent.append(e);return e}
function row(parent,label,value){let r=el(parent,'div','','row');el(r,'span',label);el(r,'b',value);return r}
function chip(b,label,logo=''){b.replaceChildren();if(logo)b.insertAdjacentHTML('beforeend',icon(logo));el(b,'span',label);if(b.id!=='quota')b.insertAdjacentHTML('beforeend',icon('down'))}
function currentModel(){return catalog.find(a=>a.model===(cur.choice||cur.model||pref.model))||catalog.find(a=>a.default)||catalog[0]}
function effortFor(a){let v=cur.level||pref[a.model];return a.levels.includes(v)?v:a.effort||a.levels[0]}
function chosen(){let a=currentModel();return a?{model:a.model,effort:effortFor(a)}:{}}
function controls(){
 let a=currentModel(),e=a&&effortFor(a);
 chip($('#models'),a?.name||'模型');chip($('#efforts'),levels[e]||e||'思考强度','tune');chip($('#quota'),'用量','usage');
 $('#models').disabled=busy||!online;$('#efforts').disabled=busy||!online||!a?.levels.length;
}
function pick(a,e){
 cur.choice=pref.model=a.model;cur.level=pref[a.model]=e;
 localStorage.prefs=JSON.stringify(pref);save();controls();panel.close()
}
function options(){
 let a=currentModel();body.replaceChildren();
 if(!a){el(body,'p',waiting.has('model/list')?'正在读取模型…':'暂未获取模型，点击右上角刷新。','card');return}
 const isModel=mode==='models';
 el(body,'small',isModel?'选择后从下一条消息开始使用。':a.name);
 for(let item of isModel?catalog:a.levels){
  let on=isModel?a===item:item===effortFor(a);
  let b=el(body,'button',isModel?item.name:(levels[item]||item),'option'+(on?' selected':''));
  if(on)b.insertAdjacentHTML('beforeend',icon('tick'));
  else if(isModel?item.default:item===a.effort)el(b,'small','默认');
  b.onclick=()=>{if(isModel){let old=pref[item.model];pick(item,item.levels.includes(old)?old:item.effort||item.levels[0])}else pick(a,item)}
 }
}
const fmt=n=>Number.isFinite(n)?n.toLocaleString('zh-CN'):'—';
function meter(box,title,p,detail){
 let r=el(box,'div','','meter');row(r,title,p+'%');let t=el(r,'div','','track'),b=el(t,'div');b.style.width=Math.min(100,Math.max(0,p))+'%';el(r,'small',detail)
}
function period(m){return m===10080?'每周':!m?'当前':m%1440===0?m/1440+' 天':m%60===0?m/60+' 小时':m+' 分钟'}
function usage(){
 const keep=panel.scrollTop;body.replaceChildren();
 const note=(id)=>waiting.has(id)?'正在读取…':online?'暂未获取数据，请刷新重试。':'请先连接 Codex。';
 let a=limits?.limits;
 el(body,'h3','剩余额度'+(a?.planType?' · '+({team:'团队版',plus:'Plus',pro:'Pro',business:'商业版'}[a.planType]||a.planType):''));
 if(!a)el(body,'p',note('account/rateLimits/read'),'card');
 else{
  let records=[a,...Object.values(limits.extra||{}).filter(x=>x.limitId!==a.limitId)];
  for(let v of records){
   let box=el(body,'div','','card');
   if(v!==a)el(box,'b',v.limitName||v.limitId);
   for(let w of [v.primary,v.secondary])if(Number.isFinite(w?.usedPercent)){
    let when=w.resetsAt?new Date(w.resetsAt*1000).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})+' 重置':'重置时间未提供';
    meter(box,period(w.windowDurationMins)+'额度',Math.max(0,Math.round((100-w.usedPercent)*10)/10),when)
   }
   if(!v.primary&&!v.secondary)el(box,'small','暂无周期额度数据');
   if(v.credits?.balance!=null)row(box,'点数余额',v.credits.balance);
   if(v===a&&Number.isFinite(limits.resets))row(box,'可用重置次数',limits.resets);
   if(v===a&&limits.allowed===false)el(box,'p','当前常规额度受限')
  }
 }
 let u=cur.tokens;
 if(cur.thread||u){
  el(body,'h3','当前对话');let box=el(body,'div','','card');
  if(u?.total){
   let t=u.total;
   if(u.modelContextWindow>0&&u.last?.totalTokens!=null)meter(box,'上下文占用',Math.round(u.last.totalTokens/u.modelContextWindow*1000)/10,fmt(u.last.totalTokens)+' / '+fmt(u.modelContextWindow)+' 词元');
   for(let [name,key] of [['累计词元','totalTokens'],['输入','inputTokens'],['其中缓存命中','cachedInputTokens'],['输出','outputTokens'],['其中推理','reasoningOutputTokens']])row(box,name,fmt(t[key]))
  }else el(box,'small','收到下一次用量更新后显示。')
 }
 el(body,'h3','账号用量');let s=stats?.summary;
 if(!s)el(body,'p',note('account/usage/read'),'card');
 else{
  let box=el(body,'div','','card');
  row(box,'累计词元',fmt(s.lifetimeTokens));row(box,'单日峰值',fmt(s.peakDailyTokens));
  if(s.currentStreakDays!=null)row(box,'连续使用',fmt(s.currentStreakDays)+' 天');
  let days=(stats.days||[]).filter(d=>Number.isFinite(d.tokens)).sort((x,y)=>x.startDate.localeCompare(y.startDate)).slice(-7);
  if(days.length){
   el(body,'h3','最近有记录的日期');let q=el(body,'div','','card'),caption=row(q,'',''),bars=el(q,'div','','bars'),peak=Math.max(1,...days.map(d=>d.tokens));
   for(let d of days){
    let b=el(bars,'button');el(b,'i').style.height=Math.max(2,Math.round(d.tokens/peak*80))+'px';el(b,'span',d.startDate.slice(5).replace('-','/'));
    b.onclick=()=>{activeDay=d.startDate;for(let child of bars.children)child.classList.toggle('selected',child===b);caption.firstChild.textContent=d.startDate;caption.lastChild.textContent=fmt(d.tokens)+' 词元'}
   }
   let idx=days.findIndex(x=>x.startDate===activeDay);bars.children[idx<0?days.length-1:idx].click()
  }
 }
 if(stamp)el(body,'small','更新于 '+stamp+' · 重置时间按手机时区显示');
 panel.scrollTop=keep
}
function render(){if(!panel.open)return;refresh.disabled=!online||waiting.size>0;mode==='quota'?usage():options()}
function fetchPanel(){
 clearTimeout(timer);waiting.clear();if(!online){render();return}
 if(mode==='quota'){limits=stats=null;stamp='';waiting=new Set(['account/rateLimits/read','account/usage/read']);transmit({t:'usage'})}
 else{waiting.add('model/list');transmit({t:'catalog'})}
 render();timer=setTimeout(()=>{waiting.clear();render()},18000)
}
for(let k of ['models','efforts','quota'])$('#'+k).onclick=()=>{
 mode=k;$('#heading').textContent={models:'选择模型',efforts:'思考强度',quota:'额度与用量'}[k];refresh.hidden=k==='efforts';panel.showModal();panel.scrollTop=0;
 if(k==='quota'||!catalog.length)fetchPanel();else render()
};
refresh.innerHTML=icon('refresh');refresh.onclick=fetchPanel;$('#dismiss').onclick=()=>panel.close();
panel.onclose=()=>{clearTimeout(timer);waiting.clear()};
panel.onclick=e=>{if(e.target===panel&&e.clientY<panel.getBoundingClientRect().top)panel.close()};
function handle(d){
 if(d.t==='catalog'){catalog=d.items;waiting.delete('model/list');controls()}
 else if(d.t==='limits'){limits=d;waiting.delete('account/rateLimits/read')}
 else if(d.t==='usage'){stats=d;waiting.delete('account/usage/read')}
 else if(d.t==='tokens'){let x=sessions.find(x=>x.thread===d.thread);if(x){x.tokens=d.usage;save()}}
 else if(d.t==='unavailable')waiting.delete(d.part);
 else if(d.t==='routed'){add('log',d.model,{label:'本次实际模型'});return}
 else return;
 if(['limits','usage'].includes(d.t))stamp=new Date().toLocaleTimeString('zh-CN',{hour12:false});render()
}
