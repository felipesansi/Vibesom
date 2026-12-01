# VibeSom Android nativo

Estado da reconstrução: fundação Android nativa criada na branch `rewrite/spotube-native-architecture`.

- Interface inicial em Jetpack Compose.
- Reprodução por AndroidX Media3 e `MediaSessionService`.
- Contratos independentes para metadados e resolução de áudio.
- Primeiro provedor público: Audius.
- Pipeline de APK debug em GitHub Actions.

O app Expo permanece preservado durante a migração. Não considerar esta versão como substituta de produção até concluir os testes reais de reprodução, fila, controles de mídia, persistência e catálogo.
