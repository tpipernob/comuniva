# Comunar — Ponte Local Holyrics (`@comuniva/holyrics-bridge`)

Micro-agente leve para Windows (Node.js 22+ LTS, `fetch` nativo, zero dependências pesadas) que conecta os avisos do **Ministério Infantil** do Comunar à **API Local gratuita do Holyrics** — **sem abrir portas no roteador** e **sem precisar do Holyrics Plano Avançado**.

## Pré-requisitos

1. **Node.js 22+ LTS** instalado no computador Windows da projeção.
2. **Holyrics** instalado e aberto no mesmo computador.
3. Um **ADMIN** da igreja cadastrado no Comunar para gerar o token da ponte.

## Passo 1 — Habilitar a API Local no Holyrics

1. Abra o Holyrics.
2. Acesse **Arquivo → Configurações → Servidor de API → API server - Local**.
3. Marque **Habilitar** e anote:
   - **Porta** (padrão geralmente `8091`)
   - **Token** da API Local do Holyrics
4. Confirme na documentação oficial (`github.com/holyrics/API-Server`) o nome exato do endpoint de alerta para a versão instalada do Holyrics (configurável em `HOLYRICS_ALERT_ENDPOINT`).

## Passo 2 — Criar a ponte no Comunar

1. Acesse o Comunar como **ADMIN** em **Infantil → Configuração → Integração Holyrics**.
2. Clique em **Nova ponte** (ex.: _"PC Projeção — Auditório Principal"_).
3. Copie o **token (`cmv_brg_...`)** exibido **uma única vez** (ele não poderá ser visto novamente — apenas seu hash SHA-256 é salvo no banco).

## Passo 3 — Configurar o arquivo `.env`

1. Copie `.env.example` para `.env` dentro de `apps/holyrics-bridge/`.
2. Preencha:
   - `COMUNIVA_API_URL` *(ou alias `COMUNAR_API_URL`)*: URL da API do Comunar (ex.: `https://comuniva-api-857334194532.southamerica-east1.run.app`).
   - `COMUNIVA_BRIDGE_TOKEN` *(ou alias `COMUNAR_BRIDGE_TOKEN`)*: token `cmv_brg_...` copiado no passo anterior.
   - `HOLYRICS_BASE_URL`: endereço local do Holyrics (ex.: `http://127.0.0.1:8091`).
   - `HOLYRICS_API_TOKEN`: token da API Local do Holyrics.
   - `HOLYRICS_ALERT_ENDPOINT`: nome do endpoint de alerta na sua versão do Holyrics (padrão `SetAlert`).
   - `HOLYRICS_PAYLOAD_MODE`: `alert` (faixa de alerta na projeção) ou `communication` (painel de comunicação).
   - `DRY_RUN=false` (use `true` apenas para testes sem o Holyrics aberto).

## Passo 4 — Build e execução

```bat
pnpm --filter @comuniva/holyrics-bridge build
scripts\start-bridge.bat
```

Ou diretamente pelo Node:

```bat
node --env-file-if-exists=.env dist\index.js
```

### Instalação standalone (pen drive, sem `node_modules`)

O arquivo `dist/index.js` gerado pelo `build` é **100% standalone** (não exige Git, `pnpm`, `package.json` nem `node_modules` no computador Windows da igreja — apenas **Node.js 22+ LTS**). Copie a estrutura abaixo para o pen drive / PC da projeção:

```text
holyrics-bridge/
├── dist/
│   └── index.js
├── scripts/
│   └── start-bridge.bat
└── .env   (copiado de .env.example e preenchido)
```

### Modo oculto recomendado (sem terminal aberto)

Para evitar que alguém feche a janela do terminal sem querer durante o culto, execute **uma única vez**:

```bat
scripts\instalar-oculto.bat
```

Isso configura automaticamente (sem exigir Administrador):

1. **Execução 100% em segundo plano** (com reinício automático se o processo cair e rotação de log em `logs\bridge.log`).
2. **Início automático oculto** ao ligar o Windows (`Startup`).
3. **Atalho na Área de Trabalho (`Comunar - Ponte Holyrics`)**: seguro para clicar a qualquer momento — encerra qualquer instância anterior antes de iniciar em segundo plano (sem duplicar) e exibe uma confirmação rápida.

Utilitários extras em `scripts\`:

- `scripts\ver-log.bat` — exibe as últimas linhas de `logs\bridge.log` e `logs\bridge-error.log`.
- `scripts\parar-ponte.bat` — encerra a ponte oculta (útil antes de atualizar `dist\index.js`).
- `scripts\start-bridge.bat` — modo com terminal visível para testes e diagnóstico manual.

## Passo 5 — Validar antes do culto

1. No Comunar, abra **Infantil → Avisos** (`/kids/alerts`) e confirme o banner **Telão Holyrics: Conectado**.
2. Em **Infantil → Configuração → Integração Holyrics**, clique em **Enviar aviso de teste** e verifique se a mensagem aparece no telão do Holyrics.

## Fallback garantido

Se o computador da projeção estiver desligado ou o Holyrics fechado:

- A ponte **não confirma (`ack`)** o aviso.
- O banner em `/kids/alerts` mostra **Offline** ou **Holyrics inacessível**.
- Os avisos permanecem **Pendentes** na **Central de Avisos** web para leitura e ação manual do operador.
