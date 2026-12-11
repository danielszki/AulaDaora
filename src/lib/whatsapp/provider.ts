/**
 * WhatsApp Business Cloud API provider.
 *
 * Envia mensagens para clientes via a API oficial da Meta.
 * Toda chamada exige autenticação via Bearer token (WHATSAPP_ACCESS_TOKEN).
 */

const BASE_URL = "https://graph.facebook.com/v22.0";

function getEnv(key: string): string {
  const val = (import.meta as any).env?.[key] ?? (globalThis as any).process?.env?.[key];
  if (!val) {
    throw new Error(`Variável de ambiente não configurada: ${key}`);
  }
  return val;
}

export interface SendTextParams {
  to: string;        // whatsapp_id no formato internacional (ex: 5511999999999)
  text: string;
}

/**
 * Envia uma mensagem de texto simples.
 */
export async function sendText({ to, text }: SendTextParams): Promise<void> {
  const phoneNumberId = getEnv("WHATSAPP_PHONE_NUMBER_ID");
  const accessToken = getEnv("WHATSAPP_ACCESS_TOKEN");

  const res = await fetch(`${BASE_URL}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: text },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`WhatsApp API error ${res.status}: ${body}`);
  }
}

export interface SendInteractiveListParams {
  to: string;
  header: string;
  body: string;
  footer: string;
  button: string;
  sections: Array<{
    title: string;
    rows: Array<{ id: string; title: string; description?: string }>;
  }>;
}

/**
 * Envia uma lista interativa (menu de opções).
 * Útil para o fluxo baseado em regras do chatbot.
 */
export async function sendInteractiveList(params: SendInteractiveListParams): Promise<void> {
  const phoneNumberId = getEnv("WHATSAPP_PHONE_NUMBER_ID");
  const accessToken = getEnv("WHATSAPP_ACCESS_TOKEN");

  const res = await fetch(`${BASE_URL}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: params.to,
      type: "interactive",
      interactive: {
        type: "list",
        header: { type: "text", text: params.header },
        body: { text: params.body },
        footer: { text: params.footer },
        action: {
          button: params.button,
          sections: params.sections,
        },
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`WhatsApp API error ${res.status}: ${body}`);
  }
}

export interface SendButtonParams {
  to: string;
  body: string;
  buttons: Array<{ type: "reply"; reply: { id: string; title: string } }>;
}

/**
 * Envia uma mensagem com botões de resposta rápida (máximo 3 botões).
 */
export async function sendButtons(params: SendButtonParams): Promise<void> {
  const phoneNumberId = getEnv("WHATSAPP_PHONE_NUMBER_ID");
  const accessToken = getEnv("WHATSAPP_ACCESS_TOKEN");

  const res = await fetch(`${BASE_URL}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: params.to,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: params.body },
        action: { buttons: params.buttons },
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`WhatsApp API error ${res.status}: ${body}`);
  }
}
