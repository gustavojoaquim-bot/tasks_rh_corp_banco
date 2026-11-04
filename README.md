# Sistema de Gestão de Tarefas - RH Corporativo Banco
## System Design Minimalista

Plataforma de acompanhamento e governança de tarefas para Google Apps Script e Google Sheets, construída com foco em simplicidade, alta legibilidade e o design do modelo fornecido:

---

### 🌟 Destaques da Estrutura

1. **Botão "+ Nova tarefa" na Appbar**:
   - Integrado diretamente na barra superior de navegação para acesso rápido e permanente de qualquer lugar da aplicação.
2. **Dashboard com os 4 Cards Principais**:
   - **Total de tarefas**: título e número em cor neutra (`10`).
   - **Em dia**: título e número em **Verde** (`5`).
   - **Atenção**: título e número em **Amarelo** (`3`).
   - **Atrasado**: título e número em **Vermelho** (`2`).
   - *Sem textos secundários*: foco exclusivo nos números e cores.
   - *Filtro dinâmico*: clicar sobre qualquer card filtra a tabela instantaneamente.
3. **Tabelão de Tarefas (Otimizado para Mobile)**:
   - **STATUS**: apenas a bolinha com a cor do prazo (🟢 verde, 🟡 amarela, 🔴 vermelha, ⚪ cinza).
   - **PROJETO**: apenas o nome da atividade/projeto.
   - **RESPONSÁVEL**: primeiro e segundo nome apenas (ex: *Carlos Eduardo*).
   - **ENTREGA**: data no formato compacto `DD/MM/AAAA` com **ordenação clicável na coluna** (↑ mais próxima / ↓ mais distante).
   - **DESCRIÇÃO**: texto objetivo limitado a até 40 caracteres.
   - **AÇÕES**: ícones limpos sem fundo (✏️ e 🗑️, ou 🔒 para tarefas bloqueadas).
4. **Tela de Acessos (~15 Usuários)**:
   - Listagem dos 15 especialistas do RH Corporativo com seus respectivos cargos, perfis e tarefas atribuídas.
5. **Controles na Appbar**:
   - Botão de alternância **Modo Claro / Noturno** (`☀️ / 🌙`).
   - Seletor de perfil de colaborador para simular a governança de edição em tempo real.

---

### 📂 Arquivos do Projeto

```
tasks_rh_corp_banco/
├── Code.gs             # Backend Google Apps Script (APIs, Google Sheets, Permissões)
├── Index.html          # Template HTML principal (com botão + Nova tarefa na appbar)
├── Styles.html         # CSS com o System Design minimalista (Cards, Pílulas, Dark Mode)
├── JavaScript.html     # Lógica do cliente (Prazos, filtros, trava de 40 carac., permissões)
├── demo_local.html     # Teste local imediato (duplo clique para abrir no navegador)
└── README.md           # Documentação completa
```

---

### ⚡ Teste Imediato

Dê um duplo clique no arquivo:

👉 **[`demo_local.html`](file:///c:/Users/brjgu029/Desktop/tasks_rh_corp_banco/demo_local.html)**

Abra no Chrome ou Edge para validar a nova interface com o botão na appbar e os 4 cards do dashboard.
