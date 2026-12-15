"""Termux task supervisor. One isolated CLI worker per active conversation."""
import os, sys, socket, threading, queue, json, subprocess, time, uuid, pathlib, fcntl

HOME = pathlib.Path.home()
os.umask(0o077)
events = queue.Queue()
workers = {}
journal = {}
active = {}
waiting = {}
seq = 0
client = None
catalog = None
limit = 3
paused = False

def write(sock, data):
    sock.sendall((json.dumps(data, ensure_ascii=False)+'\n').encode())

def pump(sock, source):
    try:
        with sock.makefile('r', encoding='utf8') as lines:
            for line in lines:
                events.put((source, sock, json.loads(line)))
    except (OSError, ValueError):
        pass
    finally:
        events.put((source, sock, None))

def start(fn, *args):
    threading.Thread(target=fn, args=args, daemon=True).start()

def attach(port, key):
    s = socket.create_connection(('127.0.0.1', int(port)), 5)
    s.sendall((key+'\n').encode())
    s.settimeout(None)
    events.put(('connect', s, {}))
    start(pump, s, 'ui')

def listener(server):
    while True:
        conn, _ = server.accept()
        with conn:
            try:
                conn.settimeout(3)
                port, key = json.loads(conn.recv(512))
                attach(port, key)
            except (ValueError, OSError):
                pass

def emit(event, uid='', retain=False):
    global seq, client
    packet = dict(event, uid=uid)
    if retain:
        seq += 1
        packet['serial'] = epoch + str(seq)
        journal[packet['serial']] = packet
    if client:
        try:
            write(client, packet)
        except OSError:
            client.close()
            client = None

def status():
    emit(dict(t='runs', runs=active, queues=waiting, capacity=limit, paused=paused))

def spawn(uid, command=None):
    local, child = socket.socketpair()
    proc = subprocess.Popen([sys.executable, str(HOME/'bridge.py'), 'worker', str(child.fileno())],
                            pass_fds=(child.fileno(),))
    child.close()
    workers[uid] = [local, proc, command]
    start(pump, local, uid)

def retire(uid):
    if uid in workers:
        s, proc, _ = workers.pop(uid)
        try:
            s.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
        s.close()
        start(proc.wait)

def schedule():
    for uid, jobs in list(waiting.items()):
        if paused or not jobs or uid in active or len(active) >= limit:
            continue
        job = jobs.pop(0)
        profile=dict(dual=job.get('dual') is True and job.get('root') is True,viaTermux=job.get('viaTermux') is True and job.get('root') is True,root=job.get('root') is True and job['t']=='send',auto=job.get('auto') is True and job['t']=='send',qid=job.get('qid',''))
        active[uid] = dict(**profile,runId=uuid.uuid4().hex,started=int(time.time()*1000), phase='启动中', project=job.get('project',''))
        emit(dict(t='started',runId=active[uid]['runId'],**profile, text=job['text'], files=job.get('files',[]), model=job.get('model'), effort=job.get('effort')),uid,True)
        try:spawn(uid,job)
        except OSError:
            finish(uid,dict(t='error',text='无法启动任务进程'))
            return
    status()

def finish(uid, data):
    run = active.pop(uid)
    retire(uid)
    if run['phase']=='停止中':
        data = dict(t='stopped')
    if data['t']!='end':
        waiting.pop(uid,None)
    emit(dict(data,qid=run['qid'],runId=run['runId']),uid,True)
    schedule()

def dispatch(uid,request,ok):
    run=active[uid]
    n=request['n']
    use_termux=run['dual'] and (request.get('route')=='termux' or client is None)
    if ok and run['root'] and not run['viaTermux'] and not use_termux and request.get('kind')=='terminal':
        if client is None:
            finish(uid,dict(t='error',text='Root 通道已断开，命令未执行'))
            return
        run.setdefault('inflight',[]).append(n)
        emit(dict(t='rootExec',qid=run['qid'],runId=run['runId'],n=n,text=request['text']),uid)
    else:
        write(workers[uid][0],dict(t='answer',n=n,ok=ok,useTermux=use_termux))
    status()

