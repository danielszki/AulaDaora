/**
 * Regras de resposta do chatbot (baseado em regras, sem IA paga).
 *
 * Cada etapa da conversa retorna a mensagem a ser enviada ao cliente,
 * opcionalmente com botões ou lista interativa.
 */

import type { Etapa } from "./conversation.js";
import type { SendInteractiveListParams, SendButtonParams } from "./provider.js";

export interface Resposta {
  texto?: string;                 // mensagem simples de texto
  lista?: SendInteractiveListParams; // menu interativo
  botoes?: SendButtonParams;      // botões de resposta rápida
}

/**
 * Gera a resposta com base na etapa atual, destino (whatsapp_id) e contexto.
 */
export function gerarResposta(
  to: string,
  etapa: Etapa,
  contexto: Record<string, string> = {},
): Resposta {
  switch (etapa) {
    case "inicio":
      return {
        texto: `Olá! Bem-vindo ao atendimento da ArrumaFone. 👋

Sou o assistente virtual e posso ajudar com:
• Conserto de celular
• Troca de tela, bateria ou conector
• Orçamento de reparo
• Atendimento humano

Em que posso ajudar hoje?`,
      };

    case "menu":
      return {
        lista: {
          to,
          header: "ArrumaFone - Serviços",
          body: "Escolha uma opção abaixo:",
          footer: "ArrumaFone • Assistência em São Paulo",
          button: "Ver opções",
          sections: [
            {
              title: "Serviços",
              rows: [
                { id: "1", title: "Conserto de celular", description: "Tela, bateria, conector" },
                { id: "2", title: "Troca de peça", description: "Display, bateria, câmera" },
                { id: "3", title: "Solicitar orçamento", description: "Informe modelo e defeito" },
                { id: "4", title: "Falar com atendente", description: "Atendimento humano" },
              ],
            },
          ],
        },
      };

    case "servico":
      return {
        texto: `Qual serviço você procura? (ex: conserto de celular, troca de tela, troca de bateria, orçamento)`,
      };

    case "aparelho":
      return {
        texto: `Qual a marca e modelo do seu aparelho? (ex: iPhone 12, Samsung Galaxy S21, Motorola Moto G)`,
      };

    case "defeito":
      return {
        texto: `O que aconteceu com o aparelho? Descreva o problema ou defeito.`,
      };

    case "sintomas":
      return {
        texto: `Quais sintomas o aparelho apresenta? (ex: não liga, tela trincada, não carrega, som baixo, não reconhece chip)`,
      };

    case "local": {
      const bairro = contexto.bairro || "";
      const cep = contexto.cep || "";
      return {
        texto: `Em qual bairro e CEP você está? (ex: Vila Madalena - 05436-000)`,
      };
    }

    case "nome":
      return {
        texto: `Qual o seu nome?`,
      };

    case "horario":
      return {
        texto: `Qual horário seria melhor para atendimento? (ex: manhã, tarde, depois das 18h)`,
      };

    case "fotos":
      return {
        texto: `Você deseja enviar fotos do aparelho para ajudar na avaliação? (responda sim ou não)`,
      };

    case "confirma": {
      const servico = contexto.servico || "não informado";
      const modelo = contexto.modelo || "não informado";
      const defeito = contexto.defeito || "não informado";
      const sintomas = contexto.sintomas || "não informado";
      const bairro = contexto.bairro || "não informado";
      const nome = contexto.nome || "não informado";
      const horario = contexto.horario || "não informado";
      const enviaFotos = contexto.envia_fotos || "não informado";
      const _cep = contexto.cep ?? ""; // mantido para compatibilidade futura

      return {
        botoes: {
          to,
          body: `Confirme os dados antes de solicitar o orçamento:

📋 Serviço: ${servico}
📱 Modelo: ${modelo}
🔧 Problema: ${defeito}
🩺 Sintomas: ${sintomas}
📍 Bairro/CEP: ${bairro}
👤 Nome: ${nome}
🕐 Horário: ${horario}
📷 Fotos: ${enviaFotos}

Os dados estão corretos?`,
          buttons: [
            { type: "reply", reply: { id: "sim", title: "Sim" } },
            { type: "reply", reply: { id: "nao", title: "Não" } },
          ],
        },
      };
    }

    case "humano":
      return {
        texto: `Entendido! Um atendente humano da ArrumaFone vai entrar em contato com você pelo WhatsApp em breve.

Enquanto isso, você já nos informou:
• Modelo: ${contexto.modelo || "não informado"}
• Problema: ${contexto.defeito || "não informado"}
• Melhor horário: ${contexto.horario || "não informado"}

Aguarde nossa mensagem.`,
      };

    case "encerrado":
      return {
        texto: `Obrigado por entrar em contato com a ArrumaFone! 📱

Seu orçamento foi solicitado com as informações:
• Modelo: ${contexto.modelo || "não informado"}
• Problema: ${contexto.defeito || "não informado"}

Entraremos em contato em breve no horário informado: ${contexto.horario || "não informado"}.

Precisa de algo mais? É só mandar uma mensagem.`,
      };

    case "pausado":
      return {
        texto: `O atendimento automático foi pausado. 

Digite "retomar" para continuar o atendimento ou "atendente" para falar com um humano.`,
      };

    default:
      return {
        texto: `Desculpe, não entendi. Digite qualquer coisa para voltar ao menu principal.`,
      };
  }
}
