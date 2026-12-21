import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router } from 'expo-router';
import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState
} from 'react';
import { Alert } from 'react-native';
import { Musica, pesquisar, resolverAudio, resolverStreamNewPipe, urlStreamCompleta } from '../lib/apiMusica';
import { obterArquivoMusicaBaixada } from '../app/services/DownloadMusica';
import { carregarFilaPersistida, salvarFilaPersistida } from '../app/services/PersistenciaFilaPlayer';


type EstadoPlayer = 'parado' | 'carregando' | 'tocando' | 'pausado' | 'erro';

type ContextoPlayerValor = {
    faixaAtual: Musica | null;
    lista: Musica[];
    estado: EstadoPlayer;
    erro: string | null;
    posicao: number;   // segundos
    duracao: number;   // segundos
    repetir: boolean;
    aleatorio: boolean;
    tocar: (musica: Musica, novaLista?: Musica[]) => Promise<void>;
    pausar: () => void;
    retomar: () => void;
    parar: () => void;
    proxima: () => void;
    anterior: () => void;
    alternarRepeticao: () => void;
    alternarAleatorio: () => void;
    adicionarAFila: (musica: Musica) => void;
};


const ContextoPlayer = createContext<ContextoPlayerValor | null>(null);

export function ProvedorPlayer({ children }: { children: React.ReactNode }) {
    const [faixaAtual, setFaixaAtual] = useState<Musica | null>(null);
    const [lista, setLista] = useState<Musica[]>([]);
    const [indiceAtual, setIndiceAtual] = useState<number>(-1);
    const [estado, setEstado] = useState<EstadoPlayer>('parado');
    const [erroMsg, setErroMsg] = useState<string | null>(null);
    const [repetir, setRepetir] = useState(false);
    const [aleatorio, setAleatorio] = useState(false);
    const requisicaoAtual = useRef(0);
    const iniciarAoCarregar = useRef(false);
    const tentouFallbackRef = useRef(false);
    const alternativasRef = useRef<Musica[]>([]);
    const indiceAlternativaRef = useRef(0);
    const persistenciaCarregada = useRef(false);
    const faixaRestauradaSemAudio = useRef(false);

    const player = useAudioPlayer(null);
    const status = useAudioPlayerStatus(player);
    const statusError = 'error' in status ? status.error : null;

    // Configura sessão de áudio para reprodução em segundo plano
    useEffect(() => {
        setAudioModeAsync({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
            interruptionMode: 'doNotMix',
        }).catch(e => console.warn('[Player] setAudioModeAsync falhou:', e));
    }, []);

    // Restaura a fila local sem depender da API ou de URLs temporárias.
    useEffect(() => {
        let ativo = true;
        carregarFilaPersistida().then(estadoSalvo => {
            if (!ativo) return;
            if (estadoSalvo) {
                setLista(estadoSalvo.lista);
                setIndiceAtual(estadoSalvo.indiceAtual);
                if (estadoSalvo.indiceAtual >= 0) {
                    setFaixaAtual(estadoSalvo.lista[estadoSalvo.indiceAtual] ?? null);
                    faixaRestauradaSemAudio.current = true;
                }
                setRepetir(estadoSalvo.repetir);
                setAleatorio(estadoSalvo.aleatorio);
            }
            persistenciaCarregada.current = true;
        }).catch(erro => {
            console.warn('[Player] Falha ao restaurar fila:', erro);
            persistenciaCarregada.current = true;
        });
        return () => { ativo = false; };
    }, []);

    // Salva fila e preferências localmente para sobreviver ao encerramento do app.
    useEffect(() => {
        if (!persistenciaCarregada.current) return;
        void salvarFilaPersistida({ lista, indiceAtual, repetir, aleatorio });
    }, [lista, indiceAtual, repetir, aleatorio]);

    // Sincroniza o estado com o status nativo do expo-audio.
    React.useEffect(() => {
        if (!faixaAtual) {
            setEstado('parado');
            setErroMsg(null);
            return;
        }

        if (statusError) {
            setEstado('erro');
            return;
        }

        if (erroMsg) {
            setEstado('erro');
            return;
        }

        if (status.playing) {
            setEstado('tocando');
        } else if (faixaRestauradaSemAudio.current) {
            setEstado('pausado');
        } else if (!status.isLoaded || status.isBuffering || estado === 'carregando') {
            setEstado('carregando');
        } else {
            setEstado('pausado');
        }
    }, [status.playing, status.isLoaded, status.isBuffering, statusError, faixaAtual, erroMsg, estado]);

    // expo-audio expõe falhas de rede/formato no próprio status. Antes elas
    // ficavam invisíveis e o player podia permanecer eternamente carregando.
    useEffect(() => {
        if (!statusError || !faixaAtual) return;
        iniciarAoCarregar.current = false;
        console.error('[Player] Falha nativa ao carregar/reproduzir áudio:', {
            source: faixaAtual.source,
            id: faixaAtual.id,
            error: statusError,
        });
        setErroMsg(`Não foi possível carregar o áudio de ${faixaAtual.source}: ${statusError}`);
        setEstado('erro');
    }, [statusError, faixaAtual?.id, faixaAtual?.source]);

    // HLS (SoundCloud) pode levar alguns segundos para carregar o manifesto.
    // Iniciar somente quando o player reportar a fonte pronta evita perder o
    // comando play enviado logo após replace() em conexões móveis lentas.
    useEffect(() => {
        if (!iniciarAoCarregar.current || !status.isLoaded || statusError) return;
        iniciarAoCarregar.current = false;
        try {
            player.play();
        } catch (erro) {
            console.error('[Player] Falha ao iniciar após carregar:', erro);
            setErroMsg(erro instanceof Error ? erro.message : 'Falha ao iniciar o áudio.');
            setEstado('erro');
        }
    }, [status.isLoaded, statusError, player]);

    // Alguns provedores encerram a conexão sem propagar um erro nativo. Evita
    // que a interface fique carregando indefinidamente nesses casos.
    useEffect(() => {
        if (!faixaAtual || (estado !== 'carregando' && estado !== 'erro')) return;

        const limite = setTimeout(async () => {
            const requisicao = requisicaoAtual.current;
            if (!tentouFallbackRef.current && faixaAtual) {
                tentouFallbackRef.current = true;
                try {
                    const { musicas } = await pesquisar(`${faixaAtual.artista} ${faixaAtual.titulo}`);
                    if (requisicao !== requisicaoAtual.current) return;
                    const vistos = new Set([`${faixaAtual.source}:${faixaAtual.id}`]);
                    alternativasRef.current = musicas.filter(item => {
                        if (item.source.toLowerCase() === 'youtube') return false;
                        const key = `${item.source}:${item.id}`;
                        if (!item.streamUrl || vistos.has(key)) return false;
                        vistos.add(key);
                        return true;
                    });
                    indiceAlternativaRef.current = 0;
                } catch (erro) {
                    console.warn('[Player] Não foi possível buscar fontes alternativas:', erro);
                }
            }

            const tentarProximaAlternativa = async (): Promise<boolean> => {
                while (indiceAlternativaRef.current < alternativasRef.current.length) {
                const alternativa = alternativasRef.current[indiceAlternativaRef.current++];
                if (requisicao !== requisicaoAtual.current) return false;
                const urlFallback = urlStreamCompleta(alternativa.streamUrl);

                setFaixaAtual(alternativa);
                setErroMsg(null);
                setEstado('carregando');
                iniciarAoCarregar.current = true;
                player.replace({ uri: urlFallback });
                setTimeout(() => {
                    if (requisicao !== requisicaoAtual.current || player.playing) return;
                    void tentarProximaAlternativa().then(tentou => {
                        if (!tentou) {
                            const mensagem = 'As fontes encontradas não responderam. Tente outra música.';
                            player.pause();
                            setErroMsg(mensagem);
                            setEstado('erro');
                            Alert.alert('Não foi possível reproduzir', mensagem);
                        }
                    });
                }, 20_000);
                return true;
                }
                return false;
            };

            if (await tentarProximaAlternativa()) return;

            const mensagem = 'As fontes encontradas não responderam. Tente outra música.';
            player.pause();
            setErroMsg(mensagem);
            setEstado('erro');
            Alert.alert('Não foi possível reproduzir', mensagem);
        }, 20_000);

        return () => clearTimeout(limite);
    }, [faixaAtual?.id, faixaAtual?.source, estado, player]);

    const tocar: ContextoPlayerValor['tocar'] = useCallback(async (musica, novaLista) => {
        const requisicao = ++requisicaoAtual.current;
        faixaRestauradaSemAudio.current = false;
        tentouFallbackRef.current = false;
        alternativasRef.current = [];
        indiceAlternativaRef.current = 0;
        try {
            setEstado('carregando');
            setErroMsg(null);
            player.pause();

            const listaReferencia = novaLista || lista;
            if (novaLista) setLista(novaLista);

            const index = listaReferencia.findIndex(m => m.id === musica.id && m.source === musica.source);
            setIndiceAtual(index);
            setFaixaAtual(musica);

            let url = obterArquivoMusicaBaixada(musica) ?? '';
            if (!url && musica.streamUrl) {
                const rawStream = musica.streamUrl.trim();
                const ehRotaResolver = rawStream.includes('/resolver?') || rawStream.startsWith('/resolver');
                const ehLinkYoutube = rawStream.includes('youtube.com/watch') || rawStream.includes('youtu.be/');
                if (!ehRotaResolver && !ehLinkYoutube) url = urlStreamCompleta(rawStream);
            }
            if (!url) {
                try {
                    const ehYoutube = musica.source.toLowerCase() === 'youtube';
                    const urlYoutube = ehYoutube
                        ? `https://www.youtube.com/watch?v=${encodeURIComponent(musica.id)}`
                        : '';
                    let resolucao;
                    if (ehYoutube) {
                        try {
                            resolucao = await resolverStreamNewPipe(urlYoutube);
                        } catch (erroNewPipe) {
                            console.warn('[Player] NewPipe indisponível; tentando outras fontes:', erroNewPipe);
                        }
                    }
                    if (!resolucao) resolucao = await resolverAudio(musica.artista, musica.titulo);
                    if (requisicao !== requisicaoAtual.current) return;
                    url = urlStreamCompleta(resolucao.url || resolucao.streamUrl || '');
                } catch (erroResolucao) {
                    if (requisicao !== requisicaoAtual.current) return;
                    console.warn('[Player] Nenhuma fonte de áudio foi encontrada:', erroResolucao);
                    const mensagem = 'Áudio não disponível para esta música no momento.';
                    setErroMsg(mensagem);
                    setEstado('erro');
                    Alert.alert('Não foi possível reproduzir', mensagem);
                    return;
                }
            }

            if (!url) {
                const mensagem = 'Não encontramos uma fonte de áudio válida para esta faixa.';
                setErroMsg(mensagem);
                setEstado('erro');
                Alert.alert('Erro na reprodução', mensagem);
                return;
            }

            if (requisicao !== requisicaoAtual.current) return;
            iniciarAoCarregar.current = true;
            player.replace({ uri: url });

            // Registra a sessão de mídia antes de iniciar a faixa.
            try {
                player.setActiveForLockScreen(true, {
                    title: musica.titulo,
                    artist: musica.artista,
                    albumTitle: musica.album || musica.artista,
                    ...(musica.capa ? { artworkUrl: musica.capa } : {}),
                }, {
                    showSeekBackward: true,
                    showSeekForward: true,
                });
            } catch (erro) {
                console.warn('[Player] Controles do sistema indisponíveis:', erro);
            }

            // O autoplay é disparado somente pelo efeito que observa isLoaded.
            // Chamar play imediatamente após replace() pode competir com o
            // carregamento da fonte em dispositivos Android mais lentos.

        } catch (e) {
            if (requisicao !== requisicaoAtual.current) return;
            console.error('[Player] Erro ao tocar:', e);
            const mensagem = e instanceof Error
                ? e.message
                : 'Ocorreu uma falha ao iniciar a reprodução. Tente novamente.';
            setErroMsg(mensagem);
            setEstado('erro');
            Alert.alert('Erro ao carregar áudio', mensagem);
        }
    }, [player, lista, setEstado, setErroMsg, setLista, setIndiceAtual, setFaixaAtual]);

    const proxima = useCallback(() => {
        if (lista.length === 0) return;

        let proximoIndice: number;
        if (aleatorio) {
            proximoIndice = Math.floor(Math.random() * lista.length);
        } else {
            proximoIndice = (indiceAtual + 1) % lista.length;
        }

        tocar(lista[proximoIndice]);
    }, [lista, indiceAtual, aleatorio, tocar]);

    const anterior = useCallback(() => {
        if (lista.length === 0) return;

        // Se já passou de 3 segundos, reinicia a música atual
        if (status.currentTime && status.currentTime > 3) {
            player.seekTo(0);
            return;
        }

        const indiceAnterior = (indiceAtual - 1 + lista.length) % lista.length;
        tocar(lista[indiceAnterior]);
    }, [lista, indiceAtual, status.currentTime, player, tocar]);

    const alternarRepeticao = () => setRepetir(!repetir);
    const alternarAleatorio = () => setAleatorio(!aleatorio);

    const adicionarAFila = useCallback((musica: Musica) => {
        setLista(prev => {
            // Evita duplicatas na fila
            const jaExiste = prev.some(m => m.id === musica.id && m.source === musica.source);
            if (jaExiste) return prev;
            // Insere logo após a faixa atual
            const novaLista = [...prev];
            const insercao = indiceAtual >= 0 ? indiceAtual + 1 : novaLista.length;
            novaLista.splice(insercao, 0, musica);
            return novaLista;
        });
    }, [indiceAtual]);

    // Sincroniza a propriedade loop nativa do player com o estado do contexto
    React.useEffect(() => {
        player.loop = repetir;
    }, [player, repetir]);

    React.useEffect(() => {
        if (status.isLoaded && status.didJustFinish && !player.loop) {
            proxima();
        }
    }, [status.isLoaded, status.didJustFinish, player.loop, proxima]);

    // Mantém título, artista e capa atualizados no controle de mídia quando
    // a faixa muda enquanto o app está em segundo plano.
    React.useEffect(() => {
        if (!faixaAtual) return;

        const metadata = {
            title: faixaAtual.titulo,
            artist: faixaAtual.artista,
            albumTitle: faixaAtual.album || faixaAtual.artista,
            ...(faixaAtual.capa ? { artworkUrl: faixaAtual.capa } : {}),
        };

        try {
            player.setActiveForLockScreen(true, metadata, {
                showSeekBackward: true,
                showSeekForward: true,
            });
        } catch (erro) {
            console.warn('[Player] Não foi possível ativar os controles do sistema:', erro);
        }

        try {
            player.updateLockScreenMetadata(metadata);
        } catch (erro) {
            console.warn('[Player] Não foi possível atualizar os controles:', erro);
        }
    }, [faixaAtual, player]);

    const pausar = useCallback(() => {
        player.pause();
    }, [player]);

    const retomar = useCallback(() => {
        if (faixaAtual && faixaRestauradaSemAudio.current) {
            void tocar(faixaAtual);
            return;
        }
        setErroMsg(null);
        setEstado('carregando');
        if (faixaAtual) {
            try {
                player.setActiveForLockScreen(true, {
                    title: faixaAtual.titulo,
                    artist: faixaAtual.artista,
                    albumTitle: faixaAtual.album || faixaAtual.artista,
                    ...(faixaAtual.capa ? { artworkUrl: faixaAtual.capa } : {}),
                }, {
                    showSeekBackward: true,
                    showSeekForward: true,
                });
            } catch (erro) {
                console.warn('[Player] Não foi possível reativar os controles do sistema:', erro);
            }
        }

        player.play();
    }, [player, faixaAtual, tocar]);

    const parar = useCallback(() => {
        requisicaoAtual.current += 1;
        iniciarAoCarregar.current = false;
        player.pause();
        try {
            player.setActiveForLockScreen(false);
        } catch (_) {
            try { player.clearLockScreenControls(); } catch (_) { }
        }
        setFaixaAtual(null);
    }, [player]);

    const posicao = status.isLoaded ? (status.currentTime ?? 0) : 0;
    const duracao = status.isLoaded ? (status.duration ?? 0) : 0;

    return (
        <ContextoPlayer.Provider
            value={{
                faixaAtual,
                lista,
                estado,
                erro: erroMsg,
                posicao,
                duracao,
                repetir,
                aleatorio,
                tocar,
                pausar,
                retomar,
                parar,
                proxima,
                anterior,
                alternarRepeticao,
                alternarAleatorio,
                adicionarAFila
            }}
        >
            {children}
        </ContextoPlayer.Provider>
    );
}

export const usePlayer = () => {
    const contexto = useContext(ContextoPlayer);
    if (!contexto) {
        throw new Error('usePlayer deve ser usado dentro de ProvedorPlayer');
    }
    return contexto;
};
