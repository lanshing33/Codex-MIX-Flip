'use strict';
const $=q=>document.querySelector(q),chat=$('#chat'),input=$('#input'),state=$('#state'),send=$('#send'),modal=$('#approve'),drawer=$('#drawer'),main=$('main');
document.documentElement.classList.toggle('dark',Phone.dark());const paths={menu:'M3 6H21M3 12H15M3 18H21',new:'M12 5V19M5 12H19',terminal:'M4 5L11 12L4 19M13 19H21',folder:'M3 6Q3 4 5 4H10L13 7H20Q22 7 22 9V18Q22 20 20 20H5Q3 20 3 18ZM3 10H22',code:'M7 7L2 12L7 17M17 7L22 12L17 17M14 4L10 20',check:'M3 3H21V17H3ZM8 21H16M12 17V21M8 10L11 13L16 7',close:'M6 6L18 18M6 18L18 6',send:'M12 5V20M5 12L12 5L19 12',stop:'M6 6H18V18H6Z',copy:'M8 8H20V21H8ZM4 16H3V3H15V4'};
function icon(n){return '<svg viewBox="0 0 24 24"><path d="'+paths[n]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)));
let sessions=JSON.parse(Phone.history()||localStorage.sessions||'[]'),cur=sessions[0]||{messages:[]},online=false,busy=false,pending=[],elements=new Map();
function save(){try{Phone.storeHistory(JSON.stringify(sessions))}catch{$('#foot').textContent='本机历史记录空间已满'}}
function update(){controls();paint();paintAccess();
 send.innerHTML=icon(busy?'stop':'send');send.disabled=!online;send.setAttribute('aria-label',busy?'停止':'发送');
 $('#actions').hidden=!busy;
 state.textContent=online?(busy?(runs[cur.uid]?.phase||(paused?'队列已暂停':cur.sending?'发送中':'排队中')):(Object.keys(runs).length?'运行 '+Object.keys(runs).length:'已就绪')):'点击重连';
 $('#foot').textContent=busy?(paused&&!runs[cur.uid]?'队列已暂停，点上方状态恢复':cur.sending?'正在发送…':'正在处理…'):'';
 $('#welcome').hidden=cur.messages.length>0
}
function back(){if(sheet.open){previous();return true}if(panel.open){panel.close();return true}if(modal.open){decide(false);return true}if(drawer.open){drawer.close();return true}return false}
function scroll(){main.scrollTop=main.scrollHeight}
function inline(parent,s){
 for(let part of s.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(https:\/\/[^\s)]+\))/g)){
  if(part.startsWith('**')&&part.endsWith('**')&&part.length>4)el(parent,'b',part.slice(2,-2));
  else if(part.startsWith('`')&&part.endsWith('`')&&part.length>2)el(parent,'code',part.slice(1,-1));
  else if(/^\[.+\]\(https:\/\//.test(part)){
   let pos=part.indexOf(']('),url=part.slice(pos+2,-1);
   let a=el(parent,'a',part.slice(1,pos)+' ↗');a.href=url;a.onclick=e=>{e.preventDefault();question('在浏览器打开链接',url,'打开',()=>Phone.browseUrl(url))}
  }else mathText(parent,part)
 }
}
function format(parent,s){
 parent.replaceChildren();let lines=s.split('\n'),i=0;
 let cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim());
 while(i<lines.length){
  let line=lines[i++],h=line.match(/^#{1,5}\s+(.+)$/);
  if(line.startsWith('```')){
   let code=[];while(i<lines.length&&!lines[i].startsWith('```'))code.push(lines[i++]);i++;
   let a=el(parent,'div','','snippet'),r=el(a,'div','','row');el(r,'small',line.slice(3).trim()||'代码');
   button(r,'复制代码',()=>Phone.copy(code.join('\n')),'copy','copy');highlight(el(a,'pre'),code.join('\n'));continue
  }
  if(h){inline(el(parent,'h4'),h[1]);continue}
  if(line.includes('|')&&lines[i]?.includes('|')&&cells(lines[i]).every(c=>/^:?-{2,}:?$/.test(c))){
   i++;let wrap=el(parent,'div','','gridwrap'),table=el(wrap,'table');
   let renderRow=(v,t)=>{let tr=el(table,'tr');for(let c of cells(v))inline(el(tr,t),c)};
   renderRow(line,'th');while(i<lines.length&&lines[i].includes('|'))renderRow(lines[i++],'td');continue
  }
  if(!line.trim()){if(i<lines.length)el(parent,'div','','space');continue}
  let block=el(parent,line.startsWith('> ')?'blockquote':'div');inline(block,line.replace(/^> /,'').replace(/^[-*] /,'• '))
 }
}

function draw(m){
 let e=document.createElement(m.role==='log'?'details':'article');e.className=m.role;
 if(m.role==='log'){let h=document.createElement('summary'),p=document.createElement('pre');h.textContent=m.label;p.textContent=m.text;e.append(h,p)}
 else e.textContent=m.text;
 chat.append(e);elements.set(m,e);
 decorate(e,m);if(m.role==='ai'){let b=document.createElement('button');b.className='copy';b.innerHTML=icon('copy')+'复制';b.onclick=()=>Phone.copy(m.text);chat.append(b);format(e,m.text)}
}
function add(role,text,extra={}){let m={role,text,...extra};cur.messages.push(m);draw(m);save();if(role==='user'||main.scrollHeight-main.clientHeight-main.scrollTop<230)scroll();return m}
function show(x){clearAccess();modal.close();cur=x;remember();syncCurrent();input.value=cur.draft||'';sizeInput();elements.clear();chat.replaceChildren();cur.messages.forEach(draw);update();scroll()}
function transmit(data){Phone.send(JSON.stringify({uid:cur.uid,...data}))}
function confirmNext(){if(!pending.length)return;modal.dataset.run=pending[0].runId;let d=pending[0];$('#title').textContent=d.label;$('#command').textContent=d.text;modal.showModal()}
function decide(ok){let d=pending.shift();if(!d)return;modal.close();add('log',d.text,{label:ok?'已允许 · '+d.label:'已拒绝'});transmit({t:'answer',runId:d.runId,n:d.n,approvedCommand:d.kind==='terminal'?d.text:undefined,ok});}
$('#deny').onclick=()=>decide(false);$('#yes').onclick=()=>decide(true);modal.oncancel=e=>{e.preventDefault();decide(false)};
