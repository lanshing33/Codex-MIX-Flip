package local.cx.mobile;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.nio.charset.StandardCharsets;

/** In-memory, single-task grants. No su socket or permanent root process. */
final class RootShell {
 private final Runner owner;
 private final Map<String,Grant> grants=new HashMap<>();
 private final ExecutorService jobs=Executors.newSingleThreadExecutor();
 private final ScheduledExecutorService timer=Executors.newSingleThreadScheduledExecutor();
 private static final class Grant {
  String uid,project,run;
  boolean automatic;
  Map<String,String> approved=new HashMap<>();
  Set<String> seen=new HashSet<>();
  java.lang.Process active;
  void stop(){if(active!=null)active.destroyForcibly();}
 }
 RootShell(Runner owner){this.owner=owner;}
 private void revoke(String key){Grant g=grants.remove(key);if(g!=null)g.stop();}
 synchronized void close(){
  for(Grant g:grants.values())g.stop();
  grants.clear();jobs.shutdownNow();timer.shutdownNow();
 }
 synchronized void outgoing(JSONObject j)throws JSONException{
  String type=j.getString("t"), key=j.optString("qid"),uid=j.optString("uid");
  if(type.equals("send")&&j.optBoolean("root")&&!j.optBoolean("viaTermux")){
   if(key.isEmpty()||uid.isEmpty()||grants.containsKey(key))throw new JSONException("Invalid task");
   Grant g=new Grant();g.uid=uid;g.project=j.optString("project");
   g.automatic=j.optBoolean("auto");grants.put(key,g);
  }
  if(type.equals("cancel"))revoke(key);
  if(type.equals("answer")||type.equals("stop")){
   for(String id:new ArrayList<>(grants.keySet())){
    Grant g=grants.get(id);
    if(!uid.equals(g.uid)||!j.optString("runId").equals(g.run))continue;
    if(type.equals("stop"))revoke(id);
    else if(j.optBoolean("ok")&&j.has("approvedCommand"))g.approved.put(j.getString("n"),j.getString("approvedCommand"));
   }
   j.remove("approvedCommand");
  }
 }
 synchronized boolean incoming(JSONObject j)throws JSONException{
  String t=j.getString("t"),key=j.optString("qid");
  if(t.equals("runs")){
   JSONObject runs=j.getJSONObject("runs"),queues=j.getJSONObject("queues");
   for(String id:new ArrayList<>(grants.keySet())){
    Grant g=grants.get(id);JSONObject run=runs.optJSONObject(g.uid);
    if(run!=null&&id.equals(run.optString("qid"))){
     if(g.run==null)g.run=run.getString("runId");
     if(!g.run.equals(run.optString("runId"))||"停止中".equals(run.optString("phase")))revoke(id);
     continue;
    }
    if(g.run!=null)revoke(id);
   }
  }
  if(t.equals("end")||t.equals("stopped")||t.equals("error"))revoke(key);
  if(!t.equals("rootExec"))return false;
  Grant g=grants.get(key);String n=j.getString("n"),cmd=j.getString("text");
  if(g==null||!g.uid.equals(j.optString("uid"))||!j.getString("runId").equals(g.run)||
     !g.seen.add(n)||cmd.length()>16000||cmd.indexOf(0)>=0||
     (!g.automatic&&!cmd.equals(g.approved.remove(n)))){
   reply(j,false,1,"Root 任务授权无效");return true;
  }
  jobs.execute(()->execute(key,g,j,cmd));
  return true;
 }
 private void reply(JSONObject task,boolean authorized,int code,String text){
  try{owner.send(new JSONObject().put("t","rootResult").put("runId",task.getString("runId"))
   .put("uid",task.getString("uid")).put("n",task.get("n")).put("authorized",authorized)
   .put("code",code).put("text",text).toString());}catch(JSONException ignored){}
 }
 private void execute(String key,Grant g,JSONObject task,String cmd){
  java.lang.Process p=null;ScheduledFuture<?> timeout=null;
  try{
   String path="/data/data/com.termux/files/home/work";
   if(!g.project.isEmpty())for(String part:g.project.split("/")){
    if(part.isEmpty()||part.startsWith(".")||part.indexOf(0)>=0)throw new IOException();
    path+="/"+part;
   }
   String marker=UUID.randomUUID().toString();
   String script="if [ \"$(/system/bin/id -u)\" != 0 ]; then exit 126; fi\n"+
     "echo "+marker+"\numask 077\ncd '"+path.replace("'","'\\''")+"' || exit 125\n"+cmd;
   synchronized(this){
    if(grants.get(key)!=g)return;
    p=new ProcessBuilder("su","-c",script).redirectErrorStream(true).start();g.active=p;
   }
   final java.lang.Process child=p;
   timeout=timer.schedule(()->child.destroyForcibly(),120,TimeUnit.SECONDS);
   p.getOutputStream().close();
   ByteArrayOutputStream output=new ByteArrayOutputStream();
   try(InputStream in=p.getInputStream()){
    byte[] buffer=new byte[4096];int count;
    while((count=in.read(buffer))!=-1)if(output.size()<24576)output.write(buffer,0,Math.min(count,24576-output.size()));
   }
   int code=p.waitFor();
   String raw=new String(output.toByteArray(),StandardCharsets.UTF_8);int pos=raw.indexOf(marker+"\n");
   reply(task,pos>=0,code,pos>=0?raw.substring(pos+marker.length()+1):"未取得 Root");
  }catch(Exception ex){reply(task,false,126,"Root 不可用");}
  finally{if(timeout!=null)timeout.cancel(false);if(p!=null&&p.isAlive())p.destroyForcibly();synchronized(this){g.active=null;}}
 }
}