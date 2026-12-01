package com.ffreita_s.vibesom

import android.content.ComponentName
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.ffreita_s.vibesom.music.MusicProviders
import com.ffreita_s.vibesom.music.MusicTrack
import com.ffreita_s.vibesom.playback.PlaybackService
import com.google.common.util.concurrent.MoreExecutors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                VibeSomScreen()
            }
        }
    }
}

@androidx.compose.runtime.Composable
private fun VibeSomScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var controller by remember { mutableStateOf<MediaController?>(null) }
    var query by remember { mutableStateOf("") }
    var tracks by remember { mutableStateOf<List<MusicTrack>>(emptyList()) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var currentTitle by remember { mutableStateOf("Nenhuma música") }
    var currentArtist by remember { mutableStateOf("") }
    var playing by remember { mutableStateOf(false) }

    val sessionToken = remember {
        SessionToken(context, ComponentName(context, PlaybackService::class.java))
    }
    val controllerFuture = remember(sessionToken) {
        MediaController.Builder(context, sessionToken).buildAsync()
    }

    DisposableEffect(controllerFuture) {
        controllerFuture.addListener(
            { runCatching { controller = controllerFuture.get() } },
            MoreExecutors.directExecutor()
        )
        onDispose {
            MediaController.releaseFuture(controllerFuture)
            controller = null
        }
    }

    LaunchedEffect(controller) {
        val activeController = controller ?: return@LaunchedEffect
        while (true) {
            playing = activeController.isPlaying
            currentTitle = activeController.currentMediaItem?.mediaMetadata?.title?.toString()
                ?: "Nenhuma música"
            currentArtist = activeController.currentMediaItem?.mediaMetadata?.artist?.toString().orEmpty()
            delay(500)
        }
    }

    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("VibeSom", style = MaterialTheme.typography.headlineLarge)
            Text("Música independente, reprodução nativa e sem API própria.")

            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("Buscar música ou artista") },
                singleLine = true
            )

            Button(
                onClick = {
                    scope.launch {
                        loading = true
                        error = null
                        try {
                            tracks = MusicProviders.registry.search(query)
                            if (tracks.isEmpty()) error = "Nenhuma faixa completa disponível nesta fonte."
                        } catch (exception: Exception) {
                            error = exception.message ?: "Falha ao pesquisar."
                        } finally {
                            loading = false
                        }
                    }
                },
                enabled = query.isNotBlank() && !loading
            ) {
                Text("Pesquisar")
            }

            if (loading) CircularProgressIndicator()
            error?.let { Text(it, color = MaterialTheme.colorScheme.error) }

            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp)) {
                    Text("Tocando agora", style = MaterialTheme.typography.titleSmall)
                    Text(currentTitle, style = MaterialTheme.typography.titleMedium)
                    Text(currentArtist, style = MaterialTheme.typography.bodyMedium)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { if (playing) controller?.pause() else controller?.play() },
                            enabled = controller != null
                        ) { Text(if (playing) "Pausar" else "Continuar") }
                        Button(
                            onClick = { controller?.seekToPreviousMediaItem() },
                            enabled = (controller?.mediaItemCount ?: 0) > 0
                        ) { Text("Anterior") }
                        Button(
                            onClick = { controller?.seekToNextMediaItem() },
                            enabled = (controller?.mediaItemCount ?: 0) > 1
                        ) { Text("Próxima") }
                    }
                }
            }

            LazyColumn(
                modifier = Modifier.fillMaxWidth().weight(1f),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(tracks, key = { "${it.providerId}:${it.id}" }) { track ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(12.dp)) {
                            Text(track.title, style = MaterialTheme.typography.titleMedium)
                            Text(track.artist, style = MaterialTheme.typography.bodyMedium)
                            Text(
                                "Audius • ${track.durationMs / 60000}:${((track.durationMs / 1000) % 60).toString().padStart(2, '0')}",
                                style = MaterialTheme.typography.labelSmall
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(onClick = {
                                    scope.launch {
                                        runCatching {
                                            val stream = MusicProviders.registry.resolve(track)
                                            val item = MediaItem.Builder()
                                                .setMediaId("${track.providerId}:${track.id}")
                                                .setUri(Uri.parse(stream.url))
                                                .setMediaMetadata(
                                                    MediaMetadata.Builder()
                                                        .setTitle(track.title)
                                                        .setArtist(track.artist)
                                                        .setArtworkUri(track.artworkUrl?.let(Uri::parse))
                                                        .build()
                                                )
                                                .build()
                                            controller?.setMediaItem(item)
                                            controller?.prepare()
                                            controller?.play()
                                        }.onFailure {
                                            error = it.message ?: "Não foi possível iniciar a reprodução."
                                        }
                                    }
                                }, enabled = controller != null) {
                                    Text("Tocar")
                                }
                                Button(onClick = {
                                    scope.launch {
                                        runCatching {
                                            val stream = MusicProviders.registry.resolve(track)
                                            val item = MediaItem.Builder()
                                                .setMediaId("${track.providerId}:${track.id}")
                                                .setUri(Uri.parse(stream.url))
                                                .setMediaMetadata(
                                                    MediaMetadata.Builder()
                                                        .setTitle(track.title)
                                                        .setArtist(track.artist)
                                                        .setArtworkUri(track.artworkUrl?.let(Uri::parse))
                                                        .build()
                                                )
                                                .build()
                                            val active = controller ?: return@runCatching
                                            val startNow = active.mediaItemCount == 0
                                            active.addMediaItem(item)
                                            if (startNow) {
                                                active.prepare()
                                                active.play()
                                            }
                                        }.onFailure {
                                            error = it.message ?: "Não foi possível adicionar à fila."
                                        }
                                    }
                                }, enabled = controller != null) {
                                    Text("Fila +")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
