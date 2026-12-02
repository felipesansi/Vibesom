# Arquitetura de áudio independente do backend

## Objetivo

Busca e reprodução de músicas não dependem mais da API própria do VibeSom. O aplicativo consulta provedores públicos diretamente e entrega URLs HTTPS ao único player nativo baseado em `expo-audio`.

## Fontes integradas

- **Audius:** pesquisa e reprodução de faixas que os próprios criadores disponibilizam para streaming. O aplicativo tenta os discovery providers públicos em sequência.
- **Apple iTunes Search:** metadados e prévias oficiais quando disponíveis. A prévia não equivale à faixa completa.
- **Arquivos locais:** arquivos baixados pelo usuário e armazenados no diretório privado do aplicativo podem ser reproduzidos sem conexão.
- **YouTube:** continua no fluxo oficial incorporado como vídeo. Não é convertido em áudio nem extraído.

## Fluxo de reprodução

1. A tela chama `pesquisar()`, que agora delega a `src/lib/fontesLocais.ts`.
2. `fontesLocais.ts` consulta Audius e iTunes diretamente, sem chamar `EXPO_PUBLIC_API_URL`.
3. Ao tocar uma faixa, `ContextoPlayer` prioriza o arquivo local; caso não exista, usa a URL HTTPS entregue pela fonte.
4. Se a faixa restaurada não tiver URL (URLs temporárias não são persistidas), `resolverAudio()` procura novamente no Audius diretamente.
5. O mesmo `ProvedorPlayer` atende mini-player, fila e controles de mídia do sistema.

## O que não exige servidor próprio

- Pesquisa básica de faixas nos provedores integrados.
- Reprodução de streams HTTPS públicos disponibilizados pelos provedores.
- Reprodução de arquivos já baixados.
- Persistência local da fila e das preferências do player.

## O que continua opcional ou separado

Autenticação, sincronização de favoritos, playlists na nuvem, artistas seguidos e recursos específicos do Supabase/API continuam sendo funcionalidades separadas. A retirada da API musical não migra automaticamente esses dados para armazenamento local.

## Limites importantes

- Audius não possui todo o catálogo comercial; a disponibilidade depende dos criadores e dos discovery providers.
- As prévias Apple são curtas e não devem ser apresentadas como faixas completas.
- Nenhuma fonte pública garante disponibilidade permanente, reprodução offline ou ausência de restrições.
- Não contorne DRM, paywalls, autenticação, bloqueios regionais ou termos dos provedores.
- Para ouvir offline, é necessário um arquivo efetivamente armazenado no dispositivo e permitido para download.

## Validação Android

Executar no projeto:

```bash
npm ci
npx expo-doctor
npx tsc --noEmit
npx expo export --platform android
```

Depois validar em APK instalado: pesquisa sem API própria, reprodução Audius, prévia Apple, tela bloqueada, Bluetooth, interrupções, retomada da fila e reprodução de arquivo local em modo avião.
