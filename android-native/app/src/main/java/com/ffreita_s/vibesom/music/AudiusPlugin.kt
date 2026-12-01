package com.ffreita_s.vibesom.music

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URLEncoder
import java.net.URL

class AudiusPlugin : MetadataProvider, AudioSourceProvider {
    override val id: String = "audius"

    private val discoveryProviders = listOf(
        "https://discoveryprovider.audius.co",
        "https://discoveryprovider2.audius.co",
        "https://discoveryprovider3.audius.co"
    )

    override suspend fun searchTracks(query: String): List<MusicTrack> = withContext(Dispatchers.IO) {
        val normalized = query.trim()
        if (normalized.isEmpty()) return@withContext emptyList()

        for (baseUrl in discoveryProviders) {
            try {
                val encoded = URLEncoder.encode(normalized, Charsets.UTF_8.name())
                val endpoint = "$baseUrl/v1/tracks/search?query=$encoded&limit=30&app_name=VibeSom"
                val response = requestJson(endpoint)
                val data = response.optJSONArray("data") ?: continue
                val tracks = buildList {
                    for (index in 0 until data.length()) {
                        val item = data.optJSONObject(index) ?: continue
                        if (!item.has("id") || item.optString("title").isBlank()) continue
                        if (!item.optBoolean("is_streamable", true)) continue
                        if (item.optBoolean("is_stream_gated", false)) continue

                        val user = item.optJSONObject("user")
                        val artwork = item.optJSONObject("artwork")
                        val cover = artwork?.optString("1000x1000")
                            ?.takeIf { !it.isNullOrBlank() }
                            ?: artwork?.optString("480x480")
                                ?.takeIf { !it.isNullOrBlank() }

                        add(
                            MusicTrack(
                                id = item.optString("id"),
                                providerId = id,
                                title = item.optString("title"),
                                artist = user?.optString("name")
                                    ?.takeIf { !it.isNullOrBlank() }
                                    ?: user?.optString("handle")
                                        ?.takeIf { !it.isNullOrBlank() }
                                    ?: "Artista independente",
                                album = null,
                                durationMs = item.optLong("duration", 0L) * 1000L,
                                artworkUrl = cover
                            )
                        )
                    }
                }
                if (tracks.isNotEmpty()) return@withContext tracks
            } catch (_: Exception) {
                // Tenta o próximo discovery provider público.
            }
        }

        emptyList()
    }

    override suspend fun resolve(track: MusicTrack): ResolvedAudio? {
        if (track.providerId != id) return null
        val provider = discoveryProviders.firstOrNull() ?: return null
        return ResolvedAudio(
            url = "$provider/v1/tracks/${URLEncoder.encode(track.id, Charsets.UTF_8.name())}/stream?app_name=VibeSom",
            mimeType = "audio/mpeg"
        )
    }

    private fun requestJson(endpoint: String): JSONObject {
        val connection = URL(endpoint).openConnection() as HttpURLConnection
        connection.requestMethod = "GET"
        connection.connectTimeout = 9000
        connection.readTimeout = 12000
        connection.setRequestProperty("Accept", "application/json")
        connection.setRequestProperty("User-Agent", "VibeSom-Android/0.1")

        try {
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (status !in 200..299) error("Audius respondeu HTTP $status")
            return JSONObject(body)
        } finally {
            connection.disconnect()
        }
    }
}
