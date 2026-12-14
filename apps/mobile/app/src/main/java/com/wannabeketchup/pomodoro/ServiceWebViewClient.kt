package com.wannabeketchup.pomodoro

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient

internal class ServiceWebViewClient(
    private val context: Context,
    private val serviceUrl: Uri,
) : WebViewClient() {
    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        if (!request.isForMainFrame) return !request.url.isHttp()

        val url = request.url
        if (url.isHttp() && sameOrigin(url, serviceUrl)) return false

        if (url.isHttp() && !url.host.isNullOrEmpty() && url.userInfo == null) {
            try {
                context.startActivity(
                    Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE),
                )
            } catch (_: ActivityNotFoundException) {
                // 브라우저가 없으면 현재 서비스 화면을 유지한다.
            }
        }
        return true
    }

    private fun sameOrigin(first: Uri, second: Uri): Boolean =
        first.userInfo == null &&
            first.scheme.equals(second.scheme, ignoreCase = true) &&
            first.host.equals(second.host, ignoreCase = true) &&
            first.originPort() == second.originPort()

    private fun Uri.isHttp(): Boolean =
        scheme.equals("https", ignoreCase = true) || scheme.equals("http", ignoreCase = true)

    private fun Uri.originPort(): Int = when {
        port != -1 -> port
        scheme.equals("https", ignoreCase = true) -> 443
        else -> 80
    }
}
