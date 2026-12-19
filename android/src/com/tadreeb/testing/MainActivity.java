package com.tadreeb.testing;

import android.app.Activity;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;

public class MainActivity extends Activity {

    private static final String ORIGIN = "https://app.local/";
    private static final String FALLBACK = "file:///android_asset/index.html";
    private WebView webView;
    private boolean fallbackUsed = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);

        webView.setBackgroundColor(0xFFFFFFFF);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith(ORIGIN)) {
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
                    try {
                        return new WebResourceResponse(mime, "utf-8", getAssets().open(path));
                    } catch (IOException error) {
                        return null;
                    }
                }
                return null;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (fallbackUsed || !url.startsWith(ORIGIN)) return;
                view.evaluateJavascript("(function(){var v=document.getElementById('view');return v?String(v.children.length):'-1';})()",
                        new ValueCallback<String>() {
                            @Override
                            public void onReceiveValue(String value) {
                                if (value != null && value.indexOf("-1") >= 0) {
                                    fallbackUsed = true;
                                    webView.loadUrl(FALLBACK);
                                }
                            }
                        });
            }
        });

        setContentView(webView);
        webView.loadUrl(ORIGIN + "index.html");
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
}
