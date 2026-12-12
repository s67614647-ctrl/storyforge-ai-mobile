package com.storyforge.ai

import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.io.File
import java.util.Locale
import java.util.ArrayDeque
import android.util.Base64
import java.io.OutputStream
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private val audioQueue = ArrayDeque<String>()
    private var audioIndex = 0
    private val openDownloads = ConcurrentHashMap<String, Pair<OutputStream, Uri?>>()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        tts = TextToSpeech(this) { status ->
            ttsReady = status == TextToSpeech.SUCCESS
            if (ttsReady) {
                tts?.language = Locale("hi", "IN")
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String?) = Unit
                    override fun onError(id: String?) {
                        if (id?.startsWith("storyforge-audio-") == true) {
                            runOnUiThread {
                                toastPage("Audio part nahi bana. Phone ka Hindi TTS voice check karein.")
                                speakNextAudioPart()
                            }
                        }
                    }
                    override fun onDone(id: String?) {
                        if (id?.startsWith("storyforge-audio-") == true) {
                            val file = File(cacheDir, "$id.wav")
                            if (file.exists()) {
                                saveToDownloads(file.readBytes(), file.name, "audio/wav")
                                file.delete()
                            }
                            runOnUiThread { speakNextAudioPart() }
                        }
                    }
                })
                publishVoices()
            }
        }

        webView = WebView(this)
        setContentView(webView)
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                publishVoices()
            }

            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                val uri = Uri.parse(url)
                if (uri.host == "s67614647-ctrl.github.io") return false
                startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, uri))
                return true
            }
        }
        webView.webChromeClient = WebChromeClient()
        webView.addJavascriptInterface(DownloadBridge(), "AndroidFiles")
        webView.loadUrl("https://s67614647-ctrl.github.io/storyforge-ai-mobile/")
    }

    inner class DownloadBridge {
        @JavascriptInterface
        fun saveBase64(name: String, mime: String, content: String) {
            try {
                val bytes = Base64.decode(content, Base64.DEFAULT)
                runOnUiThread { saveToDownloads(bytes, safeName(name), mime) }
            } catch (_: Exception) {
                runOnUiThread { toastPage("File save nahi hui. Dobara export karein.") }
            }
        }

        @JavascriptInterface
        fun beginFile(name: String, mime: String): String {
            return try {
                val safe = safeName(name)
                val (stream, uri) = createDownload(safe, mime)
                val id = UUID.randomUUID().toString()
                openDownloads[id] = Pair(stream, uri)
                id
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun appendFileChunk(id: String, content: String): Boolean {
            return try {
                val output = openDownloads[id]?.first ?: return false
                output.write(Base64.decode(content, Base64.DEFAULT))
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun finishFile(id: String): Boolean {
            val pending = openDownloads.remove(id) ?: return false
            return try {
                pending.first.close()
                pending.second?.let { uri ->
                    val values = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
                    contentResolver.update(uri, values, null, null)
                }
                toastPage("Video Downloads/StoryForge mein save ho gaya.")
                true
            } catch (_: Exception) {
                pending.second?.let { contentResolver.delete(it, null, null) }
                false
            }
        }

        @JavascriptInterface
        fun abortFile(id: String) {
            openDownloads.remove(id)?.let { pending ->
                try { pending.first.close() } catch (_: Exception) { }
                pending.second?.let { contentResolver.delete(it, null, null) }
            }
        }

        @JavascriptInterface
        fun getVoices(): String = voicesJson()

        @JavascriptInterface
        fun setKeepScreenOn(enabled: Boolean) {
            runOnUiThread {
                if (enabled) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }

        @JavascriptInterface
        fun downloadUrl(url: String, name: String) {
            try {
                val uri = Uri.parse(url)
                if (uri.scheme != "https" || uri.host != "image.pollinations.ai") {
                    runOnUiThread { toastPage("Photo download link surakshit nahi hai.") }
                    return
                }
                val request = DownloadManager.Request(uri)
                    .setTitle(safeName(name))
                    .setDescription("StoryForge AI photo")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, safeName(name))
                (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
            } catch (_: Exception) {
                runOnUiThread { toastPage("Photo download start nahi hui.") }
            }
        }

        @JavascriptInterface
        fun saveStoryAudio(text: String, voiceName: String) {
            runOnUiThread {
                if (!ttsReady || tts == null) {
                    toastPage("Phone ka Text-to-speech abhi ready nahi hai.")
                    return@runOnUiThread
                }
                applyVoice(voiceName)
                audioQueue.clear()
                text.chunked(2400).map(String::trim).filter(String::isNotEmpty).forEach(audioQueue::add)
                audioIndex = 0
                speakNextAudioPart()
                toastPage("Audio Downloads/StoryForge mein save ho raha hai.")
            }
        }

        @JavascriptInterface
        fun playStoryAudio(text: String, voiceName: String) {
            runOnUiThread {
                if (!ttsReady || tts == null) {
                    toastPage("Phone ka Text-to-speech abhi ready nahi hai.")
                    return@runOnUiThread
                }
                applyVoice(voiceName)
                tts?.stop()
                text.chunked(2400).map(String::trim).filter(String::isNotEmpty).forEachIndexed { index, part ->
                    val mode = if (index == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD
                    tts?.speak(part, mode, Bundle(), "storyforge-play-$index")
                }
            }
        }

        @JavascriptInterface
        fun stopStoryAudio() {
            runOnUiThread { tts?.stop() }
        }
    }

    private fun speakNextAudioPart() {
        if (audioQueue.isEmpty()) {
            toastPage("Audio parts Downloads/StoryForge mein save ho gaye.")
            return
        }
        val text = audioQueue.removeFirst()
        val id = "storyforge-audio-${++audioIndex}"
        val output = File(cacheDir, "$id.wav")
        val result = tts?.synthesizeToFile(text, Bundle(), output, id) ?: TextToSpeech.ERROR
        if (result == TextToSpeech.ERROR) {
            toastPage("Audio conversion start nahi hui.")
            audioQueue.clear()
        }
    }

    private fun applyVoice(name: String) {
        val selected = name.lowercase(Locale.ROOT)
        val voicePattern = if (selected == "male") {
            Regex("male|masculine|man", RegexOption.IGNORE_CASE)
        } else {
            Regex("female|feminine|woman", RegexOption.IGNORE_CASE)
        }
        val voice = if (selected == "default") null else tts?.voices
            ?.filter { it.locale.language == "hi" }
            ?.firstOrNull { voicePattern.containsMatchIn(it.name) }
        if (voice != null) {
            tts?.voice = voice
            tts?.language = voice.locale
            tts?.setPitch(1.0f)
        } else {
            tts?.language = Locale("hi", "IN")
            tts?.setPitch(
                when (selected) {
                    "male" -> 0.82f
                    "female" -> 1.18f
                    else -> 1.0f
                }
            )
        }
    }

    private fun voicesJson(): String {
        val voices = tts?.voices.orEmpty().sortedBy { it.locale.language != "hi" }.map { voice ->
            JSONObject().put("name", voice.name).put("lang", voice.locale.toLanguageTag())
        }
        return JSONArray(voices).toString()
    }

    private fun publishVoices() {
        if (!::webView.isInitialized || !ttsReady) return
        webView.post {
            webView.evaluateJavascript(
                "window.updateNativeVoices && window.updateNativeVoices(${voicesJson()})",
                null
            )
        }
    }

    private fun saveToDownloads(bytes: ByteArray, fileName: String, mime: String) {
        try {
            val (output, uri) = createDownload(safeName(fileName), mime)
            output.use { it.write(bytes) }
            uri?.let {
                val values = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
                contentResolver.update(it, values, null, null)
            }
            toastPage("File Downloads/StoryForge mein save ho gayi.")
        } catch (_: Exception) {
            toastPage("File save fail hui. Phone storage check karein.")
        }
    }

    private fun createDownload(fileName: String, mime: String): Pair<OutputStream, Uri?> {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val normalizedMime = mime.substringBefore(';').ifBlank { "application/octet-stream" }
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, fileName)
                put(MediaStore.MediaColumns.MIME_TYPE, normalizedMime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/StoryForge")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                ?: throw IllegalStateException("Could not create download")
            val output = contentResolver.openOutputStream(uri)
                ?: throw IllegalStateException("Could not open download")
            return Pair(output, uri)
        }
        val directory = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
            ?: throw IllegalStateException("Downloads unavailable")
        return Pair(FileOutputStream(File(directory, fileName)), null)
    }

    private fun safeName(value: String): String =
        value.substringAfterLast('/').replace(Regex("[^A-Za-z0-9._-]"), "_").take(100)

    private fun toastPage(message: String) {
        runOnUiThread {
            Toast.makeText(this, message, Toast.LENGTH_LONG).show()
            if (::webView.isInitialized) {
                webView.evaluateJavascript("window.showToast && window.showToast(${org.json.JSONObject.quote(message)})", null)
            }
        }
    }

    override fun onDestroy() {
        openDownloads.values.forEach { pending ->
            try { pending.first.close() } catch (_: Exception) { }
            pending.second?.let { contentResolver.delete(it, null, null) }
        }
        openDownloads.clear()
        tts?.stop()
        tts?.shutdown()
        webView.destroy()
        super.onDestroy()
    }

    @Suppress("OVERRIDE_DEPRECATION")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }
}
