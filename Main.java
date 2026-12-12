package local.cx.mobile;
import android.app.*;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.content.*;
import android.widget.*;
import java.net.*;
import java.io.*;
import java.util.UUID;
import org.json.*;
public class Main extends Activity {
 WebView web;
 volatile boolean dead;
 android.net.Uri shared;
 android.speech.tts.TextToSpeech tts;
 volatile boolean speechReady;
 String project="";
 byte[] exporting;
 void note(String s){runOnUiThread(()->Toast.makeText(Main.this,s,Toast.LENGTH_SHORT).show());}
 void output(String name,byte[] data){
  runOnUiThread(()->{
   exporting=data;
   Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,name);
   try{startActivityForResult(i,42);}catch(Exception ex){exporting=null;note("无法打开保存位置");}
  });
 }
 public void onActivityResult(int request,int status,Intent result){
  super.onActivityResult(request,status,result);
  if(request==43){
   if(status==RESULT_OK&&result!=null){
    java.util.ArrayList<String> words=result.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
    if(words!=null&&!words.isEmpty())js("dictated("+JSONObject.quote(words.get(0))+")");
   }
   return;
  }
  if(status!=RESULT_OK||result==null||result.getData()==null){exporting=null;return;}
  android.net.Uri uri=result.getData();
  byte[] data=exporting;exporting=null;
  String dest=project;
  new Thread(()->{
   try{
    if(request==42){
     if(data==null)throw new IOException();
     try(OutputStream o=getContentResolver().openOutputStream(uri,"wt")){o.write(data);}
     note("已保存");return;
    }
    if(request!=41)return;
    String name="附件";
    try(android.database.Cursor c=getContentResolver().query(uri,new String[]{"_display_name"},null,null,null)){
     if(c!=null&&c.moveToFirst()&&!c.isNull(0))name=c.getString(0);
    }
    ByteArrayOutputStream out=new ByteArrayOutputStream();
    try(InputStream in=getContentResolver().openInputStream(uri)){
     byte[] b=new byte[32768];int n;
     while((n=in.read(b))!=-1){
      if(out.size()+n>8388608){note("请选择 8 MB 以内的文件");return;}
      out.write(b,0,n);
     }
    }
    new Link().send(new JSONObject().put("t","upload").put("name",name).put("project",dest).put("data",android.util.Base64.encodeToString(out.toByteArray(),2)).toString());
   }catch(Exception e){note("文件处理失败，请重试");}
  }).start();
 }
 void js(String code){runOnUiThread(()->{if(!dead)web.evaluateJavascript(code,null);});}
 public void onCreate(Bundle b){
  super.onCreate(b);
  tts=new android.speech.tts.TextToSpeech(this,status->speechReady=status==0);
  FrameLayout box=new FrameLayout(this);
  boolean light=(getResources().getConfiguration().uiMode&48)!=32;

  box.setBackgroundColor(light?0xfff7f9ff:0xff101419);
  web=new WebView(this);web.setBackgroundColor(0);box.addView(web);
  box.setOnApplyWindowInsetsListener((v,w)->{android.graphics.Insets i=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime()|WindowInsets.Type.displayCutout());v.setPadding(i.left,i.top,i.right,i.bottom);return WindowInsets.CONSUMED;});
  setContentView(box);if(light)getWindow().getInsetsController().setSystemBarsAppearance(24,24);
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setBlockNetworkLoads(true);
  web.setWebViewClient(new WebViewClient(){public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
   public void onPageFinished(WebView v,String url){pageReady=true;incomingShare();}
  });
  web.addJavascriptInterface(new Link(),"Phone");
  web.loadUrl("file:///android_asset/index.html");
 }
 boolean pageReady;
 protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);incomingShare();}
 void incomingShare(){
  Intent i=getIntent();
  if(!pageReady)return;
  if("local.cx.mobile.TASKS".equals(i.getAction())){
   setIntent(new Intent());js("if(!modal.open)dashboard()");return;
  }
  if(Intent.ACTION_ASSIST.equals(i.getAction())){setIntent(new Intent());js("input.focus()");web.requestFocus();web.postDelayed(()->getSystemService(android.view.inputmethod.InputMethodManager.class).showSoftInput(web,0),250);return;}
  if(Intent.ACTION_PROCESS_TEXT.equals(i.getAction())){
   CharSequence t=i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
   setIntent(new Intent());if(t!=null&&t.length()<=16000)js("importText("+JSONObject.quote(t.toString())+")");return;
  }
  if(Intent.ACTION_SEND.equals(i.getAction())&&i.getType()!=null&&i.getType().startsWith("image/")){
   Object value=i.getParcelableExtra(Intent.EXTRA_STREAM);setIntent(new Intent());
   if(value instanceof android.net.Uri&&"content".equals(((android.net.Uri)value).getScheme())){shared=(android.net.Uri)value;js("sharedImage()");}
   return;
  }
  if(!Intent.ACTION_SEND.equals(i.getAction())||!"text/plain".equals(i.getType()))return;
  CharSequence chars=i.getCharSequenceExtra(Intent.EXTRA_TEXT);
  setIntent(new Intent(Intent.ACTION_MAIN));
  if(chars==null||chars.length()==0)return;
  if(chars.length()>16000){note("文字过长，请作为文件导入");return;}
  js("importText("+JSONObject.quote(chars.toString())+")");
 }
 class Link{ @JavascriptInterface public boolean dark(){return (getResources().getConfiguration().uiMode&48)==32;}
  @JavascriptInterface public String history(){return getSharedPreferences("chats",MODE_PRIVATE).getString("sessions","");}
  @JavascriptInterface public void storeHistory(String s){getSharedPreferences("chats",MODE_PRIVATE).edit().putString("sessions",s).apply();}
  @JavascriptInterface public void browseUrl(String url){runOnUiThread(()->{
   try{android.net.Uri uri=android.net.Uri.parse(url);if("https".equals(uri.getScheme())&&uri.getHost()!=null)startActivity(new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE));}catch(Exception e){note("链接打开失败");}
  });}
  @JavascriptInterface public void pick(String folder){runOnUiThread(()->{
   project=folder;
   try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),41);}catch(Exception ex){note("无法打开文件选择器");}
  });}
  @JavascriptInterface public void exportText(String name,String text){output(name,text.getBytes(java.nio.charset.StandardCharsets.UTF_8));}
  @JavascriptInterface public void share(String text){runOnUiThread(()->{if(text.length()>75000){note("内容较长，请导出对话");return;}startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text),"分享"));});}
  @JavascriptInterface public void notice(String s){note(s);}
  @JavascriptInterface public void appearance(boolean dark){runOnUiThread(()->{getWindow().getInsetsController().setSystemBarsAppearance(dark?0:24,24);((View)web.getParent()).setBackgroundColor(dark?0xff101419:0xfff7f9ff);});}
  @JavascriptInterface public void copy(String s){runOnUiThread(()->{getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Codex",s));Toast.makeText(Main.this,"已复制",Toast.LENGTH_SHORT).show();});}
  @JavascriptInterface public void send(String json){Runner r=Runner.current;if(r!=null)r.send(json);else js("offline()");}
  @JavascriptInterface public void shutdown(){runOnUiThread(()->{stopService(new Intent(Main.this,Runner.class));js("offline()");});}
  @JavascriptInterface public void connect(){runOnUiThread(()->{
   Runner.screen=Main.this;
   if(checkSelfPermission("com.termux.permission.RUN_COMMAND")!=0){
    requestPermissions(new String[]{"com.termux.permission.RUN_COMMAND"},51);return;
   }
   try{startForegroundService(new Intent(Main.this,Runner.class));}
   catch(Exception e){note("请在前台重新连接");js("offline()");}
  });}
  @JavascriptInterface public boolean alertsEnabled(){return getSystemService(NotificationManager.class).areNotificationsEnabled();}
  @JavascriptInterface public boolean canSpeak(){return speechReady;}
  @JavascriptInterface public void voice(){runOnUiThread(()->{
   try{startActivityForResult(new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL,"free_form"),43);}
   catch(Exception e){
    web.requestFocus();js("input.focus()");
    web.postDelayed(()->getSystemService(android.view.inputmethod.InputMethodManager.class).showSoftInput(web,0),240);
    note("系统缺少语音识别服务，请点输入法的麦克风");
   }
  });}
  @JavascriptInterface public void speak(String text){runOnUiThread(()->{
   if(!speechReady){note("请在语音与系统集成中配置朗读引擎");return;}
   tts.stop();for(int i=0;i<text.length();i+=3000)tts.speak(text.substring(i,Math.min(i+3000,text.length())),1,null,"cx"+i);
  });}
  @JavascriptInterface public void importImage(String folder){runOnUiThread(()->{
   if(shared==null)return;project=folder;Intent value=new Intent().setData(shared);shared=null;onActivityResult(41,RESULT_OK,value);
  });}
  @JavascriptInterface public void system(String action){runOnUiThread(()->{
   try{
    if(action.equals("autostart")){
     try{startActivity(new Intent("miui.intent.action.OP_AUTO_START").setPackage("com.miui.securitycenter"));}
     catch(Exception absent){startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,android.net.Uri.parse("package:com.termux")));}
     return;
    }
    if(action.equals("tts")){startActivity(new Intent("com.android.settings.TTS_SETTINGS"));return;}
    if(action.equals("ime")){startActivity(new Intent("android.settings.INPUT_METHOD_SETTINGS"));return;}
    if(action.equals("quiet")){tts.stop();return;}
    if(action.equals("assist")){android.app.role.RoleManager roles=getSystemService(android.app.role.RoleManager.class);
     if(roles.isRoleAvailable(android.app.role.RoleManager.ROLE_ASSISTANT)&&!roles.isRoleHeld(android.app.role.RoleManager.ROLE_ASSISTANT))
      startActivityForResult(roles.createRequestRoleIntent(android.app.role.RoleManager.ROLE_ASSISTANT),53);
     else startActivity(new Intent("android.settings.VOICE_INPUT_SETTINGS"));return;}
    if(action.equals("notifications")){
     if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0)requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},52);
     else startActivity(new Intent("android.settings.APP_NOTIFICATION_SETTINGS").putExtra("android.provider.extra.APP_PACKAGE",getPackageName()));return;
    }
    if(action.equals("overlay")){startActivity(new Intent("android.settings.action.MANAGE_OVERLAY_PERMISSION",android.net.Uri.parse("package:"+getPackageName())));return;}
    if(action.equals("bubble")){
     if(!android.provider.Settings.canDrawOverlays(Main.this))note("请先允许悬浮窗");
     else if(Runner.current!=null)Runner.current.toggle();else note("请先连接");return;
    }
    if(action.equals("tile")&&Build.VERSION.SDK_INT>=33){
     getSystemService(StatusBarManager.class).requestAddTileService(new ComponentName(Main.this,Quick.class),"Codex",android.graphics.drawable.Icon.createWithResource(Main.this,android.R.drawable.ic_menu_edit),getMainExecutor(),r->{});return;
    }
    if(action.equals("widget")&&android.appwidget.AppWidgetManager.getInstance(Main.this).requestPinAppWidget(new ComponentName(Main.this,Widget.class),null,null))return;
    note("请在系统面板手动添加");
   }catch(Exception ex){note("请在系统设置中操作");}
  });}
 }
 public void onRequestPermissionsResult(int code,String[] permissions,int[] result){
  super.onRequestPermissionsResult(code,permissions,result);
  if(code==51){if(result.length>0&&result[0]==0)new Link().connect();else{note("连接需要 Termux 执行权限");js("closing=true;offline()");}}
 }
 public void onBackPressed(){web.evaluateJavascript("back()",result->{if(!"true".equals(result))moveTaskToBack(true);});}
 public void onDestroy(){dead=true;if(Runner.screen==this)Runner.screen=null;if(tts!=null)tts.shutdown();web.destroy();super.onDestroy();}
}
