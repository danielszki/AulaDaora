/**
 * Máquina de estados da conversa WhatsApp (baseada em regras).
 *
 * Cada cliente (whatsapp_id) tem uma etapa armazenada no Supabase.
 * O fluxo avança conforme o cliente interage com o chatbot.
 *
 * Fluxo completo de 8 perguntas:
 *  inicio → menu → servico → aparelho → defeito → sintomas → local → nome → horario → fotos → confirma → humano → encerrado
 */

export type Etapa =
  | "inicio"
  | "menu"
  | "servico"
  | "aparelho"
  | "defeito"
  | "sintomas"
  | "local"
  | "nome"
  | "horario"
  | "fotos"
  | "confirma"
  | "humano"
  | "encerrado"
  | "pausado";

export interface ConversaEstado {
  id: string;           // whatsapp_id
  etapa: Etapa;
  contexto?: Record<string, string>; // dados coletados (servico, marca, modelo, defeito, sintomas, bairro, cep, nome, horario, envia_fotos)
  pausa_ate?: string;   // timestamp ISO quando a automação pode ser retomada
}

export const ETAPAS: Record<Etapa, string> = {
  inicio: "inicio",
  menu: "menu",
  servico: "servico",
  aparelho: "aparelho",
  defeito: "defeito",
  sintomas: "sintomas",
  local: "local",
  nome: "nome",
  horario: "horario",
  fotos: "fotos",
  confirma: "confirma",
  humano: "humano",
  encerrado: "encerrado",
  pausado: "pausado",
};

/**
 * Comandos globais que funcionam a qualquer momento.
 */
const COMANDO_HUMANO = ["atendente", "humano", "falar com", "operador"];
const COMANDO_PAUSA = ["pausar", "pausa", "parar atendimento"];
const COMANDO_RETOMA = ["retomar", "continuar", "voltar atendimento"];

/**
 * Determina a próxima etapa com base na etapa atual e no texto recebido.
 * Também retorna os dados de contexto a serem atualizados.
 */
export function proximaEtapa(
  etapaAtual: Etapa,
  texto: string,
  contexto: Record<string, string> = {},
): { proxima: Etapa; contexto: Record<string, string> } {
  const t = texto.trim().toLowerCase();

  // --- Comando global: transferência para humano a qualquer momento ---
  if (COMANDO_HUMANO.some((cmd) => t.includes(cmd))) {
    return { proxima: "humano", contexto };
  }

  // --- Comando global: pausa da automação ---
  if (etapaAtual !== "pausado" && COMANDO_PAUSA.some((cmd) => t.includes(cmd))) {
    return { proxima: "pausado", contexto };
  }

  // --- Comando global: retomada da automação ---
  if (etapaAtual === "pausado" && COMANDO_RETOMA.some((cmd) => t.includes(cmd))) {
    return { proxima: "menu", contexto };
  }

  // --- Se estiver pausado, não avança ---
  if (etapaAtual === "pausado") {
    return { proxima: "pausado", contexto };
  }

  switch (etapaAtual) {
    case "inicio":
      return {
        proxima: "menu",
        contexto,
      };

    case "menu": {
      const opcao = extrairOpcao(t);
      if (opcao === "1") {
        return { proxima: "servico", contexto: { ...contexto, servico: "conserto_celular" } };
      }
      if (opcao === "2") {
        return { proxima: "servico", contexto: { ...contexto, servico: "troca_peca" } };
      }
      if (opcao === "3") {
        return { proxima: "servico", contexto: { ...contexto, servico: "orcamento" } };
      }
      if (opcao === "4") {
        return { proxima: "humano", contexto };
      }
      return { proxima: "menu", contexto };
    }

    case "servico": {
      // Pergunta marca e modelo
      if (texto.trim().length > 0) {
        return {
          proxima: "aparelho",
          contexto: { ...contexto, servico: texto.trim() },
        };
      }
      return { proxima: "servico", contexto };
    }

    case "aparelho": {
      // Extrai marca e modelo
      const partes = texto.trim().split(/\s+/, 2);
      const marca = partes[0] || "";
      const modelo = partes[1] || "";
      return {
        proxima: "defeito",
        contexto: {
          ...contexto,
          marca,
          modelo: texto.trim(),
        },
      };
    }

    case "defeito": {
      if (texto.trim().length > 0) {
        return {
          proxima: "sintomas",
          contexto: { ...contexto, defeito: texto.trim() },
        };
      }
      return { proxima: "defeito", contexto };
    }

    case "sintomas": {
      if (texto.trim().length > 0) {
        return {
          proxima: "local",
          contexto: { ...contexto, sintomas: texto.trim() },
        };
      }
      return { proxima: "sintomas", contexto };
    }

    case "local": {
      // Bairro e CEP
      const partes = texto.trim().split(/\s+-\s+/, 2);
      const bairro = partes[0] || texto.trim();
      const cep = partes[1] || "";
      return {
        proxima: "nome",
        contexto: {
          ...contexto,
          bairro,
          cep,
        },
      };
    }

    case "nome": {
      if (texto.trim().length > 0) {
        return {
          proxima: "horario",
          contexto: { ...contexto, nome: texto.trim() },
        };
      }
      return { proxima: "nome", contexto };
    }

    case "horario": {
      if (texto.trim().length > 0) {
        return {
          proxima: "fotos",
          contexto: { ...contexto, horario: texto.trim() },
        };
      }
      return { proxima: "horario", contexto };
    }

    case "fotos": {
      const querFotos =
        t === "sim" || t.includes("sí") || t.includes("ok") || t.includes("quer") || t.includes("vou enviar");
      const naoQuer =
        t === "não" || t === "nao" || t.includes("não quero") || t.includes("nao quero") || t.includes("depois");

      return {
        proxima: "confirma",
        contexto: {
          ...contexto,
          envia_fotos: querFotos ? "sim" : naoQuer ? "não" : "não informado",
        },
      };
    }

    case "confirma": {
      const sim =
        t === "sim" || t.includes("sí") || t.includes("ok") || t.includes("confirmo");
      const nao =
        t === "não" || t === "nao" || t.includes("cancel") || t.includes("refazer") || t.includes("recomeçar");

      if (sim) {
        return {
          proxima: "encerrado",
          contexto: { ...contexto, status: "orçamento_solicitado" },
        };
      }
      if (nao) {
        return { proxima: "menu", contexto: { ...contexto, status: "reiniciado" } };
      }
      return { proxima: "confirma", contexto };
    }

    case "humano": {
      return { proxima: "humano", contexto };
    }

    case "encerrado": {
      return { proxima: "menu", contexto };
    }

    default:
      return { proxima: "menu", contexto };
  }
}

/**
 * Extrai a opção numérica digitada pelo cliente.
 */
function extrairOpcao(texto: string): string | null {
  const match = texto.match(/\b([1-4])\b/);
  return match ? match[1] : null;
}

export function etapaInicial(): Etapa {
  return "inicio";
}

/**
 * Verifica se o texto parece conter dados sensíveis que não devem ser coletados
 * (senhas, códigos, IMEI).
 */
export function contemDadosSensiveis(texto: string): boolean {
  const t = texto.toLowerCase();
  const padroes = [
    /senha/,
    /código|codigo/,
    /imei/,
    /cpf/,
    /cartão|cartao/,
    /token/,
  ];
  return padroes.some((p) => p.test(t));
}

/**
 * Sanitiza o texto removendo possíveis dados sensíveis antes de salvar.
 */
export function sanitizarTexto(texto: string): string {
  if (contemDadosSensiveis(texto)) {
    return "[dados sensíveis removidos por segurança]";
  }
  return texto;
}
