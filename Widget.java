package local.cx.mobile;
public class Widget extends android.appwidget.AppWidgetProvider {
 public void onUpdate(android.content.Context c,android.appwidget.AppWidgetManager m,int[] ids){
  android.widget.RemoteViews v=new android.widget.RemoteViews(c.getPackageName(),R.layout.widget);
  v.setOnClickPendingIntent(R.id.launch,Runner.open(c));
  m.updateAppWidget(ids,v);
 }
}
