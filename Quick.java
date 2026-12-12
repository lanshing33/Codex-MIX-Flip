package local.cx.mobile;
public class Quick extends android.service.quicksettings.TileService {
 public void onClick(){
  if(android.os.Build.VERSION.SDK_INT>=34)startActivityAndCollapse(Runner.open(this));
  else startActivityAndCollapse(new android.content.Intent(this,Main.class).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK));
 }
}
