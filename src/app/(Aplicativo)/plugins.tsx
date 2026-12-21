import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Tema from '../../../constantes/Cores';

const API_BASE = (process.env.EXPO_PUBLIC_API_URL?.trim() || 'https://vibesom-api.vercel.app').replace(/\/$/, '');
type Provedor = { id: string; nome: string; categoria: 'metadados' | 'audio' | 'letras' | 'scrobble'; autor: string; status: 'ativo' | 'configurado' | 'requer_configuracao' | 'nao_integrado'; descricao: string };
const SECOES = [
 { id: 'metadados', titulo: 'Metadados', descricao: 'Músicas, álbuns, artistas e pesquisa', icone: 'document-text-outline' as const, cor: '#22C55E' },
 { id: 'audio', titulo: 'Áudio', descricao: 'Fontes de reprodução', icone: 'musical-notes-outline' as const, cor: '#3B82F6' },
 { id: 'letras', titulo: 'Letras', descricao: 'Letras simples e sincronizadas', icone: 'reader-outline' as const, cor: '#F59E0B' },
 { id: 'scrobble', titulo: 'Scrobble', descricao: 'Registro do que você escuta', icone: 'volume-high-outline' as const, cor: '#A855F7' },
] as const;
const STATUS: Record<Provedor['status'], { texto: string; cor: string }> = {
 ativo: { texto: 'Ativo na API', cor: '#22C55E' }, configurado: { texto: 'Credenciais configuradas', cor: '#22C55E' },
 requer_configuracao: { texto: 'Requer configuração', cor: '#F59E0B' }, nao_integrado: { texto: 'Ainda não integrado', cor: '#9CA3AF' },
};
const ICONES: Record<string, string> = { youtube: 'logo-youtube', musicbrainz: 'disc-outline', saavn: 'musical-note', soundcloud: 'logo-soundcloud', audius: 'radio-outline', jamendo: 'musical-notes', archive: 'archive-outline', palcomp3: 'headset-outline', lrclib: 'reader-outline', lastfm: 'stats-chart-outline', newpipe: 'play-circle-outline', spotify: 'musical-note', 'youtube-music': 'logo-youtube' };

export default function GerenciadorPlugins() {
 const router = useRouter();
 const [provedores, setProvedores] = useState<Provedor[]>([]);
 const [carregando, setCarregando] = useState(true);
 const [atualizando, setAtualizando] = useState(false);
 const [erro, setErro] = useState<string | null>(null);
 const carregar = useCallback(async () => {
  try {
   setErro(null);
   const resposta = await fetch(`${API_BASE}/plugins`, { headers: { Accept: 'application/json' } });
   if (!resposta.ok) throw new Error(`API respondeu ${resposta.status}`);
   const dados = await resposta.json();
   setProvedores(Array.isArray(dados.provedores) ? dados.provedores : []);
  } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível carregar os provedores.'); }
  finally { setCarregando(false); setAtualizando(false); }
 }, []);
 useEffect(() => { carregar(); }, [carregar]);
 const atualizar = () => { setAtualizando(true); carregar(); };

 return <SafeAreaView style={estilos.container}>
  <View style={estilos.cabecalho}>
   <TouchableOpacity onPress={() => router.back()} style={estilos.voltar} accessibilityLabel="Voltar"><Ionicons name="arrow-back" size={23} color={Tema.texto} /></TouchableOpacity>
   <Text style={estilos.titulo}>Gerenciador de provedores</Text>
   <TouchableOpacity onPress={atualizar} accessibilityLabel="Atualizar provedores"><Ionicons name="refresh" size={21} color={Tema.textoSecundario} /></TouchableOpacity>
  </View>
  {carregando ? <View style={estilos.estado}><ActivityIndicator size="large" color={Tema.destaqueAlt} /><Text style={estilos.textoSecundario}>Carregando provedores…</Text></View>
  : erro ? <View style={estilos.estado}><Ionicons name="cloud-offline-outline" size={34} color={Tema.erro} /><Text style={estilos.erro}>{erro}</Text><TouchableOpacity style={estilos.botaoTentar} onPress={carregar}><Text style={estilos.botaoTentarTexto}>Tentar novamente</Text></TouchableOpacity></View>
  : <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizar} tintColor={Tema.destaqueAlt} />}>
   <Text style={estilos.intro}>Fontes organizadas por função. O estado exibido vem da VibeSom API; provedores ainda não integrados aparecem identificados como tal.</Text>
   {SECOES.map(secao => {
    const itens = provedores.filter(p => p.categoria === secao.id);
    return <View key={secao.id} style={estilos.secao}>
     <View style={estilos.secaoTitulo}>
      <View style={[estilos.iconeSecao, { backgroundColor: `${secao.cor}20` }]}><Ionicons name={secao.icone} size={22} color={secao.cor} /></View>
      <View style={{ flex: 1 }}><Text style={estilos.nomeSecao}>{secao.titulo}</Text><Text style={estilos.descricaoSecao}>{secao.descricao}</Text></View>
      <Text style={estilos.contagem}>{itens.length}</Text>
     </View>
     <View style={estilos.cartao}>
      {itens.map((p, index) => {
       const estado = STATUS[p.status];
       return <View key={p.id} style={[estilos.provedor, index > 0 && estilos.divisor]}>
        <View style={[estilos.iconeProvedor, { backgroundColor: `${secao.cor}18` }]}><Ionicons name={(ICONES[p.id] || 'extension-puzzle-outline') as any} size={23} color={secao.cor} /></View>
        <View style={estilos.info}>
         <Text style={estilos.nomeProvedor}>{p.nome}</Text><Text style={estilos.autor}>{secao.titulo} · {p.autor}</Text>
         <Text style={estilos.descricaoProvedor}>{p.descricao}</Text><Text style={[estilos.status, { color: estado.cor }]}>{estado.texto}</Text>
        </View><Ionicons name="chevron-forward" size={18} color={Tema.textoSuave} />
       </View>;
      })}
      {itens.length === 0 && <Text style={estilos.vazio}>Nenhum provedor cadastrado.</Text>}
     </View>
    </View>;
   })}
   <View style={estilos.nota}><Ionicons name="information-circle-outline" size={20} color={Tema.textoSecundario} /><Text style={estilos.notaTexto}>Esta primeira etapa apresenta o catálogo real da API. Instalar, remover e escolher um provedor padrão só será habilitado quando a preferência também estiver ligada ao mecanismo de pesquisa e reprodução.</Text></View>
  </ScrollView>}
 </SafeAreaView>;
}

