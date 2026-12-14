// src/scripts/data.ts
// Camada de dados: a fonte de verdade é sempre a nuvem (Supabase).
// O seed do projeto só desenha a árvore quando a nuvem não está configurada
// (build/dev sem variáveis) e completa campos que o banco ainda não tem.
import { getSupabase } from './supabase';

/** Cópia rasa do seed para uso quando não há nuvem configurada. */
function clonarSeed(seed: any[]): any[] {
  return (seed || []).map((p) => ({
    ...p,
    pais: [...(p.pais || [])],
    conjuges: [...(p.conjuges || [])],
    exDe: [...(p.exDe || [])],
  }));
}

/**
 * Preenche campos vazios (sobretudo `foto`) com o seed do projeto.
 * Sem isto, um registro antigo na nuvem/local sem foto apaga o retrato
 * que já está no seed e a pessoa volta a aparecer só com as iniciais.
 */
function completarComSeed(lista: any[], seed: any[]): any[] {
  if (!Array.isArray(seed) || !seed.length) return lista;
  const porId = new Map(seed.filter((s) => s && s.id).map((s) => [s.id, s]));
  return lista.map((p) => {
    const s = porId.get(p?.id);
    if (!s) return p;
    const out = { ...p };
    if (!out.foto && s.foto) out.foto = s.foto;
    if (!out.sexo && s.sexo) out.sexo = s.sexo;
    if (!out.bio && s.bio) out.bio = s.bio;
    if (!out.nascimento && s.nascimento) out.nascimento = s.nascimento;
    if (!out.falecimento && s.falecimento) out.falecimento = s.falecimento;
    if (!out.local && s.local) out.local = s.local;
    if (!out.profissao && s.profissao) out.profissao = s.profissao;
    if (!out.observacao && s.observacao) out.observacao = s.observacao;
    if (!Array.isArray(out.pais) || !out.pais.length) out.pais = [...(s.pais || [])];
    if (!Array.isArray(out.conjuges) || !out.conjuges.length) out.conjuges = [...(s.conjuges || [])];
    return out;
  });
}

export async function fetchPessoas(seed: any[]): Promise<any[]> {
  const sb = getSupabase();
  if (!sb) {
    // Nuvem não configurada (ex.: build local) — desenha a partir do seed.
    return clonarSeed(seed);
  }
  const { data, error } = await sb.from('pessoas').select('*').order('nome');
  if (error) throw new Error('Falha ao carregar da nuvem: ' + (error.message || String(error)));
  // A nuvem manda: inclusive lista vazia. Nunca cai para cópia local/seed.
  return completarComSeed((data || []).map((r: any) => ({
    id: r.id,
    nome: r.nome,
    apelido: r.apelido || '',
    nascimento: r.nascimento || '',
    falecimento: r.falecimento || '',
    geracao: r.geracao ?? 0,
    pais: r.pais || [],
    conjuges: r.conjuges || [],
    exDe: r.exde || r.exDe || [],
    foto: r.foto || '',
    bio: r.bio || '',
    local: r.local || '',
    profissao: r.profissao || '',
    observacao: r.observacao || '',
    agregado: !!r.agregado,
    sexo: r.sexo || '',
  })), seed);
}

export async function savePessoa(p: any): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: 'Nuvem não configurada — nada foi salvo.' };
  try {
    const row = {
      id: p.id, nome: p.nome, apelido: p.apelido || null, nascimento: p.nascimento || null,
      falecimento: p.falecimento || null, geracao: p.geracao, pais: p.pais, conjuges: p.conjuges,
      exde: p.exDe || [], foto: p.foto || null, bio: p.bio || null, local: p.local || null,
      profissao: p.profissao || null, observacao: p.observacao || null, agregado: !!p.agregado, sexo: p.sexo || null,
    };
    const { error } = await sb.from('pessoas').upsert(row);
    if (error) throw error;
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || String(e) };
  }
}

export async function deletePessoa(id: string): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: 'Nuvem não configurada — nada foi apagado.' };
  try {
    const { error } = await sb.from('pessoas').delete().eq('id', id);
    if (error) throw error;
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || String(e) };
  }
}

export async function uploadPhoto(file: File): Promise<{ ok: boolean; url?: string; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: 'Nuvem não configurada.' };
  try {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `pessoas/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from('fotos').upload(path, file, { cacheControl: '3600', upsert: false });
    if (error) throw error;
    const { data } = sb.storage.from('fotos').getPublicUrl(path);
    return { ok: true, url: data.publicUrl };
  } catch (e: any) {
    return { ok: false, error: e?.message || String(e) };
  }
}

export { isCloudEnabled } from './supabase';