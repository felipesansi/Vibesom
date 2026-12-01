import type { Artista, Musica, ResultadoPesquisa } from './apiMusica';

const AUDIUS_PROVIDERS = [
    'https://discoveryprovider.audius.co',
    'https://discoveryprovider2.audius.co',
    'https://discoveryprovider3.audius.co',
];

const APP_NAME = 'VibeSom';

type AudiusTrack = {
    id: string | number;
    title?: string;
    duration?: number;
    artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string } | null;
    user?: { name?: string; handle?: string };
    genre?: string;
    is_streamable?: boolean;
};

function normalizarTexto(valor: string): string {
    return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function imagemAudius(track: AudiusTrack): string | null {
    const artwork = track.artwork;
    return artwork?.['1000x1000'] || artwork?.['480x480'] || artwork?.['150x150'] || null;
}

function mapearAudius(track: AudiusTrack, provider: string): Musica | null {
    if (!track.id || !track.title || track.is_streamable === false) return null;
    const artista = track.user?.name || track.user?.handle || 'Artista independente';
    return {
        source: 'Audius',
        id: String(track.id),
        titulo: track.title,
        artista,
        album: undefined,
        capa: imagemAudius(track),
        duracao: Number(track.duration || 0),
        streamUrl: `${provider}/v1/tracks/${encodeURIComponent(String(track.id))}/stream?app_name=${APP_NAME}`,
    };
}

async function buscarAudius(termo: string, signal?: AbortSignal): Promise<Musica[]> {
    for (const provider of AUDIUS_PROVIDERS) {
        try {
            const params = new URLSearchParams({ query: termo, limit: '25', app_name: APP_NAME });
            const response = await fetch(`${provider}/v1/tracks/search?${params.toString()}`, { signal });
            if (!response.ok) continue;
            const payload = await response.json() as { data?: AudiusTrack[] };
            const tracks = Array.isArray(payload.data) ? payload.data : [];
            const musicas = tracks.map(track => mapearAudius(track, provider)).filter((item): item is Musica => item !== null);
            if (musicas.length) return musicas;
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') throw error;
        }
    }
    return [];
}

type ITunesResult = {
    trackId?: number;
    trackName?: string;
    artistName?: string;
    collectionName?: string;
    artworkUrl100?: string;
    previewUrl?: string;
    trackTimeMillis?: number;
};

async function buscarPreviewsApple(termo: string, signal?: AbortSignal): Promise<Musica[]> {
    try {
        const params = new URLSearchParams({ term: termo, media: 'music', entity: 'song', country: 'br', limit: '20' });
        const response = await fetch(`https://itunes.apple.com/search?${params.toString()}`, { signal });
        if (!response.ok) return [];
        const payload = await response.json() as { results?: ITunesResult[] };
        return (payload.results || []).filter(item => item.trackId && item.trackName && item.previewUrl).map(item => ({
            source: 'Apple Music Preview',
            id: String(item.trackId),
            titulo: item.trackName!,
            artista: item.artistName || 'Artista desconhecido',
            album: item.collectionName,
            capa: item.artworkUrl100?.replace('100x100bb', '600x600bb') || null,
            duracao: Math.round((item.trackTimeMillis || 0) / 1000),
            streamUrl: item.previewUrl!,
        }));
    } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') throw error;
        return [];
    }
}

function montarArtistas(musicas: Musica[]): Artista[] {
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

/**
 * Pesquisa diretamente nos provedores públicos, sem passar pela API VibeSom.
 * Audius fornece faixas completas disponibilizadas pelos próprios criadores;
 * Apple fornece somente prévias oficiais de aproximadamente 30 segundos.
 */
export async function pesquisarNoDispositivo(termo: string, signal?: AbortSignal): Promise<ResultadoPesquisa> {
    const consulta = termo.trim();
    if (!consulta) return { artistas: [], musicas: [], playlists: [] };

    const [audius, apple] = await Promise.all([
        buscarAudius(consulta, signal),
        buscarPreviewsApple(consulta, signal),
    ]);
    const musicas = [...audius, ...apple].filter((item, index, all) =>
        all.findIndex(other => normalizarTexto(other.titulo) === normalizarTexto(item.titulo)
            && normalizarTexto(other.artista) === normalizarTexto(item.artista)) === index,
    );

    return { artistas: montarArtistas(musicas), musicas, playlists: [] };
}

/**
 * Resolve uma faixa procurando uma correspondência no catálogo Audius.
 * Não usa backend próprio, scraping de sites privados ou extração do YouTube.
 */
export async function resolverFaixaNoDispositivo(artista: string, titulo: string, signal?: AbortSignal): Promise<Musica> {
    const consulta = [artista, titulo].filter(Boolean).join(' ').trim();
    if (!consulta) throw new Error('Informe o nome da música e do artista.');

    const [audius, apple] = await Promise.all([
        buscarAudius(consulta, signal),
        buscarPreviewsApple(consulta, signal),
    ]);
    const musicas = [...audius, ...apple];
    const artistaAlvo = normalizarTexto(artista);
    const tituloAlvo = normalizarTexto(titulo);

    const pontuar = (musica: Musica) => {
        const nome = normalizarTexto(musica.titulo);
        const autor = normalizarTexto(musica.artista);
        let pontos = 0;
        if (nome === tituloAlvo) pontos += 5;
        else if (nome.includes(tituloAlvo) || tituloAlvo.includes(nome)) pontos += 2;
        if (autor === artistaAlvo) pontos += 5;
        else if (autor.includes(artistaAlvo) || artistaAlvo.includes(autor)) pontos += 2;
        return pontos;
    };

    const melhor = musicas.sort((a, b) => pontuar(b) - pontuar(a))[0];
    if (!melhor || pontuar(melhor) < 4) {
        throw new Error('Não encontrei uma versão reproduzível desta faixa nas fontes disponíveis. Tente outra música.');
    }
    return melhor;
}