const estilos = StyleSheet.create({
 container: { flex: 1, backgroundColor: Tema.fundo },
 cabecalho: { minHeight: 62, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderBottomColor: Tema.borda },
 voltar: { width: 34, height: 42, justifyContent: 'center' }, titulo: { flex: 1, color: Tema.texto, fontSize: 20, fontWeight: '800' },
 conteudo: { padding: 18, paddingBottom: 36 }, intro: { color: Tema.textoSecundario, fontSize: 13, lineHeight: 19, marginBottom: 22 },
 secao: { marginBottom: 22 }, secaoTitulo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
 iconeSecao: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
 nomeSecao: { color: Tema.texto, fontSize: 18, fontWeight: '800' }, descricaoSecao: { color: Tema.textoSuave, fontSize: 12, marginTop: 2 },
 contagem: { color: Tema.textoSuave, fontSize: 13, fontWeight: '700' }, cartao: { backgroundColor: Tema.superficie, borderColor: Tema.borda, borderWidth: 1, borderRadius: 16, paddingHorizontal: 13 },
 provedor: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 14 }, divisor: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Tema.borda },
 iconeProvedor: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, info: { flex: 1 },
 nomeProvedor: { color: Tema.texto, fontSize: 15, fontWeight: '700' }, autor: { color: Tema.textoSecundario, fontSize: 11, marginTop: 2 },
 descricaoProvedor: { color: Tema.textoSuave, fontSize: 11, lineHeight: 15, marginTop: 4 }, status: { fontSize: 11, fontWeight: '700', marginTop: 5 },
 vazio: { color: Tema.textoSuave, padding: 14 }, nota: { flexDirection: 'row', gap: 9, padding: 13, borderRadius: 12, borderWidth: 1, borderColor: Tema.borda, alignItems: 'flex-start' },
 notaTexto: { flex: 1, color: Tema.textoSecundario, fontSize: 11, lineHeight: 16 }, estado: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 14 },
 textoSecundario: { color: Tema.textoSecundario, fontSize: 14 }, erro: { color: Tema.erro, textAlign: 'center', fontSize: 14 },
 botaoTentar: { paddingHorizontal: 18, paddingVertical: 11, borderRadius: 10, backgroundColor: Tema.destaque }, botaoTentarTexto: { color: '#fff', fontWeight: '700' },
});
