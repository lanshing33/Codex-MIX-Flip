import json, os, socket, subprocess, sys, tempfile, shutil
from pathlib import Path
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
    home=Path(folder)
    (home/'work').mkdir()
    for f in ['manager.py','bridge.py']:
        shutil.copy(root/f,home/f)
    fake=home/'codex'
    fake.write_text('#!'+sys.executable+'\n'+"""
import sys,json
def send(**d):print(json.dumps(d),flush=True)
missing=False
for line in sys.stdin:
 d=json.loads(line)
 if 'id' not in d:continue
 m=d.get('method')
 result={}
 if m=='thread/start' or m=='thread/resume':result={'thread':{'id':'test'}}
 if m=='turn/start':
  result={'turn':{'id':'turn'}}
  missing=d['params']['input'][0]['text']=='lost-end'
 if m=='thread/read':
  result={'thread':{'turns':[{'id':'turn','status':'completed','items':[]}]}}
 send(id=d['id'],result=result)
 if m=='turn/start' and not missing:
  send(id=90,method='item/tool/call',params={'tool':'phone_terminal','arguments':{'command':'pwd'}})
 if m in ['turn/interrupt',None,'thread/compact/start']:
  send(method='turn/completed',params={'threadId':'test','turn':{'status':'completed'}})
""")
    fake.chmod(0o700)
    env=dict(os.environ,HOME=folder,PATH=folder+':'+os.environ['PATH'])
    server=socket.socket()
    server.bind(('127.0.0.1',0))
    server.listen()
    server.settimeout(10)
    def send(t,uid='a',**kw):
        s.sendall((json.dumps(dict(t=t,uid=uid,**kw))+'\n').encode())
    def wait(t,match=lambda d:True):
        for line in stream:
            d=json.loads(line)
            if d['t']==t and match(d):return d
        raise EOFError
    def connect():
        global s,stream
        proc=subprocess.Popen([sys.executable,str(home/'manager.py'),str(server.getsockname()[1]),'test'],env=env,cwd=home)
        s,_=server.accept()
        s.settimeout(8)
        stream=s.makefile()
        assert stream.readline().strip()=='test'
        wait('hello')
        send('sync')
        wait('ready')
        return proc
    p=connect()
    try:
        wait('catalog')
        send('pause',paused=True)
        send('send',text='test')
        assert not wait('runs',lambda d:d['queues'].get('a'))['runs']
        send('pause',paused=False)
        first=wait('started')
        send('ack',serial=first['serial'])
        wait('runs',lambda d:d['runs'].get('a',{}).get('pending'))
        send('send',text='next',qid='2')
        send('send','b',text='parallel')
        runs=wait('runs',lambda d:len(d['runs'])==2 and d['queues']['a'])['runs']
        send('steer',text='more',runId=runs['a']['runId'])
        assert wait('steered')['text']=='more'
        stream.close()
        s.close()
        connect().wait(timeout=5)
        assert wait('runs')['runs']['a']['pending'][0]['n']==90
        send('stop','b',runId=runs['b']['runId'])
        assert wait('stopped')['uid']=='b'
        send('answer',n=90,ok=True,runId=runs['a']['runId'])
        assert '退出码 0' in wait('output')['text']
        wait('end')
        assert wait('started')['text']=='next'
        current=wait('runs',lambda d:d['runs'].get('a',{}).get('pending'))['runs']['a']
        send('answer',n=90,ok=True,runId=runs['a']['runId'])
        assert wait('runs')['runs']['a']['pending']
        send('answer',n=90,ok=False,runId=current['runId'])
        wait('end')
        send('compact',thread='test',text='compact')
        wait('end')
        send('send',text='automatic',auto=True,qid='auto')
        assert wait('autoLog')['text']=='pwd'
        assert '退出码 0' in wait('output')['text']
        wait('end')
        for auto in (False,True):
            send('send',text='mock root',auto=auto,root=True,qid='qa')
            if not auto:
                r=wait('runs',lambda d:d['runs'].get('a',{}).get('pending'))['runs']['a']
                assert r['pending'][0]['kind']=='terminal'
                send('answer',n=90,ok=True,runId=r['runId'])
            else:
                assert wait('autoLog')['root']
            req=wait('rootExec')
            assert req['text']=='pwd' and req['qid']=='qa'
            send('rootResult',n=90,runId='stale',authorized=True,code=0,text='ignored')
            send('rootResult',n=90,runId=req['runId'],authorized=True,code=0,text='verified')
            assert 'verified' in wait('output')['text']
            wait('end')
        send('send',text='no authorization',auto=True,root=True,qid='reject')
        req=wait('rootExec')
        send('rootResult',n=90,runId=req['runId'],authorized=False,code=1,text='denied')
        assert '授权失败' in wait('error')['text']
        send('send',text='ordinary again')
        r=wait('runs',lambda d:d['runs'].get('a',{}).get('pending'))['runs']['a']
        assert not r['root'] and not r['auto']
        send('answer',n=90,ok=False,runId=r['runId'])
        wait('end')
        send('send',text='lost-end',qid='lost')
        wait('started',lambda d:d['qid']=='lost')
        send('send',text='after-lost-end',qid='second',root=True,dual=True,auto=True)
        wait('runs',lambda d:d['queues'].get('a'))
        s.settimeout(22)
        assert wait('end')['qid']=='lost'
        assert wait('started')['dual']
        req=wait('rootExec')
        assert req['qid']=='second'
        send('rootResult',n=90,runId=req['runId'],authorized=True,code=0,text='verified')
        assert wait('end')['qid']=='second'
        send('status')
        assert not wait('runs')['runs']
        send('exit')
        assert p.wait(timeout=5)==0
        print('PASS parallel queue reconnect approvals steer stop compact auto simulated-root denial reset exit')
    finally:
        if p.poll() is None:p.terminate()
