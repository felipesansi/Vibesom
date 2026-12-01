# Reconstrução arquitetural do VibeSom baseada na análise do Spotube

## Decisão

A aplicação atual em React Native/Expo será mantida temporariamente enquanto uma implementação Android nativa é construída em `android-native/`. O objetivo é validar o motor de reprodução, o serviço de mídia e a arquitetura de provedores antes de decidir a retirada definitiva do Expo.

A nova base Android usa Kotlin, Jetpack Compose e AndroidX Media3. O serviço de reprodução é dono de uma única instância de ExoPlayer e expõe a sessão para a interface por MediaController.

## Referência analisada

Repositório: https://github.com/team-spotube/spotube

Arquivos estudados na versão atual:
- `composeApp/src/commonMain/.../core/audioplayer/AudioPlayer.kt`: contrato de player e fluxos de estado.
- `composeApp/src/commonMain/.../core/audioplayer/AudioPlayerModels.kt`: modelo de mídia e fila tipada.
- `composeApp/src/commonMain/.../core/audioplayer/AudioPlayerQueue.kt`: operações isoladas de fila.
- `composeApp/src/androidMain/.../core/audioplayer/AudioPlayer.android.kt`: implementação Android com ExoPlayer.
- `composeApp/src/androidMain/.../media/PlaybackService.kt`: MediaLibraryService e MediaSession para integração do sistema.
- `plugin_interfaces/.../plugin_apis/audio/AudioAPI.kt` e `AudioModels.kt`: contrato de plugins de áudio e modelos de streams.
- `modules/plugin/PluginManager.kt`: instalação, ciclo de vida e isolamento de plugins.
- `modules/search/SearchRepository.kt`: busca desacoplada do provedor de metadados.

A versão atual do repositório Spotube declara AGPL-3.0-or-later no arquivo LICENSE. Esta implementação do VibeSom usa os conceitos e contratos como referência, sem copiar arquivos ou trechos de código do Spotube. Qualquer reutilização futura de código exige revisão da licença e cumprimento das obrigações da AGPL.

## Arquitetura alvo do VibeSom

```text
Compose UI
   |
   +-- Search / Library / Queue / Downloads
   |
   +-- MusicProviderRegistry
   |      +-- MetadataProvider[]
   |      +-- AudioSourceProvider[]
   |
   +-- PlaybackController (MediaController)
             |
             v
       PlaybackService
             |
       MediaSession + ExoPlayer
             |
       Android notification / lock screen / Bluetooth
```

### Regras

1. O serviço Android é o único proprietário do ExoPlayer.
2. A interface nunca cria outro player.
3. Metadados e streams são contratos diferentes.
4. Um provedor pode oferecer metadados, áudio ou ambos.
5. O resolvedor tenta provedores registrados e valida disponibilidade antes de tocar.
6. A fila guarda identificadores e metadados; URLs temporárias não são a identidade da faixa.
7. Streams devem ser fornecidos publicamente pelo provedor ou por autorização válida.
8. Não extrair conteúdo protegido, contornar DRM, autenticação, paywalls ou bloqueios de serviços.

## Primeira implementação

- Projeto Android nativo separado em `android-native/`.
- Jetpack Compose para interface inicial.
- AndroidX Media3 ExoPlayer + MediaSessionService para reprodução em segundo plano.
- Contratos independentes `MetadataProvider` e `AudioSourceProvider`.
- Audius como primeiro provedor de faixas completas públicas.
- Sem dependência do backend VibeSom para pesquisa ou resolução Audius.

## Próximas fases

1. Validar o APK no CI e testar reprodução real em Android.
2. Implementar fila persistente e estado de reprodução com Room/DataStore.
3. Adicionar cache de metadados e biblioteca local.
4. Implementar downloads somente para fontes que autorizem download.
5. Adicionar provedores independentes, cada um com verificação de disponibilidade e regras próprias.
6. Implementar letras sincronizadas e cache.
7. Migrar telas e funções do app antigo que ainda forem úteis.
8. Desativar Expo/EAS somente depois da paridade funcional validada.

## Limites de catálogo

Audius fornece faixas disponibilizadas pelos seus criadores e não substitui um catálogo licenciado de gravadoras. O VibeSom não promete acesso irrestrito a músicas comerciais protegidas. Para esse catálogo será necessário integrar um fornecedor com direitos de reprodução apropriados.

## Build de desenvolvimento

O workflow Android usa JDK 17 e Gradle 8.13 para produzir APK debug. O build não depende do EAS nem de servidor próprio.
