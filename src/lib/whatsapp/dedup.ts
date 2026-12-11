/**
 * Proteção contra mensagens duplicadas.
 *
 * Armazena os IDs de mensagens já processadas para evitar
 * que a mesma mensagem seja tratada duas vezes (reenvio da Meta,
 * retry de rede, etc.).
 */

interface MensagemProcessada {
  messageId: string;
  processadoEm: Date;
}

const cacheMensagens = new Map<string, MensagemProcessada>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

/**
 * Verifica se uma mensagem já foi processada.
 * Se não, registra e retorna false. Se já foi, retorna true.
 */
export function jaProcessada(messageId: string): boolean {
  limparCacheExpirado();

  const existente = cacheMensagens.get(messageId);
  if (existente) {
    return true;
  }

  cacheMensagens.set(messageId, {
    messageId,
    processadoEm: new Date(),
  });
  return false;
}

/**
 * Remove entradas expiradas do cache.
 */
function limparCacheExpirado(): void {
  const agora = Date.now();
  for (const [id, dados] of cacheMensagens.entries()) {
    if (agora - dados.processadoEm.getTime() > CACHE_TTL_MS) {
      cacheMensagens.delete(id);
    }
  }
}

/**
 * Limpa todo o cache (útil para testes).
 */
export function limparCache(): void {
  cacheMensagens.clear();
}