def command(d):
    global paused
    t = d.get('t')
    uid = d.get('uid','')
    if t=='ack':
        journal.pop(d.get('serial'),None)
    elif t=='status':
        status()
    elif t=='sync':
        emit(dict(t='ready'))
        if catalog:
            emit(catalog)
        for packet in list(journal.values()):
            emit(packet,packet['uid'])
        status()
    elif t=='pause':
        paused=bool(d.get('paused'))
        schedule()
    elif t=='exit':
        if not active and not any(waiting.values()):
            emit(dict(t='bye'))
            return False
        emit(dict(t='notice',text='请先停止运行中的任务'))
    elif t in ('send','compact'):
        if not uid or not uid.isalnum() or uid in ('ui','connect','meta'):
            emit(dict(t='rejected',qid=d.get('qid'),text='对话标识无效'),uid)
            status()
            return True
        jobs = waiting.setdefault(uid,[])
        if len(jobs)>=12:
            emit(dict(t='rejected',qid=d.get('qid'),text='该对话队列已满'),uid)
            status()
        else:
            if uid in active and active[uid].get('thread'):d['thread']=active[uid]['thread']
            jobs.append(d)
            emit(dict(t='accepted',qid=d.get('qid')),uid)
            schedule()
    elif t=='cancel':
        jobs=waiting.get(uid,[])
        waiting[uid]=[j for j in jobs if j.get('qid')!=d.get('qid')]
        status()
    elif t=='rootResult':
        run=active.get(uid)
        if run and run['root'] and d.get('runId')==run['runId'] and d.get('n') in run.get('inflight',[]) and run['phase']!='停止中':
            run['inflight'].remove(d['n'])
            write(workers[uid][0],d)
    elif t in ('stop','answer','steer'):
        if uid in active:
            run=active[uid]
            if d.get('runId')!=run['runId']:
                status()
                return True
            if t=='stop':
                run.pop('pending',None)
                waiting.pop(uid,None)
                run['phase']='停止中'
                if workers[uid][2] is not None:
                    finish(uid,dict(t='stopped'))
                    return True
                start(expire,uid,workers[uid][0])
            elif t=='answer':
                if not any(p['n']==d.get('n') for p in run.get('pending',[])):
                    status()
                    return True
                request=next(p for p in run['pending'] if p['n']==d['n'])
                run['pending']=[p for p in run.get('pending',[]) if p['n']!=d['n']]
                run['phase']='等待确认' if run['pending'] else '执行中'
                dispatch(uid,request,d.get('ok') is True)
                return True
            elif workers[uid][2] is not None:
                emit(dict(t='notice',text='启动中，请稍后再引导'))
                return True
            write(workers[uid][0],d)
            status()
    elif t in ('catalog','usage','upload','ls','mkdir','preview','git','download'):
        write(workers['meta'][0],d)
    return True

def expire(uid,s):
    time.sleep(8)
    events.put((uid,s,None))

def main():
    global client, catalog, epoch
    epoch = uuid.uuid4().hex+'-'
    port,key=sys.argv[1:3]
    path=str(HOME/'.cx-mobile.sock')
    lock=open(path+'.lock','a')
    try:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError:
        with socket.socket(socket.AF_UNIX) as proxy:
            proxy.connect(path)
            write(proxy,[port,key])
        return
    pathlib.Path(path).unlink(missing_ok=True)
    server=socket.socket(socket.AF_UNIX)
    server.bind(path)
    server.listen()
    start(listener,server)
    attach(port,key)
    spawn('meta')
    try:
        while True:
            try:
                source,s,d=events.get(timeout=300)
            except queue.Empty:
                if not client and not active and not journal and not any(waiting.values()):
                    break
                continue
            if source=='connect':
                if client:
                    try:client.shutdown(socket.SHUT_RDWR)
                    except OSError:pass
                for uid in list(active):
                    if active[uid].get('inflight'):
                        finish(uid,dict(t='error',text='Root 命令执行期间连接中断，请核实执行结果。'))
                client=s
                emit(dict(t='hello'))
            elif source=='ui':
                if s is not client:
                    continue
                if d is None:
                    client=None
                    for uid in list(active):
                        if active[uid].get('inflight'):
                            finish(uid,dict(t='error',text='Root 命令连接中断，未自动重试'))
                else:
                    try:
                        if not command(d):
                            break
                    except OSError:
                        emit(dict(t='notice',text='工作进程已退出'))
            elif source in workers and workers[source][0] is s:
                if source=='meta':
                    if d is None:
                        retire(source)
                        catalog=None
                        emit(dict(t='notice',text='请检查 Termux 中的 Codex CLI'))
                        time.sleep(3)
                        spawn(source)
                    elif d['t']!='ready':
                        if d['t']=='catalog':
                            catalog=d
                        emit(d)
                    continue
                uid=source
                run=active[uid]
                if d is None:
                    finish(uid,dict(t='error',text='工作进程断开，未自动重试'))
                elif d['t']=='catalog' and workers[uid][2] is not None:
                    job=workers[uid][2]
                    workers[uid][2]=None
                    run['phase']='执行中'
                    try:write(s,job)
                    except OSError:
                        finish(uid,dict(t='error',text='任务启动中断'))
                        continue
                    status()
                elif d['t']=='confirm':
                    if run['phase']=='停止中':
                        dispatch(uid,d,False)
                        continue
                    if run['auto'] and d.get('kind') in ('terminal','operation'):
                        emit(dict(t='autoLog',root=run['root'] and d['kind']=='terminal',text=d['text']),uid,True)
                        dispatch(uid,d,True)
                        continue
                    run.setdefault('pending',[]).append(d)
                    run['phase']='等待确认'
                    status()
                elif d['t'] in ('end','error','stopped'):
                    finish(uid,d)
                elif d['t'] not in ('ready','catalog'):
                    if d['t']=='thread':
                        for item in waiting.get(uid,[]):
                            item['thread']=d['id']
                        run['thread']=d['id']
                    emit(d,uid,d['t']!='delta')
    finally:
        for uid in list(workers):
            retire(uid)
        server.close()
        pathlib.Path(path).unlink(missing_ok=True)

if __name__=='__main__':
    main()
