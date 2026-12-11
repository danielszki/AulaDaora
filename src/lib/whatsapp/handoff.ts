/**
 * Controle de transferência para atendimento humano.
 *
 * Gerencia o estado de handoffs e verifica se uma conversa
 * deve ser atendida por humano ou pelo bot.
 */

interface Handoff {
  conversaId: string;
  motivo: string;
  status: "pendente" | "atendido" | "encerrado";
  criadoEm: Date;
}

const handoffs = new Map<string, Handoff>();
const conversasHumanas = new Set<string>();

/**
 * Registra um novo handoff para atendimento humano.
 */
export function registrarHandoff(conversaId: string, motivo: string): void {
  handoffs.set(conversaId, {
    conversaId,
    motivo,
    status: "pendente",
    criadoEm: new Date(),
  });
  conversasHumanas.add(conversaId);
}

/**
 * Verifica se uma conversa está em atendimento humano.
 */
export function estaEmAtendimentoHumano(conversaId: string): boolean {
  return conversasHumanas.has(conversaId);
}

/**
 * Marca um handoff como atendido.
 */
export function marcarComoAtendido(conversaId: string): void {
  const h = handoffs.get(conversaId);
  if (h) {
    h.status = "atendido";
    handoffs.set(conversaId, h);
  }
}

/**
 * Marca um handoff como encerrado e remove da fila humana.
 */
export function encerrarHandoff(conversaId: string): void {
  const h = handoffs.get(conversaId);
  if (h) {
    h.status = "encerrado";
    handoffs.set(conversaId, h);
  }
  conversasHumanas.delete(conversaId);
}

/**
 * Lista todos os handoffs pendentes.
 */
export function listarHandoffsPendentes(): Handoff[] {
  return Array.from(handoffs.values()).filter((h) => h.status === "pendente");
}

/**
 * Obtém o motivo do handoff de uma conversa.
 */
export function getMotivoHandoff(conversaId: string): string | undefined {
  return handoffs.get(conversaId)?.motivo;
}
