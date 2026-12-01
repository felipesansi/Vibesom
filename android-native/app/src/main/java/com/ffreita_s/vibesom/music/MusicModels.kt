package com.ffreita_s.vibesom.music

data class MusicTrack(
    val id: String,
    val providerId: String,
    val title: String,
    val artist: String,
    val album: String?,
    val durationMs: Long,
    val artworkUrl: String?
)

data class ResolvedAudio(
    val url: String,
    val mimeType: String? = null,
    val requestHeaders: Map<String, String> = emptyMap()
)

interface MetadataProvider {
    val id: String
    suspend fun searchTracks(query: String): List<MusicTrack>
}

interface AudioSourceProvider {
    val id: String
    suspend fun resolve(track: MusicTrack): ResolvedAudio?
}

class MusicProviderRegistry(
    val metadataProviders: List<MetadataProvider>,
    val audioProviders: List<AudioSourceProvider>
) {
    suspend fun search(query: String): List<MusicTrack> =
        metadataProviders.flatMap { provider -> provider.searchTracks(query) }
            .distinctBy { "${it.providerId}:${it.id}" }

    suspend fun resolve(track: MusicTrack): ResolvedAudio {
        val provider = audioProviders.firstOrNull { it.id == track.providerId }
            ?: error("A fonte de áudio '${track.providerId}' não está instalada.")
        return provider.resolve(track)
            ?: error("A fonte não disponibilizou um stream reproduzível para esta faixa.")
    }
}
