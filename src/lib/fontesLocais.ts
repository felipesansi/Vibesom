import type { Artista, Musica, ResultadoPesquisa } from './apiMusica';
import * as SecureStore from 'expo-secure-store';

const AUDIUS_PROVIDERS = [
    'https://discoveryprovider.audius.co',
    'https://discoveryprovider2.audius.co',
    'https://discoveryprovider3.audius.co',
];

const APP_NAME = 'VibeSom';
const API_CONFIGURADA = process.env.EXPO_PUBLIC_API_URL?.trim();
const API_BASE = (API_CONFIGURADA && !API_CONFIGURADA.includes('workers.dev')
    ? API_CONFIGURADA
    : 'https://vibesom-api.vercel.app').replace(/\/$/, '');
const TEMPO_LIMITE_MS = 9000;
const CHAVE_FONTE_PREFERIDA = 'vibesom.preferredAudioProvider';
const NOMES_FONTE: Record<string, string[]> = {
    saavn: ['saavn', 'jiosaavn'], soundcloud: ['soundcloud'], audius: ['audius'],
    jamendo: ['jamendo'], archive: ['archive', 'internet archive'], palcomp3: ['palco mp3', 'palcomp3'],
};

async function priorizarFontePreferida(musicas: Musica[]): Promise<Musica[]> {
    try {
        const preferida = await SecureStore.getItemAsync(CHAVE_FONTE_PREFERIDA);
        const nomes = preferida ? NOMES_FONTE[preferida] : undefined;
        if (!nomes?.length) return musicas;
        return [...musicas].sort((a, b) => {
            const aPreferida = nomes.some(nome => a.source.toLowerCase().includes(nome));
            const bPreferida = nomes.some(nome => b.source.toLowerCase().includes(nome));
            return Number(bPreferida) - Number(aPreferida);
        });
    } catch {
        return musicas;
    }
}

type AudiusTrack = {
    id?: string | number;
    title?: string;
    duration?: number;
    artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string } | null;
    user?: { id?: string | number; name?: string; handle?: string; profile_picture?: Record<string, string> | null };
    is_streamable?: boolean;
    is_stream_gated?: boolean;
};

type AudiusUser = {
    id?: string | number;
    name?: string;
    handle?: string;
    profile_picture?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string } | null;
    follower_count?: number;
};

