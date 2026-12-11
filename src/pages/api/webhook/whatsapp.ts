/**
 * Webhook do WhatsApp Business Cloud API (Meta).
 *
 * - GET: verificação do webhook (hub.verify_token / hub.challenge)
 * - POST: recebe mensagens dos clientes e responde com base em regras
 *
 * Protegido por assinatura X-Hub-Signature-256 (WHATSAPP_APP_SECRET).
 * Usa Supabase service_role para persistir estado e histórico.
 *
 * Recursos de proteção:
 * - Validação de assinatura da Meta
 * - Deduplicação de mensagens (message_id)
 * - Filtro de mensagens enviadas pelo próprio estabelecimento
 * - Sanitização de dados sensíveis (senha, CPF, IMEI, etc.)
 * - Controle de pausa/retomada de automação
 * - Transferência para atendimento humano
 */

import type { APIRoute } from "astro";
import { createClient } from "@supabase/supabase-js";
import type { Resposta } from "../../../lib/whatsapp/rules.js";
import {
  proximaEtapa,
  etapaInicial,
  type Etapa,
  contemDadosSensiveis,
  sanitizarTexto,
} from "../../../lib/whatsapp/conversation.js";
import { gerarResposta } from "../../../lib/whatsapp/rules.js";
import { sendText, sendInteractiveList, sendButtons } from "../../../lib/whatsapp/provider.js";
import { jaProcessada } from "../../../lib/whatsapp/dedup.js";
import {
  registrarHandoff,
  estaEmAtendimentoHumano,
  encerrarHandoff,
} from "../../../lib/whatsapp/handoff.js";
import {
  automacaoPausadaGlobal,
  conversaPausada,
  pausarConversa,
  retomarConversa,
} from "../../../lib/whatsapp/settings.js";

/*─────────────────────────── env ───────────────────────────*/

function env(key: string): string {
  const val = (import.meta as any).env?.[key] ?? (globalThis as any).process?.env?.[key];
  if (!val) throw new Error(`Variável de ambiente não configurada: ${key}`);
  return val;
}

const VERIFY_TOKEN = env("WHATSAPP_VERIFY_TOKEN");
const APP_SECRET = env("WHATSAPP_APP_SECRET");
const SUPABASE_URL = env("PUBLIC_SUPABASE_URL");
const SUPABASE_SERVICE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");
const WHATSAPP_BUSINESS_PHONE = env("WHATSAPP_BUSINESS_PHONE"); // número do estabelecimento

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

/*─────────────────────────── crypto ─────────────────────────*/

function assinaturaValida(rawBody: string, signature: string | undefined): boolean {
  if (!signature) return false;
  return hmacSha256Hex(APP_SECRET, rawBody) === signature.replace("sha256=", "");
}

async function hmacSha256Hex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/*─────────────────────────── supabase ───────────────────────*/

async function getConversa(whatsappId: string) {
  const { data, error } = await supabase
    .from("whatsapp_conversations")
    .select("*")
    .eq("id", whatsappId)
    .single();
  if (error || !data) return null;
  return data as {
    id: string;
    etapa: Etapa;
    ultimo_contato: string;
    contexto?: Record<string, string>;
    pausa_ate?: string;
  };
}

async function upsertConversa(
  whatsappId: string,
  etapa: Etapa,
  contexto: Record<string, string>,
) {
  await supabase.from("whatsapp_conversations").upsert(
    {
      id: whatsappId,
      etapa,
      contexto,
      atualizado_em: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
}

async function salvaMensagem(
  messageId: string,
  conversaId: string,
  direcao: "entrada" | "saida",
  texto: string | null,
  tipo = "text",
) {
  await supabase.from("whatsapp_messages").insert({
    id: messageId,
    conversa_id: conversaId,
    direcao,
    texto,
    tipo,
  });
}

async function criaHandoff(conversaId: string, motivo: string) {
  await supabase.from("whatsapp_handoffs").insert({
    conversa_id: conversaId,
    motivo,
    status: "pendente",
  });
}

/*─────────────────────────── webhook ────────────────────────*/

export const GET: APIRoute = async ({ url, request }) => {
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    return new Response(challenge ?? "", { status: 200 });
  }

  return new Response("Forbidden", { status: 403 });
};

export const POST: APIRoute = async ({ request }) => {
  // 1. Lê o corpo bruto para validar assinatura
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!assinaturaValida(rawBody, signature)) {
    return new Response("Unauthorized", { status: 401 });
  }

  // 2. Parse do payload
  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response("Bad Request", { status: 400 });
  }

  // 3. Extrai mensagens do payload (formato da Meta)
  const entries = payload.entry ?? [];
  for (const entry of entries) {
    const changes = entry.changes ?? [];
    for (const change of changes) {
      const value = change.value ?? {};
      const messages = value.messages ?? [];
      const metadata = value.metadata ?? {};

      for (const msg of messages) {
        await processarMensagem(msg, metadata);
      }
    }
  }

  return new Response("OK", { status: 200 });
};

