-- WhatsApp customer service schema
-- Execute este SQL no SQL Editor do Supabase (uma vez).
-- Tabelas para o chatbot de atendimento automatizado do WhatsApp.

-- Estado da conversa por cliente (whatsapp_id)
create table if not exists public.whatsapp_conversations (
  id text primary key,                    -- whatsapp_id do cliente (ex: 5511999999999)
  etapa text not null default 'inicio',   -- inicio | menu | servico | aparelho | defeito | sintomas | local | nome | horario | fotos | confirma | humano | encerrado | pausado
  contexto jsonb default '{}',            -- dados coletados durante a conversa (servico, marca, modelo, defeito, sintomas, bairro, cep, nome, horario, envia_fotos)
  ultimo_contato timestamptz default now(),
  pausa_ate timestamptz,                  -- se preenchido, automação pausada até esta data
  criado_em timestamptz default now(),
  atualizado_em timestamptz default now()
);

-- Histórico de mensagens trocadas
create table if not exists public.whatsapp_messages (
  id text primary key,                    -- message_id da Meta (usado para dedup)
  conversa_id text references public.whatsapp_conversations(id),
  direcao text check (direcao in ('entrada','saida')) not null,
  texto text,
  tipo text default 'text',
  recebido_em timestamptz default now()
);

-- Solicitações de transferência para atendimento humano
create table if not exists public.whatsapp_handoffs (
  id text primary key default gen_random_uuid()::text,
  conversa_id text references public.whatsapp_conversations(id),
  motivo text,
  status text default 'pendente',         -- pendente | atendido | encerrado
  criado_em timestamptz default now(),
  atualizado_em timestamptz default now()
);

-- RLS: apenas service_role escreve (função serverless da Vercel)
alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_handoffs enable row level security;

-- Leitura pública desativada (dados sensíveis de contato)
drop policy if exists "whatsapp leitura publica" on public.whatsapp_conversations;
drop policy if exists "whatsapp leitura publica" on public.whatsapp_messages;
drop policy if exists "whatsapp leitura publica" on public.whatsapp_handoffs;

-- Escrita apenas para service_role (chave de serviço, não anon)
drop policy if exists "whatsapp escrita service" on public.whatsapp_conversations;
create policy "whatsapp escrita service" on public.whatsapp_conversations for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

drop policy if exists "whatsapp escrita service" on public.whatsapp_messages;
create policy "whatsapp escrita service" on public.whatsapp_messages for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

drop policy if exists "whatsapp escrita service" on public.whatsapp_handoffs;
create policy "whatsapp escrita service" on public.whatsapp_handoffs for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

-- Grants explícitos
grant usage on schema public to service_role;
grant all on public.whatsapp_conversations, public.whatsapp_messages, public.whatsapp_handoffs to service_role;