function normalizarTexto(valor: string): string {
    return valor.normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function criarSignalComTimeout(signal?: AbortSignal): { signal: AbortSignal; limpar: () => void } {
    const controlador = new AbortController();
    const abortar = () => controlador.abort();
    if (signal?.aborted) controlador.abort();
    else signal?.addEventListener('abort', abortar, { once: true });
    const timeout = setTimeout(abortar, TEMPO_LIMITE_MS);
    return {
        signal: controlador.signal,
        limpar: () => {
            clearTimeout(timeout);
            signal?.removeEventListener('abort', abortar);
        },
    };
}

async function requisitarDados<T>(url: string, signal?: AbortSignal): Promise<T | null> {
    const controle = criarSignalComTimeout(signal);
    try {
        const response = await fetch(url, {
            signal: controle.signal,
            headers: { Accept: 'application/json' },
        });
        if (!response.ok) return null;
        const payload = await response.json() as { data?: T } | T;
        if (payload && typeof payload === 'object' && 'data' in payload) {
            return (payload as { data?: T }).data ?? null;
        }
        return payload as T;
    } catch (error) {
        if (signal?.aborted) throw error;
        return null;
    } finally {
        controle.limpar();
    }
}

function mapearArtista(user: AudiusUser): Artista | null {
    const nome = user.name?.trim() || user.handle?.trim();
    if (!user.id || !nome) return null;
    const foto = user.profile_picture;
    return {
        id: String(user.id),
        nome,
        source: 'Audius',
        capa: foto?.['480x480'] || foto?.['1000x1000'] || foto?.['150x150'] || null,
        inscritos: typeof user.follower_count === 'number' ? String(user.follower_count) : undefined,
    };
}

function mapearFaixaCompleta(track: AudiusTrack, provider: string): Musica | null {
    if (!track.id || !track.title?.trim() || track.is_streamable === false || track.is_stream_gated === true) {
        return null;
    }
    return {
        source: 'Audius',
        id: String(track.id),
        titulo: track.title,
        artista: track.user?.name || track.user?.handle || 'Artista independente',
        capa: track.artwork?.['1000x1000'] || track.artwork?.['480x480'] || track.artwork?.['150x150'] || null,
        duracao: Number(track.duration || 0),
        streamUrl: `${provider}/v1/tracks/${encodeURIComponent(String(track.id))}/stream?app_name=${APP_NAME}`,
    };
}

function montarArtistasDasFaixas(musicas: Musica[]): Artista[] {
    const artistas = new Map<string, Artista>();
    for (const musica of musicas) {
        const chave = normalizarTexto(musica.artista);
        if (!chave || artistas.has(chave)) continue;
        artistas.set(chave, {
            id: musica.artista,
            nome: musica.artista,
            capa: musica.capa,
            source: musica.source,
        });
    }
    return [...artistas.values()];
}

async function buscarArtistasAudius(termo: string, signal?: AbortSignal): Promise<Artista[]> {
    for (const provider of AUDIUS_PROVIDERS) {
        if (signal?.aborted) throw new Error('Busca cancelada.');
        const params = new URLSearchParams({ query: termo, limit: '20', app_name: APP_NAME });
        const dados = await requisitarDados<AudiusUser[]>(
            `${provider}/v1/users/search?${params.toString()}`,
            signal,
        );
        const artistas = (Array.isArray(dados) ? dados : [])
            .map(mapearArtista)
            .filter((item): item is Artista => item !== null);
        if (artistas.length) return artistas;
    }
    return [];
}

async function buscarFaixasCompletasAudius(termo: string, signal?: AbortSignal): Promise<Musica[]> {
    for (const provider of AUDIUS_PROVIDERS) {
        if (signal?.aborted) throw new Error('Busca cancelada.');
        const params = new URLSearchParams({ query: termo, limit: '30', app_name: APP_NAME });
        const dados = await requisitarDados<AudiusTrack[]>(
            `${provider}/v1/tracks/search?${params.toString()}`,
            signal,
        );
        const musicas = (Array.isArray(dados) ? dados : [])
            .map(track => mapearFaixaCompleta(track, provider))
            .filter((item): item is Musica => item !== null);
        if (musicas.length) return musicas;
    }
    return [];
}

/** Pesquisa artistas e faixas diretamente no catálogo público do Audius, sem backend próprio. */
export async function pesquisarNoDispositivo(
    termo: string,
    signal?: AbortSignal,
): Promise<ResultadoPesquisa> {
    const consulta = termo.trim();
    if (!consulta) return { artistas: [], musicas: [], playlists: [] };
    if (signal?.aborted) throw new Error('Busca cancelada.');

    // Fonte primária: GET /pesquisa da API. A API retorna uma lista de faixas;
    // resultados do YouTube usam URLs oficiais e são reproduzidos pelo iframe.
    try {
        const params = new URLSearchParams({ termo: consulta });
        const response = await fetch(`${API_BASE}/pesquisa?${params.toString()}`, {
            signal,
            headers: { Accept: 'application/json' },
        });
        if (response.ok) {
            const payload = await response.json() as Array<{
                source?: string; id?: string | number; titulo?: string; artista?: string;
                capa?: string | null; duracao?: number; streamUrl?: string; playerUrl?: string; permalinkUrl?: string;
            }>;
            // A busca principal entrega somente faixas com URL de áudio de uma fonte
            // que disponibiliza streaming direto. Resultados YouTube exigem o player
            // oficial e não devem ser convertidos em URLs de áudio pelo aplicativo.
            const musicasApi: Musica[] = (Array.isArray(payload) ? payload : [])
                .filter(item =>
                    item &&
                    item.id !== undefined &&
                    !!item.titulo &&
                    item.source?.toLowerCase() !== 'youtube' &&
                    typeof item.streamUrl === 'string' &&
                    item.streamUrl.length > 0
                )
                .map(item => ({
                    source: item.source || 'Desconhecida',
                    id: String(item.id),
                    titulo: item.titulo!,
                    artista: item.artista || 'Artista desconhecido',
                    capa: item.capa || null,
                    duracao: Number(item.duracao || 0),
                    streamUrl: item.streamUrl!,
                    permalinkUrl: item.source?.toLowerCase() === 'soundcloud' && typeof item.permalinkUrl === 'string'
                        ? item.permalinkUrl
                        : undefined,
                }));
            if (musicasApi.length) {
                const musicasOrdenadas = await priorizarFontePreferida(musicasApi);
                const artistas = new Map<string, Artista>();
                for (const musica of musicasOrdenadas) {
                    const chave = normalizarTexto(musica.artista);
                    if (chave && !artistas.has(chave)) {
                        artistas.set(chave, {
                            id: musica.artista,
                            nome: musica.artista,
                            source: musica.source,
                            capa: musica.capa,
                        });
                    }
                }
                return { artistas: [...artistas.values()], musicas: musicasOrdenadas, playlists: [] };
            }
        }
    } catch (error) {
        if (signal?.aborted) throw error;
    }

    // Fallback de áudio público: Audius, sem tentar extrair áudio do YouTube.
    const [artistasEncontrados, musicas] = await Promise.all([
        buscarArtistasAudius(consulta, signal),
        buscarFaixasCompletasAudius(consulta, signal),
    ]);

    const artistas = new Map<string, Artista>();
    for (const artista of [...artistasEncontrados, ...montarArtistasDasFaixas(musicas)]) {
        const chave = normalizarTexto(artista.nome);
        if (chave && !artistas.has(chave)) artistas.set(chave, artista);
    }

    return { artistas: [...artistas.values()], musicas: await priorizarFontePreferida(musicas), playlists: [] };
}

/** Reencontra uma faixa pública e integral no Audius para restaurar a fila. */
export async function resolverFaixaNoDispositivo(
    artista: string,
    titulo: string,
    signal?: AbortSignal,
): Promise<Musica> {
    const artistaAlvo = normalizarTexto(artista);
    const tituloAlvo = normalizarTexto(titulo);
    const consulta = [artista, titulo].filter(Boolean).join(' ').trim();
    if (!consulta) throw new Error('Informe o nome da música e do artista.');

    const musicas = await buscarFaixasCompletasAudius(consulta, signal);
    const pontuar = (musica: Musica) => {
        const nome = normalizarTexto(musica.titulo);
        const autor = normalizarTexto(musica.artista);
        let pontos = 0;
        if (nome === tituloAlvo) pontos += 6;
        else if (nome.includes(tituloAlvo) || tituloAlvo.includes(nome)) pontos += 3;
        if (autor === artistaAlvo) pontos += 6;
        else if (autor.includes(artistaAlvo) || artistaAlvo.includes(autor)) pontos += 3;
        return pontos;
    };
    const melhor = [...musicas].sort((a, b) => pontuar(b) - pontuar(a))[0];
    if (!melhor || pontuar(melhor) < 6) {
        throw new Error('Não encontrei uma versão completa e liberada desta faixa no Audius. O catálogo não possui todas as músicas comerciais.');
    }
    return melhor;
}
