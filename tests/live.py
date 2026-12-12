"""Optional smoke test. Uses the logged-in CLI for one harmless request."""
import json, socket, subprocess, sys, os
from pathlib import Path
assert Path.home().resolve()==(Path.cwd()/'tmp').resolve(), 'Run the staged tests/run.sh only'
s=socket.socket()
s.bind(('127.0.0.1',0))
s.listen()
s.settimeout(20)
p=subprocess.Popen([sys.executable,str(Path.home()/'manager.py'),str(s.getsockname()[1]),'smoke'])
c,_=s.accept()
c.settimeout(100)
f=c.makefile()
assert f.readline().strip()=='smoke'
def send(t,**data):
    c.sendall((json.dumps(dict(t=t,uid='probe',**data))+'\n').encode())
try:
    send('sync')
    sent=False
    for line in f:
        d=json.loads(line)
        t=d['t']
        if d.get('serial'):send('ack',serial=d['serial'])
        if t=='catalog' and not sent:
            print('Models',len(d['items']),flush=True)
            sent=True
            send('send',text='Do not use tools. Respond only with the word READY.')
        if t=='runs' and d['runs'].get('probe',{}).get('pending'):send('stop',runId=d['runs']['probe']['runId'])
        if t=='message':print('Reply matched',d['text'].strip()=='READY',flush=True)
        if t in ('error','end','stopped'):
            print(t,flush=True)
            break
finally:
    send('exit')
    c.close()
    p.wait(timeout=12)
