# Android Preview

O perfil `preview` do EAS gera um APK instalável para testes internos.

## Conteúdo desta versão
- Gerenciador de provedores com preferência local de fonte de áudio.
- Player em tela cheia com progresso, controles e letras LRCLIB.
- Mini player abre a tela completa.

## Build
O workflow `Expo Preview Android` solicita o build pelo EAS usando `EXPO_TOKEN` e as variáveis de ambiente configuradas nos GitHub Actions Secrets.

O APK é publicado como artefato no projeto Expo/EAS. Não incluir tokens ou chaves privadas no repositório.

Última atualização: workflow de build habilitado para esta branch.
