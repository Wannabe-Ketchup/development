package com.wannabeketchup.pomodoro

import android.annotation.SuppressLint
import android.app.Activity
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.CookieManager
import android.webkit.WebView
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher
import kotlin.math.max

class MainActivity : Activity() {
    private lateinit var root: FrameLayout
    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled") // 기존 뽀모도로 웹은 JavaScript를 사용한다.
    @Suppress("DEPRECATION") // Android 11~14에서도 Android 15와 같은 인셋 처리를 사용한다.
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT < 35) window.setDecorFitsSystemWindows(false)

        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        val serviceUrl = Uri.parse(BuildConfig.WEB_URL)
        webView = WebView(this).apply {
            settings.userAgentString += " PomodoroAndroid/1"
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.useWideViewPort = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            CookieManager.getInstance().setAcceptCookie(true)
            webViewClient = ServiceWebViewClient(this@MainActivity, serviceUrl)
        }
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)

        root = FrameLayout(this)
        root.addView(webView, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        configureWindowInsets()
        setContentView(root)
        webView.loadUrl(serviceUrl.toString())

        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                ::goBackOrExit,
            )
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        root.requestApplyInsets()
    }

    @SuppressLint("GestureBackNavigation") // Android 13 이상은 위의 시스템 콜백에서 처리한다.
    @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
    override fun onBackPressed() = goBackOrExit()

    override fun onDestroy() {
        root.removeView(webView)
        webView.destroy()
        super.onDestroy()
    }

    private fun configureWindowInsets() {
        root.setOnApplyWindowInsetsListener { view, insets ->
            val safe = insets.getInsetsIgnoringVisibility(SAFE_INSETS)
            val keyboard = insets.getInsets(WindowInsets.Type.ime())
            view.setPadding(safe.left, safe.top, safe.right, max(safe.bottom, keyboard.bottom))
            WindowInsets.CONSUMED
        }
    }

    private fun goBackOrExit() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            finish()
        }
    }

    private companion object {
        val SAFE_INSETS = WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()
        const val MATCH_PARENT = ViewGroup.LayoutParams.MATCH_PARENT
    }
}
