package local.cx.mobile;
import android.app.*;
import android.content.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.net.*;
import java.util.UUID;
import org.json.*;

public class Runner extends Service {
 private final RootShell rootShell=new RootShell(this);
 static volatile Runner current;
 static volatile Main screen;
 volatile Socket socket;
 volatile BufferedWriter writer;
 volatile ServerSocket listener;
 volatile int session;
 NotificationManager nm;
 View bubble;
 int waiting;
 public IBinder onBind(Intent i){return null;}
 public void onCreate(){
  super.onCreate();current=this;
  nm=getSystemService(NotificationManager.class);
  nm.createNotificationChannel(new NotificationChannel("work","运行状态",2));
  nm.createNotificationChannel(new NotificationChannel("alerts","任务提醒",3));
 }
 static PendingIntent open(Context c){
  return PendingIntent.getActivity(c,1,new Intent(c,Main.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
 }
 Notification build(String text,boolean ongoing){
  return new Notification.Builder(this,ongoing?"work":"alerts").setSmallIcon(android.R.drawable.stat_notify_sync)
   .setContentTitle("Codex 终端").setContentText(text).setVisibility(Notification.VISIBILITY_PRIVATE)
   .setContentIntent(PendingIntent.getActivity(this,2,new Intent(this,Main.class).setAction("local.cx.mobile.TASKS").setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT)).setAutoCancel(!ongoing).setOngoing(ongoing).build();
 }
 public int onStartCommand(Intent i,int flags,int id){
  startForeground(1,build("正在连接工作台",true));
  int count=++session;closeLink();new Thread(()->start(count)).start();
  return START_NOT_STICKY;
 }
 void alert(JSONObject j)throws Exception{
  String t=j.optString("t");
  if(t.equals("runs")){
   JSONObject runs=j.getJSONObject("runs");int n=0;
   java.util.Iterator<String> it=runs.keys();
   while(it.hasNext())if("等待确认".equals(runs.getJSONObject(it.next()).optString("phase")))n++;
   JSONObject queue=j.getJSONObject("queues");int backlog=0;
   java.util.Iterator<String> keys=queue.keys();
   while(keys.hasNext())backlog+=queue.getJSONArray(keys.next()).length();
   String label="执行 "+runs.length()+" · 待确认 "+n+(j.optBoolean("paused")?" · 暂停排队 ":" · 排队 ")+backlog;
   nm.notify(1,build(label,true));
   if(bubble!=null)new Handler(Looper.getMainLooper()).post(()->{if(bubble instanceof Button)((Button)bubble).setText(runs.length()>0?"▶ "+runs.length():">_");});
   if(n>waiting)nm.notify(2,build("有操作等待确认，请解锁后查看",false));
   if(n==0)nm.cancel(2);
   waiting=n;
  }else if(t.equals("end")||t.equals("error")||t.equals("stopped")){
   nm.notify(j.optString("uid"),3,build(t.equals("end")?"任务已完成":t.equals("error")?"任务失败":"任务已停止",false));
  }
 }
 void toggle(){
  WindowManager wm=getSystemService(WindowManager.class);
  if(bubble!=null){wm.removeView(bubble);bubble=null;return;}
  Button b=new Button(this);b.setText(">_");b.setContentDescription("打开 Codex");
  WindowManager.LayoutParams p=new WindowManager.LayoutParams(-2,-2,2038,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,android.graphics.PixelFormat.TRANSLUCENT);
  p.gravity=Gravity.END|Gravity.CENTER_VERTICAL;
  b.setOnClickListener(v->{try{open(this).send();}catch(Exception ignored){}});
  b.setOnTouchListener(new View.OnTouchListener(){
   float initial;int y;
   public boolean onTouch(View v,MotionEvent e){
    if(e.getAction()==0){initial=e.getRawY();y=p.y;}
    if(e.getAction()==2){p.y=y+(int)(e.getRawY()-initial);wm.updateViewLayout(v,p);}
    return e.getAction()==1&&Math.abs(e.getRawY()-initial)>12;
   }
  });
  wm.addView(b,p);bubble=b;
 }
 void send(String json){
  try{JSONObject j=new JSONObject(json);rootShell.outgoing(j);json=j.toString();BufferedWriter w=writer;synchronized(w){w.write(json);w.newLine();w.flush();}}
  catch(Exception e){Main m=screen;if(m!=null)m.js("offline()");}
 }
 void closeLink(){try{if(listener!=null)listener.close();}catch(Exception ignored){}try{if(socket!=null)socket.close();}catch(Exception ignored){}writer=null;}
 public void onDestroy(){session++;rootShell.close();closeLink();if(bubble!=null)toggle();current=null;super.onDestroy();}
 void start(int count){
  String key=UUID.randomUUID().toString(),base="/data/data/com.termux/files/",k="com.termux.RUN_COMMAND_";
  String failure="连接已断开，点按重连";
  try(ServerSocket srv=new ServerSocket(0,3,InetAddress.getByName("127.0.0.1"))){
   if(count!=session)return;
   listener=srv;srv.setSoTimeout(20000);
   Intent cmd=new Intent("com.termux.RUN_COMMAND").setClassName("com.termux","com.termux.app.RunCommandService");
   cmd.putExtra(k+"PATH",base+"usr/bin/python");
   cmd.putExtra(k+"ARGUMENTS",new String[]{base+"home/manager.py",""+srv.getLocalPort(),key});
   cmd.putExtra(k+"WORKDIR",base+"home/work");cmd.putExtra(k+"BACKGROUND",true);
   // Termux 0.118.3 promotes RunCommandService in onCreate and onStartCommand.
   // A plain startService is rejected when the Termux process is cold.
   if(startForegroundService(cmd)==null)throw new IllegalStateException("Termux unavailable");
   while(session==count){
    try(Socket c=srv.accept()){
     c.setSoTimeout(2500);BufferedReader in=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"));
     if(!key.equals(in.readLine())||session!=count)continue;
     socket=c;srv.close();c.setSoTimeout(0);writer=new BufferedWriter(new OutputStreamWriter(c.getOutputStream(),"UTF-8"));
     String line;while(count==session&&(line=in.readLine())!=null){
      JSONObject j=new JSONObject(line);
      if(rootShell.incoming(j))continue;
      try{alert(j);}catch(Exception ignored){}
      Main m=screen;if(m==null)continue;
      if("download".equals(j.optString("t")))m.output(j.getString("name"),android.util.Base64.decode(j.getString("data"),2));
      else m.js("receive(JSON.parse("+JSONObject.quote(line)+"))");
     }
     break;
    }
   }
  }catch(Exception e){
   if(e instanceof SocketTimeoutException)failure="等待 Termux 超时，请检查自启动权限和管理脚本";
   else if(e instanceof SecurityException)failure="请检查 Termux 执行权限和外部命令设置";
   else if(e instanceof IllegalStateException)failure="系统限制启动 Termux，请在前台重连并检查自启动设置";
   if(count==session)android.util.Log.w("CxMobile","Connection failed: "+e.getClass().getSimpleName());
  }
  finally{if(count==session){writer=null;Main m=screen;if(m!=null)m.js("offline("+JSONObject.quote(failure)+")");nm.notify(1,build(failure,true));}}
 }
}
