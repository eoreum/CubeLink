package kr.eoreum.cubelink.tablet;

import android.app.*;
import android.content.*;
import android.hardware.usb.*;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import com.hoho.android.usbserial.driver.*;
import java.io.*;
import java.util.*;
import org.json.JSONObject;

public final class Studio extends Activity {
    private static final String ORIGIN = "https://tablet.cubelink.invalid/";
    private final String permission = "kr.eoreum.cubelink.tablet.USB_PERMISSION";
    private WebView web;
    private UsbManager usb;
    private volatile UsbSerialPort port;
    private UsbDevice pending;
    private volatile String openState = "idle";
    private ValueCallback<Uri[]> picker;
    private String exportText;
    private final BroadcastReceiver receiver = new BroadcastReceiver() {
        public void onReceive(Context context, Intent intent) {
            UsbDevice device = intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);
            if (device == null) return;
            if (UsbManager.ACTION_USB_DEVICE_DETACHED.equals(intent.getAction())) {
                synchronized (Studio.this) {
                    if ((port != null && device.equals(port.getDevice())) || device.equals(pending)) {
                        closePort();
                        openState = "USB 분리됨";
                    }
                }
            } else synchronized (Studio.this) {
                if (!device.equals(pending)) return;
                pending = null;
                if (usb.hasPermission(device)) open(device);
                else openState = "USB 권한이 거부되었습니다.";
            }
        }
    };
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        usb = (UsbManager)getSystemService(USB_SERVICE);
        IntentFilter filter = new IntentFilter(permission);
        filter.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        registerReceiver(receiver,filter);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(),"TabletDevice");
        web.setWebViewClient(new WebViewClient() {
            public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                return !req.getUrl().toString().startsWith(ORIGIN);
            }
            public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                Uri uri=req.getUrl();String path=uri.getPath();
                if (uri.toString().startsWith(ORIGIN) && path!=null && !path.contains("..")) try {
                    String mime=path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":path.endsWith(".html")?"text/html":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".png")?"image/png":"application/octet-stream";
                    return new WebResourceResponse(mime,null,getAssets().open(path.substring(1)));
                } catch(IOException ignored){}
                return new WebResourceResponse("text/plain","utf-8",404,"Not Found",Collections.emptyMap(),null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams params){
                if(picker!=null)picker.onReceiveValue(null);
                picker=cb;
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE),8);
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN+"home.html");
    }
    private synchronized void open(UsbDevice device) {
        UsbSerialDriver driver=UsbSerialProber.getDefaultProber().probeDevice(device);
        UsbDeviceConnection conn=usb.openDevice(device);
        if(driver==null||conn==null){if(conn!=null)conn.close();openState="USB 열기 실패";return;}
        UsbSerialPort next=driver.getPorts().get(0);
        try {
            next.open(conn);
            next.setParameters(115200,8,UsbSerialPort.STOPBITS_1,UsbSerialPort.PARITY_NONE);
            port=next;openState="ready";
        }catch(Exception e){try{next.close();}catch(Exception ignored){}conn.close();openState="USB 초기화 실패";}
    }
    private synchronized void closePort(){
        pending=null;UsbSerialPort old=port;port=null;openState="idle";
        if(old!=null)try{old.close();}catch(IOException ignored){}
    }
    public final class Bridge {
        @JavascriptInterface public void request(){runOnUiThread(()->{
            closePort();
            List<UsbSerialDriver> drivers=UsbSerialProber.getDefaultProber().findAllDrivers(usb);
            if(drivers.isEmpty()){openState="지원하는 USB 시리얼 보드를 찾지 못했습니다.";return;}
            if(drivers.size()>1){openState="제어할 보드 한 대만 연결해 주세요.";return;}
            UsbDevice device=drivers.get(0).getDevice();
            if(usb.hasPermission(device)){open(device);return;}
            pending=device;openState="pending";
            int flags=PendingIntent.FLAG_UPDATE_CURRENT;
            if(android.os.Build.VERSION.SDK_INT>=31)flags|=PendingIntent.FLAG_MUTABLE;
            usb.requestPermission(device,PendingIntent.getBroadcast(Studio.this,0,new Intent(permission).setPackage(getPackageName()),flags));
        });}
        @JavascriptInterface public String state(){return openState;}
        @JavascriptInterface public String read(){
            UsbSerialPort active=port;if(active==null)return "!";
            byte[] buf=new byte[4096];
            try{int n=active.read(buf,18);return new String(buf,0,n,java.nio.charset.StandardCharsets.US_ASCII);}
            catch(Exception e){return "!";}
        }
        @JavascriptInterface public boolean send(String line){
            UsbSerialPort active=port;if(active==null||!line.matches("(HELLO\\?|P|R|I|K|X|S,(6|9|10|11),[0-9]{1,3})\\n"))return false;
            try{active.write(line.getBytes(java.nio.charset.StandardCharsets.US_ASCII),700);return true;}
            catch(Exception e){return false;}
        }
        @JavascriptInterface public void close(){closePort();}
        @JavascriptInterface public void save(String json){if(json.length()>1000000)return;runOnUiThread(()->{
            exportText=json;startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE,"CubeLink-Mission.json"),9);
        });}
    }
    protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(code==8 && picker!=null){picker.onReceiveValue(uri==null?null:new Uri[]{uri});picker=null;}
        if(code==9 && uri!=null && exportText!=null)try(OutputStream out=getContentResolver().openOutputStream(uri)){out.write(exportText.getBytes("UTF-8"));}catch(IOException e){android.widget.Toast.makeText(this,"파일 저장 실패",0).show();}
        exportText=null;
    }
    public void onBackPressed(){
        if((ORIGIN+"home.html").equals(web.getUrl())){super.onBackPressed();return;}
        web.evaluateJavascript("if(document.querySelector('dialog[open]')) document.querySelector('dialog[open]').close(); else window.returnHome?.()",null);
    }
    protected void onDestroy(){closePort();unregisterReceiver(receiver);web.destroy();super.onDestroy();}
}
