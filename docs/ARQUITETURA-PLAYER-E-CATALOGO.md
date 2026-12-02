# VibeSom — arquitetura de revisão

## Stack obrigatória
- React Native 0.81 / Expo SDK 54
- Expo Router e TypeScript/JavaScript
- expo-audio para fontes diretas e HLS compatível
- react-native-webview somente para player oficial incorporado quando aplicável
- Supabase para autenticação e biblioteca sincronizada
- API VibeSom em Node.js/Fastify
- Não migrar o aplicativo para Kotlin/Compose ou Flutter.

## Princípios
1. A UI não resolve streams: chama uma camada de serviço.
2. Metadados e fonte de reprodução são entidades distintas.
3. A fila guarda IDs e metadados, nunca depende de URL temporária persistida.
4. Resolver a URL de áudio imediatamente antes de reproduzir.
5. O player aguarda a fonte ficar carregada antes de iniciar.
6. YouTube abre no player oficial; não extrair áudio nem contornar restrições.
7. Mostrar claramente quando uma faixa é apenas link/player externo e quando pode tocar no player nativo.

## Contrato de reprodução
```ts
type TipoReproducao = 'direct' | 'hls' | 'official_player' | 'external';

type FonteReproducao = {
  source: string;
  id: string;
  playbackType: TipoReproducao;
  streamUrl?: string;
  playerUrl?: string;
  expiresAt?: number;
};
```

## Fluxo recomendado
1. Busca agregada retorna faixa normalizada e fontes candidatas.
2. Usuário seleciona faixa.
3. Serviço resolve a fonte atual; valida tipo e URL.
4. Player troca a fonte e aguarda status carregado.
5. Inicia reprodução e sincroniza controles/metadata de mídia.
6. Se falhar, registra provider + etapa + status e tenta outra fonte compatível sem repetir a mesma combinação source/id.
7. Fila persistida mantém metadados e identificadores, não URLs temporárias.

## P0
- Corrigido o início antecipado do play no ContextoPlayer: a reprodução agora depende do efeito que aguarda `status.isLoaded`.
- Revisar o fluxo de busca para evitar misturar resultados de metadados com faixas reproduzíveis.
- Garantir que uma falha de provider não bloqueie os demais.

## P1
- Padronizar contrato de busca/resolução com a API.
- Cache local de metadados, cancelamento de buscas antigas e deduplicação.
- Testes de fila, troca rápida de faixa, interrupção de áudio, fone/Bluetooth e retomada.
- Verificar lockscreen/background em build nativo Android; Expo Go não é validação suficiente.

## Limites
Não prometer catálogo completo equivalente ao Spotify: disponibilidade depende dos catálogos, licenças e termos de cada fonte. Priorizar estabilidade e faixas integrais legalmente disponíveis.
