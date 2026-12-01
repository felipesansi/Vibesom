package com.ffreita_s.vibesom.music

object MusicProviders {
    private val audius by lazy { AudiusPlugin() }

    val registry by lazy {
        MusicProviderRegistry(
            metadataProviders = listOf(audius),
            audioProviders = listOf(audius)
        )
    }
}