/**
 * Processa uma única mensagem recebida.
 */
async function processarMensagem(msg: any, metadata: any) {
  const messageId = msg.id;
  const from = msg.from; // whatsapp_id do cliente
  const textoBruto = msg.text?.body ?? "";
  const tipo = msg.type ?? "text";

  if (!from || !messageId) return;

  // 4. Proteção: ignora mensagens enviadas pelo próprio estabelecimento
  if (from === WHATSAPP_BUSINESS_PHONE) {
    return;
  }

  // 5. Proteção: deduplicação de mensagens
  if (jaProcessada(messageId)) {
    return;
  }

  // 6. Proteção: não processa se automação estiver pausada globalmente
  if (automacaoPausadaGlobal()) {
    return;
  }

  // 7. Proteção: não processa se esta conversa específica estiver pausada
  if (conversaPausada(from)) {
    return;
  }

  // 8. Sanitização: remove dados sensíveis antes de salvar/processar
  const texto = contemDadosSensiveis(textoBruto)
    ? sanitizarTexto(textoBruto)
    : textoBruto;

  // 9. Busca ou cria conversa
  let conversa = await getConversa(from);
  let etapa: Etapa = etapaInicial();
  let contexto: Record<string, string> = {};

  if (conversa) {
    etapa = conversa.etapa as Etapa;
    contexto = (conversa.contexto as Record<string, string>) || {};
  } else {
    await supabase.from("whatsapp_conversations").insert({
      id: from,
      etapa: etapaInicial(),
      contexto: {},
      atualizado_em: new Date().toISOString(),
    });
  }

  // 10. Se já está em atendimento humano, apenas salva a mensagem e não responde
  if (estaEmAtendimentoHumano(from)) {
    await salvaMensagem(messageId, from, "entrada", texto, tipo);
    return;
  }

  // 11. Salva mensagem de entrada
  await salvaMensagem(messageId, from, "entrada", texto, tipo);

  // 12. Calcula próxima etapa e gera resposta
  const { proxima, contexto: novoContexto } = proximaEtapa(etapa, texto, contexto);
  const resposta: Resposta = gerarResposta(from, proxima, novoContexto);

  // 13. Persiste novo estado
  await upsertConversa(from, proxima, novoContexto);

  // 14. Se for handoff, registra
  if (proxima === "humano") {
    registrarHandoff(from, texto);
    await criaHandoff(from, texto);
  }

  // 15. Envia resposta ao cliente
  try {
    if (resposta.lista) {
      await sendInteractiveList({ to: from, ...resposta.lista });
      await salvaMensagem(
        "out_" + messageId,
        from,
        "saida",
        resposta.lista.body,
        "interactive_list",
      );
    } else if (resposta.botoes) {
      await sendButtons({ to: from, ...resposta.botoes });
      await salvaMensagem(
        "out_" + messageId,
        from,
        "saida",
        resposta.botoes.body,
        "interactive_buttons",
      );
    } else if (resposta.texto) {
      await sendText({ to: from, text: resposta.texto });
      await salvaMensagem("out_" + messageId, from, "saida", resposta.texto, "text");
    }
  } catch (err) {
    console.error("Erro ao enviar resposta WhatsApp:", err);
    // Não falha o webhook: a Meta reenviará se não receber 200
  }
}
