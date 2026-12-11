/**
 * Controle de configurações globais do chatbot.
 *
 * Permite pausar e retomar a automação para todos os clientes
 * ou para clientes específicos.
 */

interface Setting {
  chave: string;
  valor: string;
  atualizadoEm: Date;
}

const settings = new Map<string, Setting>();

/**
 * Obtém o valor de uma configuração.
 */
export function getSetting(chave: string): string | undefined {
  return settings.get(chave)?.valor;
}

/**
 * Define o valor de uma configuração.
 */
export function setSetting(chave: string, valor: string): void {
  settings.set(chave, {
    chave,
    valor,
    atualizadoEm: new Date(),
  });
}

/**
 * Verifica se a automação está pausada globalmente.
 */
export function automacaoPausadaGlobal(): boolean {
  return getSetting("automacao_pausada_global") === "true";
}

/**
 * Pausa a automação globalmente.
 */
export function pausarAutomacaoGlobal(): void {
  setSetting("automacao_pausada_global", "true");
}

/**
 * Retoma a automação globalmente.
 */
export function retomarAutomacaoGlobal(): void {
  setSetting("automacao_pausada_global", "false");
}

/**
 * Verifica se uma conversa específica está em pausa.
 */
export function conversaPausada(whatsappId: string): boolean {
  return getSetting(`pausa_${whatsappId}`) === "true";
}

/**
 * Pausa uma conversa específica.
 */
export function pausarConversa(whatsappId: string): void {
  setSetting(`pausa_${whatsappId}`, "true");
}

/**
 * Retoma uma conversa específica.
 */
export function retomarConversa(whatsappId: string): void {
  setSetting(`pausa_${whatsappId}`, "false");
}
