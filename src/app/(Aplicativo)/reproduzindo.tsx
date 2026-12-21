import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Tema from '../../../constantes/Cores';
import { usePlayer } from '../../contexto/ContextoPlayer';

type Linha = { tempo: number; texto: string };
type LetrasResposta = { letra?: string | null; letraSincronizada?: string | null; instrumental?: boolean };

const API_BASE = (process.env.EXPO_PUBLIC_API_URL?.trim() || 'https://vibesom-api.vercel.app').replace(/\/$/, '');

function analisarLrc(valor: string): Linha[] {
 return valor.split(/\r?\n/).flatMap(linha => {
  const resultado: Linha[] = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  let marca: RegExpExecArray | null;
  while ((marca = regex.exec(linha)) !== null) {
   const fracao = marca[3] ? Number(`0.${marca[3]}`) : 0;
   resultado.push({ tempo: Number(marca[1]) * 60 + Number(marca[2]) + fracao, texto: linha.replace(regex, '').trim() });
  }
  return resultado;
 }).sort((a, b) => a.tempo - b.tempo);
}

export default function TelaReproduzindo() {
 const router = useRouter();
 const { faixaAtual, estado, pausar, retomar, proxima, anterior, posicao, duracao } = usePlayer();
 const [letras, setLetras] = useState<LetrasResposta | null>(null);
 const [carregando, setCarregando] = useState(false);
 const [erro, setErro] = useState<string | null>(null);
 const linhas = useMemo(() => analisarLrc(letras?.letraSincronizada || ''), [letras?.letraSincronizada]);
 const indiceAtual = useMemo(() => {
  let indice = -1;
  for (let i = 0; i < linhas.length; i++) { if (linhas[i].tempo <= posicao) indice = i; else break; }
  return indice;
 }, [linhas, posicao]);

 useEffect(() => {
  if (!faixaAtual) { setLetras(null); return; }
  const controlador = new AbortController();
  setCarregando(true); setErro(null); setLetras(null);
  const params = new URLSearchParams({ artista: faixaAtual.artista, faixa: faixaAtual.titulo });
  fetch(`${API_BASE}/plugins/lyrics?${params.toString()}`, { signal: controlador.signal })
   .then(async resposta => {
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) throw new Error(dados.erro || 'Letra não encontrada.');
    setLetras(dados);
   })
   .catch(e => { if (e.name !== 'AbortError') setErro(e.message || 'Não foi possível carregar as letras.'); })
   .finally(() => { if (!controlador.signal.aborted) setCarregando(false); });
  return () => controlador.abort();
 }, [faixaAtual?.id, faixaAtual?.source, faixaAtual?.titulo, faixaAtual?.artista]);

 if (!faixaAtual) return <SafeAreaView style={s.container}><TouchableOpacity onPress={() => router.back()}><Ionicons name="arrow-back" size={24} color={Tema.texto}/></TouchableOpacity><Text style={s.muted}>Nenhuma música em reprodução.</Text></SafeAreaView>;
 const tocando = estado === 'tocando';
 return <SafeAreaView style={s.container}>
  <View style={s.topo}>
   <TouchableOpacity onPress={() => router.back()} style={s.iconButton}><Ionicons name="chevron-down" size={28} color={Tema.texto}/></TouchableOpacity>
   <View style={{flex:1,alignItems:'center'}}><Text style={s.topLabel}>TOCANDO AGORA</Text><Text style={s.topSub}>VibeSom</Text></View>
   <View style={s.iconButton}><Ionicons name="ellipsis-horizontal" size={23} color={Tema.texto}/></View>
  </View>
  <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
   {faixaAtual.capa ? <Image source={{uri:faixaAtual.capa}} style={s.cover}/> : <View style={[s.cover,s.coverFallback]}><Ionicons name="musical-notes" size={70} color={Tema.textoSuave}/></View>}
   <Text style={s.title}>{faixaAtual.titulo}</Text><Text style={s.artist}>{faixaAtual.artista}</Text>
   <View style={s.progress}><View style={[s.progressFill,{width:`${duracao>0?Math.min(100,posicao/duracao*100):0}%`}]}/></View>
   <View style={s.times}><Text style={s.muted}>{formatar(posicao)}</Text><Text style={s.muted}>{formatar(duracao)}</Text></View>
   <View style={s.controls}>
    <TouchableOpacity onPress={anterior}><Ionicons name="play-skip-back" size={30} color={Tema.texto}/></TouchableOpacity>
    <TouchableOpacity onPress={tocando?pausar:retomar} style={s.play}>{estado==='carregando'?<ActivityIndicator color="#111"/>:<Ionicons name={tocando?'pause':'play'} size={30} color="#111"/>}</TouchableOpacity>
    <TouchableOpacity onPress={proxima}><Ionicons name="play-skip-forward" size={30} color={Tema.texto}/></TouchableOpacity>
   </View>
   <View style={s.lyricsHeader}><Ionicons name="musical-note" size={19} color={Tema.destaqueAlt}/><Text style={s.lyricsTitle}>LETRAS</Text><Text style={s.lyricsSource}>LRCLIB</Text></View>
   {carregando ? <View style={s.lyricsState}><ActivityIndicator color={Tema.destaqueAlt}/><Text style={s.muted}>Buscando letras sincronizadas…</Text></View>
   : erro ? <Text style={s.lyricsStateText}>{erro}</Text>
   : letras?.instrumental ? <Text style={s.lyricsStateText}>Esta faixa é instrumental.</Text>
   : linhas.length ? linhas.map((linha,i)=><Text key={i} style={[s.lyricLine,i===indiceAtual&&s.lyricActive]}>{linha.texto||'♪'}</Text>)
   : letras?.letra ? <Text style={s.plainLyrics}>{letras.letra}</Text>
   : <Text style={s.lyricsStateText}>Letra não disponível para esta música.</Text>}
  </ScrollView>
 </SafeAreaView>;
}
function formatar(valor:number){if(!Number.isFinite(valor)||valor<0)return '0:00';return `${Math.floor(valor/60)}:${Math.floor(valor%60).toString().padStart(2,'0')}`;}
const s=StyleSheet.create({
 container:{flex:1,backgroundColor:Tema.fundo},topo:{height:58,flexDirection:'row',alignItems:'center',paddingHorizontal:18},iconButton:{width:40,alignItems:'center',justifyContent:'center'},topLabel:{fontSize:11,fontWeight:'800',letterSpacing:1.5,color:Tema.texto},topSub:{fontSize:11,color:Tema.textoSuave,marginTop:2},
 content:{paddingHorizontal:24,paddingBottom:40,alignItems:'center'},cover:{width:'100%',aspectRatio:1,borderRadius:18,marginTop:12,marginBottom:24},coverFallback:{backgroundColor:Tema.superficie,alignItems:'center',justifyContent:'center'},title:{fontSize:22,fontWeight:'800',color:Tema.texto,textAlign:'center'},artist:{fontSize:15,color:Tema.textoSecundario,marginTop:6},
 progress:{height:4,width:'100%',backgroundColor:Tema.borda,borderRadius:5,overflow:'hidden',marginTop:28},progressFill:{height:4,backgroundColor:Tema.destaqueAlt},times:{width:'100%',flexDirection:'row',justifyContent:'space-between',marginTop:8},muted:{fontSize:12,color:Tema.textoSuave},
 controls:{width:'75%',flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:22,marginBottom:28},play:{width:64,height:64,borderRadius:32,backgroundColor:'#fff',alignItems:'center',justifyContent:'center'},
 lyricsHeader:{width:'100%',flexDirection:'row',alignItems:'center',gap:8,marginBottom:16,borderTopWidth:1,borderTopColor:Tema.borda,paddingTop:20},lyricsTitle:{fontSize:13,fontWeight:'800',letterSpacing:1,color:Tema.texto},lyricsSource:{fontSize:10,color:Tema.textoSuave,marginLeft:'auto'},
 lyricsState:{minHeight:90,alignItems:'center',justifyContent:'center',gap:10},lyricsStateText:{color:Tema.textoSuave,textAlign:'center',paddingVertical:20},lyricLine:{fontSize:20,fontWeight:'700',color:Tema.textoSuave,textAlign:'center',lineHeight:32,marginVertical:5},lyricActive:{fontSize:25,color:Tema.texto,fontWeight:'900'},plainLyrics:{width:'100%',fontSize:17,lineHeight:29,color:Tema.texto,textAlign:'center'}
});
