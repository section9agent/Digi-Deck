package com.digideck.remote

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.os.Bundle
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import java.net.Inet4Address
import java.net.NetworkInterface

// Digi-Deck Remote for Android: a full-screen web view. It opens the launcher (assets/launcher.html), which finds Digi-Deck on
// the network (it scans this phone's own network for Digi-Deck's companion link), pairs with the code Digi-Deck shows, then
// opens the remote that Digi-Deck itself serves - so the remote is always the one that goes with your Digi-Deck.
class MainActivity : Activity() {
    private lateinit var web: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        web = WebView(this)
        setContentView(web)
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            @Suppress("DEPRECATION")
            allowFileAccessFromFileURLs = true
            @Suppress("DEPRECATION")
            allowUniversalAccessFromFileURLs = true
        }
        // everything stays in the app (the launcher, and the remote on the computer)
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = false
        }
        web.addJavascriptInterface(Bridge(this), "DigiDeckAndroid")
        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl("file:///android_asset/launcher.html")
    }

    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); web.saveState(outState) }

    // Back: from the remote back to the launcher (to pick another computer); from the launcher, out of the app
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.url?.startsWith("http") == true) web.loadUrl("file:///android_asset/launcher.html?back=1")
        else @Suppress("DEPRECATION") super.onBackPressed()
    }

    class Bridge(private val ctx: Context) {
        // this phone's IPv4 addresses on its networks (Wi-Fi or cable), so the launcher knows which network to look on
        @JavascriptInterface
        fun addresses(): String {
            val out = mutableListOf<String>()
            try {
                val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                val lp: LinkProperties? = cm.getLinkProperties(cm.activeNetwork)
                lp?.linkAddresses?.forEach { la -> val a = la.address; if (a is Inet4Address && !a.isLoopbackAddress) out.add(a.hostAddress ?: "") }
            } catch (_: Exception) {}
            if (out.isEmpty()) try {
                for (ni in NetworkInterface.getNetworkInterfaces()) for (a in ni.inetAddresses) if (a is Inet4Address && !a.isLoopbackAddress) out.add(a.hostAddress ?: "")
            } catch (_: Exception) {}
            return out.filter { it.isNotEmpty() }.distinct().joinToString(",")
        }
        @JavascriptInterface
        fun deviceName(): String = (android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL).trim()
    }
}
