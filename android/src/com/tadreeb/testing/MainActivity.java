package com.tadreeb.testing;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

public class MainActivity extends Activity {

    /* كل الصفحات بتتقدم من نفس الـ origin عشان التقدم يفضل في نفس الـ localStorage */
    private static final String ORIGIN = "https://app.local/";
    private WebView webView;
    private int retried = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setSupportZoom(false);
        /* يتبع حجم خط النظام بدل ما يتقفل على ١٠٠٪ */
        float fontScale = getResources().getConfiguration().fontScale;
        settings.setTextZoom((int) Math.round(100 * fontScale));

        webView.setBackgroundColor(0xFFFFFFFF);
        webView.addJavascriptInterface(new ShareBridge(this), "AndroidShare");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (!url.startsWith(ORIGIN)) return null;
                String path = url.substring(ORIGIN.length());
                int query = path.indexOf('?');
                if (query >= 0) path = path.substring(0, query);
                if (path.isEmpty()) path = "index.html";
                String mime = "text/html";
                if (path.endsWith(".js")) mime = "application/javascript";
                else if (path.endsWith(".css")) mime = "text/css";
                else if (path.endsWith(".png")) mime = "image/png";
                else if (path.endsWith(".woff2")) mime = "font/woff2";
                else if (path.endsWith(".svg")) mime = "image/svg+xml";
                else if (path.endsWith(".ogg")) mime = "audio/ogg";
                else if (path.endsWith(".m4a")) mime = "audio/mp4";
                else if (path.endsWith(".mp3")) mime = "audio/mpeg";
                try {
                    /* الملفات الصوتية بتتبعت من غير ترميز نص */
                    String charset = mime.startsWith("audio/") ? null : "utf-8";
                    return new WebResourceResponse(mime, charset, getAssets().open(path));
                } catch (IOException error) {
                    return null;
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                /* ممنوع أي تنقل برّه التطبيق */
                return !request.getUrl().toString().startsWith(ORIGIN);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!url.startsWith(ORIGIN)) return;
                view.evaluateJavascript("(function(){var v=document.getElementById('view');return v?String(v.children.length):'-1';})()",
                        new ValueCallback<String>() {
                            @Override
                            public void onReceiveValue(String value) {
                                if (value == null || value.indexOf("-1") >= 0) return;
                                if ("0".equals(value) && retried < 1) {
                                    retried += 1;
                                    webView.reload();
                                }
                            }
                        });
            }
        });

        setContentView(webView);
        webView.loadUrl(ORIGIN + "index.html");
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        /* إعادة حساب حجم الخط لو المستخدم غيّره من إعدادات الجهاز */
        if (webView != null) {
            float fontScale = newConfig.fontScale;
            webView.getSettings().setTextZoom((int) Math.round(100 * fontScale));
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView != null && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /* المشاركة: نص أو صورة من غير أي صلاحية */
    public static class ShareBridge {
        private final Activity activity;

        ShareBridge(Activity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public void shareText(String text, String title, String mime) {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime == null || mime.isEmpty() ? "text/plain" : mime);
            send.putExtra(Intent.EXTRA_TEXT, text);
            if (title != null) send.putExtra(Intent.EXTRA_TITLE, title);
            activity.startActivity(Intent.createChooser(send, "شارك"));
        }

        @JavascriptInterface
        public void shareImage(String base64, String title) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                File folder = new File(activity.getCacheDir(), "share");
                if (!folder.exists()) folder.mkdirs();
                File file = new File(folder, "certificate-" + System.currentTimeMillis() + ".png");
                FileOutputStream out = new FileOutputStream(file);
                out.write(bytes);
                out.close();

                Uri uri = Uri.parse("content://" + ShareProvider.AUTHORITY + "/share/" + file.getName());
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("image/png");
                send.putExtra(Intent.EXTRA_STREAM, uri);
                if (title != null) send.putExtra(Intent.EXTRA_TITLE, title);
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                activity.startActivity(Intent.createChooser(send, "شارك الشهادة"));
            } catch (Exception error) {
                /* لو المشاركة فشلت، التطبيق بيكمل عادي */
            }
        }
    }
}
