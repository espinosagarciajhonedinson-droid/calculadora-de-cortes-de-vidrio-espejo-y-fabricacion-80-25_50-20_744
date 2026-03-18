package co.vidrieria.cotizador

import android.annotation.SuppressLint
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
  private lateinit var webView: WebView

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    webView = WebView(this)
    webView.layoutParams = ViewGroup.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.MATCH_PARENT
    )

    val s: WebSettings = webView.settings
    s.javaScriptEnabled = true
    s.domStorageEnabled = true
    s.databaseEnabled = true

    // Zoom táctil (pinch-to-zoom) como en el navegador
    s.setSupportZoom(true)
    s.builtInZoomControls = true
    s.displayZoomControls = false

    s.useWideViewPort = true
    s.loadWithOverviewMode = true

    // Mejora para contenido local (assets)
    s.allowFileAccess = true
    s.allowContentAccess = true
    s.cacheMode = WebSettings.LOAD_DEFAULT

    webView.webChromeClient = WebChromeClient()
    webView.webViewClient = object : WebViewClient() {
      override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        // Mantener navegación dentro del WebView
        return false
      }
    }

    setContentView(webView)
    webView.loadUrl("file:///android_asset/www/index.html#/cotizar")
  }

  override fun onDestroy() {
    webView.destroy()
    super.onDestroy()
  }
}

