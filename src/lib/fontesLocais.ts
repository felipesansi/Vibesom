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
    is_stream_gated?: boolean;
};

function normalizarTexto(valor: string): string {
    return valor.normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function mapearFaixaCompleta(track: AudiusTrack, provider: string): Musica | null {
    // Não listar faixas não reproduzíveis nem conteúdo gated que exige autorização.
    if (!track.id || !track.title || track.is_streamable === false || track.is_stream_gated === true) {
        return null;
    }

    return {
        source: 'Audius',
        id: String(track.id),
        titulo: track.title,
        artista: track.user?.name || track.user?.handle || 'Artista independente',
        album: undefined,
        capa: track.artwork?.['1000x1000']
            || track.artwork?.['480x480']
            || track.artwork?.['150x150']
            || null,
        duracao: Number(track.duration || 0),
        // Endpoint oficial de stream do Audius: entrega o arquivo de áudio completo.
        streamUrl: `${provider}/v1/tracks/${encodeURIComponent(String(track.id))}/stream?app_name=${APP_NAME}`,
    };
}

async function buscarFaixasCompletasAudius(termo: string, signal?: AbortSignal): Promise<Musica[]> {
    for (const provider of AUDIUS_PROVIDERS) {
        try {
            const params = new URLSearchParams({
                query: termo,
                limit: '30',
                app_name: APP_NAME,
            });
            const response = await fetch(
                `${provider}/v1/tracks/search?${params.toString()}`,
                { signal },
            );
            if (!response.ok) continue;

            const payload = await response.json() as { data?: AudiusTrack[] };
            const musicas = (Array.isArray(payload.data) ? payload.data : [])
                .map(track => mapearFaixaCompleta(track, provider))
                .filter((item): item is Musica => item !== null);

            if (musicas.length > 0) return musicas;
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') throw error;
        }
    }

    return [];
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
 * Pesquisa diretamente no catálogo Audius, sem backend VibeSom.
 * Retorna somente faixas completas com streaming habilitado.
 * Não mistura previews de 30 segundos com músicas integrais.
 */
export async function pesquisarNoDispositivo(
    termo: string,
    signal?: AbortSignal,
): Promise<ResultadoPesquisa> {
    const consulta = termo.trim();
    if (!consulta) return { artistas: [], musicas: [], playlists: [] };

    const musicas = await buscarFaixasCompletasAudius(consulta, signal);

    return {
        artistas: montarArtistas(musicas),
        musicas,
        playlists: [],
    };
}

/**
 * Reencontra uma faixa no catálogo Audius para restaurar a fila.
 * Só retorna uma faixa que tenha stream completo público disponível.
 */
export async function resolverFaixaNoDispositivo(
    artista: string,
    titulo: string,
    signal?: AbortSignal,
): Promise<Musica> {
    const artistaAlvo = normalizarTexto(artista);
    const tituloAlvo = normalizarTexto(titulo);
    const consulta = [artista, titulo].filter(Boolean).join(' ').trim();

    if (!consulta) {
        throw new Error('Informe o nome da música e do artista.');
    }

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

    const melhor = musicas.sort((a, b) => pontuar(b) - pontuar(a))[0];

    if (!melhor || pontuar(melhor) < 6) {
        throw new Error(
            'Não encontrei uma versão completa e liberada desta faixa no Audius. O catálogo não possui todas as músicas comerciais.',
        );
    }

    return melhor;
}
