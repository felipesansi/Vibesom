import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import Tema from '../../../../constantes/Cores';

export default function TelaSoundCloud() {
    const router = useRouter();
    const params = useLocalSearchParams<{ permalinkUrl?: string; titulo?: string; artista?: string; capa?: string }>();
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState(false);

    const permalink = Array.isArray(params.permalinkUrl) ? params.permalinkUrl[0] : params.permalinkUrl;
    const titulo = Array.isArray(params.titulo) ? params.titulo[0] : params.titulo;
    const artista = Array.isArray(params.artista) ? params.artista[0] : params.artista;
    const capa = Array.isArray(params.capa) ? params.capa[0] : params.capa;

    const widgetUrl = useMemo(() => {
        if (!permalink) return null;
        try {
            const parsed = new URL(permalink);
            if (parsed.protocol !== 'https:' || !['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'].includes(parsed.hostname)) return null;
            const widget = new URL('https://w.soundcloud.com/player/');
            widget.searchParams.set('url', parsed.toString());
            widget.searchParams.set('auto_play', 'true');
            widget.searchParams.set('visual', 'true');
            widget.searchParams.set('show_artwork', 'true');
            widget.searchParams.set('show_comments', 'false');
            widget.searchParams.set('show_user', 'true');
            widget.searchParams.set('color', '#FF5500');
            return widget.toString();
        } catch {
            return null;
        }
    }, [permalink]);

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.back} accessibilityLabel="Voltar">
                    <Ionicons name="arrow-back" size={23} color={Tema.texto} />
                </TouchableOpacity>
                <View style={styles.brand}>
                    <Ionicons name="logo-soundcloud" size={27} color="#FF5500" />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heading}>SoundCloud</Text>
                        <Text style={styles.subheading}>Player oficial dentro do VibeSom</Text>
                    </View>
                </View>
            </View>

            <View style={styles.track}>
                {capa ? <Image source={{ uri: capa }} style={styles.artwork} /> : <View style={[styles.artwork, styles.placeholder]}><Ionicons name="musical-notes" size={28} color={Tema.textoSuave} /></View>}
                <View style={styles.trackInfo}>
                    <Text style={styles.title} numberOfLines={2}>{titulo || 'Faixa do SoundCloud'}</Text>
                    <Text style={styles.artist} numberOfLines={1}>{artista || 'SoundCloud'}</Text>
                </View>
            </View>

            {widgetUrl ? (
                <View style={styles.player}>
                    <WebView
                        source={{ uri: widgetUrl }}
                        style={styles.webview}
                        javaScriptEnabled
                        domStorageEnabled
                        thirdPartyCookiesEnabled
                        sharedCookiesEnabled
                        allowsInlineMediaPlayback
                        mediaPlaybackRequiresUserAction={false}
                        setSupportMultipleWindows={false}
                        originWhitelist={['https://*']}
                        onLoadStart={() => { setCarregando(true); setErro(false); }}
                        onLoadEnd={() => setCarregando(false)}
                        onError={() => { setCarregando(false); setErro(true); }}
                        onHttpError={event => {
                            if (event.nativeEvent.statusCode >= 400) {
                                setCarregando(false);
                                setErro(true);
                            }
                        }}
                    />
                    {carregando && <View style={styles.loading}><ActivityIndicator color="#FF5500" size="large" /></View>}
                </View>
            ) : (
                <View style={styles.message}>
                    <Ionicons name="alert-circle-outline" size={32} color="#FF9955" />
                    <Text style={styles.messageText}>Não foi possível validar o endereço público desta faixa.</Text>
                </View>
            )}

            {erro && <Text style={styles.error}>O SoundCloud não conseguiu carregar esta faixa. Ela pode não permitir incorporação ou estar indisponível.</Text>}
            <Text style={styles.footnote}>A reprodução usa o player oficial do SoundCloud. A disponibilidade, anúncios e reprodução em segundo plano seguem as regras do SoundCloud.</Text>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Tema.fundo, padding: 18 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 22 },
    back: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: Tema.superficie },
    brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
    heading: { color: Tema.texto, fontSize: 22, fontWeight: '900' },
    subheading: { color: Tema.textoSuave, fontSize: 12, marginTop: 2 },
    track: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 20, backgroundColor: Tema.superficie, borderRadius: 16, padding: 12 },
    artwork: { width: 62, height: 62, borderRadius: 10, backgroundColor: Tema.superficieClara },
    placeholder: { alignItems: 'center', justifyContent: 'center' },
    trackInfo: { flex: 1, gap: 5 },
    title: { color: Tema.texto, fontSize: 15, fontWeight: '800' },
    artist: { color: Tema.textoSecundario, fontSize: 13 },
    player: { height: 420, backgroundColor: '#111', borderRadius: 16, overflow: 'hidden', position: 'relative' },
    webview: { flex: 1, backgroundColor: '#111' },
    loading: { ...StyleSheet.absoluteFillObject, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center' },
    message: { minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: Tema.superficie, borderRadius: 16, padding: 20 },
    messageText: { color: Tema.texto, textAlign: 'center', lineHeight: 21 },
    error: { color: '#FF8A80', marginTop: 14, lineHeight: 20 },
    footnote: { color: Tema.textoSuave, fontSize: 12, lineHeight: 18, marginTop: 18 },
});
