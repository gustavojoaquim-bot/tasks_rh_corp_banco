/**
 * =========================================================================
 * SISTEMA DE GESTÃO DE TAREFAS - RH CORPORATIVO BANCO
 * Google Apps Script Backend - Versão 20 (Produção)
 * =========================================================================
 */

// OPCIONAL: Você NÃO precisa pegar o ID na mão! Ao rodar configurarPlanilha(),
// o sistema já descobre e grava o ID automaticamente para todos os usuários.
// (Se quiser forçar uma planilha específica, pode colar o link completo ou ID aqui).
var CONFIG = {
  VERSAO_APP: "v25",
  SPREADSHEET_ID: "1aX7GA7RwkrFINjSoeydKbWMgsdqRUnzkU6nw_YPoy0k",
  SHEET_TAREFAS: "Tarefas",
  SHEET_USUARIOS: "Responsaveis",
  SHEET_LOGS: "LogsAcesso",
  ESPACO_PADRAO: "RH Corporativo",
  ESPACOS_GERENTES: {
    "mariane_freitas@carrefour.com": "Espaço Mariane"
  },
  EMAIL_SUPER_ADMIN: "gustavo_joaquim@carrefour.com",
  EMAILS_ADMINS: [
    "gustavo_joaquim@carrefour.com",
    "jessica_matos@carrefour.com",
    "jessica_pinto_3@carrefour.com"
  ],
  EMAILS_SOMENTE_LEITURA: [],
  EMAIL_NOTIFICACAO_CHAT: "", // Vazio para enviar somente aos responsáveis selecionados. Preencha apenas se desejar cópia de monitoramento.
  CHAT_WEBHOOK_URL: "", // Cole aqui a URL do Webhook do Espaço no Google Chat (se usar Webhook)
  URL_PLATAFORMA: "https://script.google.com/a/macros/carrefour.com/s/AKfycbw8slg8Y1eK58XcvRgkr09WgR28JxxKxjQOCS1RLzr9SaX7GpsWBAlNS6fJ1IN0U0Fh/exec",
  APP_TITLE: "Gestão de Tarefas | RH Corporativo"
};

function normalizarEspaco(espaco) {
  var s = String(espaco || "").trim();
  return s || CONFIG.ESPACO_PADRAO;
}

function normalizarChaveEspaco(espaco) {
  var s = normalizarEspaco(espaco).toLowerCase();
  try {
    s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  } catch (e) {}
  return s.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "rh_corporativo";
}

function isSuperAdminEmail(email) {
  var e = String(email || "").toLowerCase().trim();
  if (!e) return false;
  return e === String(CONFIG.EMAIL_SUPER_ADMIN || "").toLowerCase().trim();
}

function normalizarEmailChave(email) {
  var e = String(email || "").toLowerCase().trim();
  var parts = e.split("@");
  if (parts.length !== 2) return e;
  return parts[0].replace(/[^a-z0-9]/g, "") + "@" + parts[1];
}

function resolverEspacoGerente(email) {
  var eLow = String(email || "").toLowerCase().trim();
  if (!eLow || !CONFIG.ESPACOS_GERENTES) return "";
  if (CONFIG.ESPACOS_GERENTES[eLow]) return CONFIG.ESPACOS_GERENTES[eLow];
  var eNorm = normalizarEmailChave(eLow);
  for (var k in CONFIG.ESPACOS_GERENTES) {
    if (CONFIG.ESPACOS_GERENTES.hasOwnProperty(k)) {
      var kLow = String(k || "").toLowerCase().trim();
      if (kLow === eLow || normalizarEmailChave(kLow) === eNorm) {
        return CONFIG.ESPACOS_GERENTES[k];
      }
    }
  }
  return "";
}

function resolverEspacoUsuario(email, espacoPlanilha) {
  // Gerentes configurados (ex.: Mariane) sempre pertencem ao seu espaço dedicado,
  // mesmo que a planilha ainda possua "RH Corporativo" ou célula vazia na coluna G.
  var espGerente = resolverEspacoGerente(email);
  if (espGerente) return espGerente;
  var esp = String(espacoPlanilha || "").trim();
  if (esp) return esp;
  return CONFIG.ESPACO_PADRAO;
}

function obterChavePropriedadeEspaco(prefixo, espaco) {
  var chavePadrao = normalizarChaveEspaco(CONFIG.ESPACO_PADRAO);
  var chaveAtual = normalizarChaveEspaco(espaco);
  if (!chaveAtual || chaveAtual === chavePadrao) return prefixo;
  return prefixo + "_" + chaveAtual;
}

function obterVaultCanaryEspaco(espaco) {
  var props = PropertiesService.getScriptProperties();
  return props.getProperty(obterChavePropriedadeEspaco("VAULT_CANARY", espaco)) || "";
}

function listarEspacosDisponiveis(usuarios, tarefas, espacoPadrao) {
  var mapa = {};
  var lista = [];
  function registrar(nome) {
    var esp = normalizarEspaco(nome);
    var chave = normalizarChaveEspaco(esp);
    if (!mapa[chave]) {
      mapa[chave] = true;
      lista.push(esp);
    }
  }
  registrar(espacoPadrao || CONFIG.ESPACO_PADRAO);
  if (CONFIG.ESPACOS_GERENTES) {
    for (var k in CONFIG.ESPACOS_GERENTES) {
      if (CONFIG.ESPACOS_GERENTES.hasOwnProperty(k)) {
        registrar(CONFIG.ESPACOS_GERENTES[k]);
      }
    }
  }
  (usuarios || []).forEach(function(u) { registrar(u.espaco); });
  (tarefas || []).forEach(function(t) { registrar(t.espaco); });
  return lista;
}

/**
 * Identifica se o usuário possui perfil exclusivo de visualização (somente leitura)
 */
function isUsuarioApenasLeitura(email, nome) {
  return false;
}

/**
 * Ponto de entrada do Web App
 */
function doGet(e) {
  var template = HtmlService.createTemplateFromFile("Index");
  return template.evaluate()
    .setTitle(CONFIG.APP_TITLE)
    .addMetaTag("viewport", "width=device-width, initial-scale=1.0")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Função auxiliar para incluir arquivos HTML modulares (CSS e JS)
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Extrai o ID caso tenha sido colada a URL inteira da planilha
 */
function extrairIdPlanilha(idOuUrl) {
  if (!idOuUrl) return "";
  var texto = String(idOuUrl).trim();
  var match = texto.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return texto;
}

/**
 * Retorna a instância única da Planilha Google para todos os usuários
 * Compatível com o modo "User accessing the web app"
 */
function getSpreadsheet(permitirCriar) {
  var props = PropertiesService.getScriptProperties();

  // 1. Se foi informado ID ou URL fixa no CONFIG
  if (CONFIG.SPREADSHEET_ID && CONFIG.SPREADSHEET_ID.trim() !== "") {
    var idFixo = extrairIdPlanilha(CONFIG.SPREADSHEET_ID);
    try {
      return SpreadsheetApp.openById(idFixo);
    } catch (err) {
      var contaExecutando = "";
      try { contaExecutando = Session.getEffectiveUser().getEmail(); } catch (e2) {}
      if (!contaExecutando) {
        try { contaExecutando = Session.getActiveUser().getEmail(); } catch (e3) {}
      }
      throw new Error(
        "Não foi possível abrir a planilha.\n" +
        "Conta Google usada pelo navegador: " + (contaExecutando || "(não identificada)") + "\n" +
        "Erro original do Google: " + err.message + "\n\n" +
        "Se a conta acima NÃO for o e-mail Carrefour com acesso à planilha, " +
        "saia das outras contas Google do navegador (ou abra o link numa janela anônima logando só com o e-mail Carrefour)."
      );
    }
  }

  // 2. Se já existe o ID salvo nas propriedades globais do script
  var savedId = props.getProperty("SPREADSHEET_ID");
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (err) {
      throw new Error(
        "Sem permissão de escrita na planilha (ID: " + savedId + "). " +
        "Abra a planilha no Google Sheets, clique no botão 'Compartilhar' (canto superior direito) " +
        "e mude para 'Carrefour / Qualquer pessoa com o link -> Editor'."
      );
    }
  }

  // 3. Se o script foi aberto de dentro de uma planilha (Extensões > Apps Script)
  var active = null;
  try {
    active = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) {}

  if (active) {
    props.setProperty("SPREADSHEET_ID", active.getId());
    return active;
  }

  // 4. Cria apenas quando o dono roda configurarPlanilha()
  if (permitirCriar) {
    var newSheet = SpreadsheetApp.create("RH Corporativo - Gestão de Tarefas");
    props.setProperty("SPREADSHEET_ID", newSheet.getId());
    return newSheet;
  }

  throw new Error(
    "Planilha ainda não vinculada. No editor do Apps Script, selecione a função 'configurarPlanilha' e clique em Run (Executar) uma vez."
  );
}

/**
 * Obtém os dados iniciais direto do Google Sheets
 */
function obterDadosIniciais() {
  try {
    var ss = getSpreadsheet(false);
    garantirEstruturaPlanilha(ss);

    var usuarios = obterUsuarios(ss);
    var usuarioLogado = detectarUsuarioLogado(usuarios);

    // Regra de Acesso por Espaço / Gerência:
    // 1. Super Admin (Gustavo) vê todos os espaços.
    // 2. Gerentes/Admins de espaço e Colaboradores só veem usuários e tarefas do seu próprio espaço.
    // 3. Qualquer outro e-mail não autorizado é bloqueado.
    var emailLogadoNorm = (usuarioLogado.email || "").toLowerCase().trim();
    var nomeLogadoNorm = (usuarioLogado.nome || "").toLowerCase().trim();
    var isSuperAdmin = isSuperAdminEmail(emailLogadoNorm);
    var isAdmin = usuarioLogado.perfil === "Administrador";
    var isSomenteLeitura = isUsuarioApenasLeitura(emailLogadoNorm, nomeLogadoNorm);
    var isGerenteConfigurado = !!resolverEspacoGerente(emailLogadoNorm);

    var colaboradorAutorizado = isGerenteConfigurado;
    if (!isAdmin && !isSomenteLeitura && !colaboradorAutorizado) {
      for (var u = 0; u < usuarios.length; u++) {
        var uEmail = (usuarios[u].email || "").toLowerCase().trim();
        var uNome = (usuarios[u].nome || "").toLowerCase().trim();
        if ((emailLogadoNorm && uEmail === emailLogadoNorm) || (nomeLogadoNorm && uNome === nomeLogadoNorm)) {
          colaboradorAutorizado = true;
          break;
        }
      }
    }

    if (!isAdmin && !colaboradorAutorizado && !isSomenteLeitura) {
      return {
        sucesso: false,
        acessoNegado: true,
        usuarioLogado: usuarioLogado,
        mensagem: "Você não possui permissão para visualizar o painel de tarefas de RH. Caso necessite de acesso, solicite autorização aos administradores responsáveis."
      };
    }

    var espacoUsuario = normalizarEspaco(usuarioLogado.espaco);
    var todasTarefas = obterTarefas(ss, isSuperAdmin ? "" : espacoUsuario);
    var usuariosVisiveis = isSuperAdmin
      ? usuarios
      : usuarios.filter(function(usr) {
          return normalizarChaveEspaco(usr.espaco) === normalizarChaveEspaco(espacoUsuario);
        });

    // Se o gerente autenticado ainda não estiver listado na aba Responsaveis, garante ele próprio na lista do espaço para poder delegar
    if (!isSuperAdmin && isAdmin && emailLogadoNorm) {
      var jaNaLista = usuariosVisiveis.some(function(usr) {
        return String(usr.email || "").toLowerCase().trim() === emailLogadoNorm;
      });
      if (!jaNaLista) {
        usuariosVisiveis.push({
          id: usuarioLogado.id || "USR-GERENTE",
          nome: usuarioLogado.nome || emailLogadoNorm.split("@")[0],
          email: usuarioLogado.email,
          cargo: usuarioLogado.cargo || "Gerência RH",
          perfil: "Administrador",
          ativo: true,
          espaco: espacoUsuario
        });
      }
    }

    // Lista compartilhada de pessoas atribuíveis em novas tarefas (todos os pares + Jéssica + usuário logado)
    var usuariosAtribuiveis = montarListaUsuariosAtribuiveis(usuarios, usuarioLogado, espacoUsuario);

    var espacosDisponiveis = isSuperAdmin
      ? listarEspacosDisponiveis(usuarios, todasTarefas, espacoUsuario)
      : [espacoUsuario];

    var idSessaoLog = registrarLogAcesso(ss, {
      usuario: usuarioLogado,
      acao: "Acesso ao site",
      criouTarefa: "Não",
      editouTarefa: "Não",
      excluiuTarefa: "Não",
      detalhes: "Abriu o painel de tarefas (" + espacoUsuario + ")"
    });

    var vaultCanary = obterVaultCanaryEspaco(espacoUsuario);

    return {
      sucesso: true,
      tarefas: todasTarefas,
      usuarios: usuariosVisiveis,
      usuariosAtribuiveis: usuariosAtribuiveis,
      usuarioLogado: usuarioLogado,
      isSuperAdmin: isSuperAdmin,
      espacoAtual: espacoUsuario,
      espacosDisponiveis: espacosDisponiveis,
      regrasPrazo: obterRegrasPrazo(espacoUsuario),
      idSessaoLog: idSessaoLog,
      vaultCanary: vaultCanary,
      spreadsheetUrl: ss.getUrl(),
      spreadsheetId: ss.getId()
    };
  } catch (erro) {
    return {
      sucesso: false,
      mensagem: erro.message
    };
  }
}

function montarListaUsuariosAtribuiveis(usuarios, usuarioLogado, espacoUsuario) {
  var lista = [];
  var mapaEmails = {};
  var mapaNomes = {};

  function registrarUsuario(u) {
    if (!u || u.ativo === false) return;
    var nomeLimpo = String(u.nome || "").trim();
    var emailLimpo = String(u.email || "").trim();
    var emailChave = emailLimpo.toLowerCase();
    var nomeChave = nomeLimpo.toLowerCase();
    if (!nomeLimpo && !emailLimpo) return;
    if (emailChave && mapaEmails[emailChave]) return;
    if (!emailChave && nomeChave && mapaNomes[nomeChave]) return;
    if (emailChave) mapaEmails[emailChave] = true;
    if (nomeChave) mapaNomes[nomeChave] = true;
    lista.push({
      id: u.id || "USR-ATRIB",
      nome: nomeLimpo || emailLimpo.split("@")[0],
      email: emailLimpo,
      cargo: u.cargo || "RH Corporativo",
      perfil: u.perfil || "Colaborador",
      ativo: true,
      espaco: normalizarEspaco(u.espaco)
    });
  }

  (usuarios || []).forEach(registrarUsuario);

  if (usuarioLogado && usuarioLogado.email) {
    registrarUsuario({
      id: usuarioLogado.id || "USR-LOGADO",
      nome: usuarioLogado.nome || String(usuarioLogado.email).split("@")[0],
      email: usuarioLogado.email,
      cargo: usuarioLogado.cargo || "Gerência RH",
      perfil: usuarioLogado.perfil || "Colaborador",
      ativo: true,
      espaco: espacoUsuario || usuarioLogado.espaco || CONFIG.ESPACO_PADRAO
    });
  }

  // Garante que pares oficiais e Jéssica estejam sempre disponíveis para atribuição mesmo se ausentes da aba Responsaveis
  if (typeof obterListaUsuariosOficiais === "function") {
    var oficiais = obterListaUsuariosOficiais() || [];
    for (var i = 0; i < oficiais.length; i++) {
      var o = oficiais[i];
      registrarUsuario({
        id: o[0],
        nome: o[1],
        email: o[2],
        cargo: o[3],
        perfil: o[4],
        ativo: true,
        espaco: CONFIG.ESPACO_PADRAO
      });
    }
  }

  return lista;
}

/**
 * Salva o token verificador (Canary) do Cofre de Criptografia RH (por espaço).
 * O token é apenas o texto cifrado de "RH_VAULT_VERIFIED_OK_2026".
 * Ninguém consegue descobrir a senha a partir deste token,
 * mas ele permite aos navegadores validarem se a senha digitada está certa.
 */
function salvarCanaryVault(canaryCiphertext, emailSolicitante, espacoSolicitado) {
  try {
    if (!canaryCiphertext || String(canaryCiphertext).trim() === "") {
      return { sucesso: false, mensagem: "Token inválido." };
    }
    var ss = getSpreadsheet(false);
    var usuarios = obterUsuarios(ss);
    var usuarioLogado = detectarUsuarioLogado(usuarios);
    var emailReal = usuarioLogado.email || String(emailSolicitante || "").trim();
    var espacoAlvo = (isSuperAdminEmail(emailReal) && espacoSolicitado)
      ? normalizarEspaco(espacoSolicitado)
      : normalizarEspaco(usuarioLogado.espaco);

    var propKey = obterChavePropriedadeEspaco("VAULT_CANARY", espacoAlvo);
    var props = PropertiesService.getScriptProperties();
    var jaExiste = props.getProperty(propKey);
    if (jaExiste && jaExiste.trim() !== "") {
      return { sucesso: true, mensagem: "A chave do cofre já está configurada neste espaço." };
    }
    props.setProperty(propKey, String(canaryCiphertext).trim());
    return { sucesso: true, mensagem: "Chave do cofre registrada com sucesso!" };
  } catch (e) {
    return { sucesso: false, mensagem: "Erro ao salvar chave do cofre: " + e.message };
  }
}

/**
 * No modo "User accessing the web app", identifica automaticamente o e-mail
 * corporativo da pessoa que abriu o link!
 */
function detectarUsuarioLogado(usuarios) {
  var emailLogado = "";
  try {
    emailLogado = Session.getActiveUser().getEmail();
  } catch (e) {
    emailLogado = "";
  }

  var adminsFixos = CONFIG.EMAILS_ADMINS;
  var isAdminEmail = false;
  var isSomenteLeitura = isUsuarioApenasLeitura(emailLogado);
  var eLow = String(emailLogado || "").toLowerCase().trim();
  var isGerenteConfigurado = !!resolverEspacoGerente(eLow);

  if (eLow && !isSomenteLeitura) {
    for (var a = 0; a < adminsFixos.length; a++) {
      if (eLow === adminsFixos[a].toLowerCase() || eLow.indexOf(adminsFixos[a].toLowerCase().split('@')[0]) !== -1) {
        isAdminEmail = true;
        break;
      }
    }
    if (eLow.indexOf("jessica") !== -1 || eLow.indexOf("matos") !== -1 || eLow.indexOf("roniel") !== -1 || isGerenteConfigurado) {
      isAdminEmail = true;
    }
  }

  if (emailLogado && usuarios && usuarios.length > 0) {
    for (var i = 0; i < usuarios.length; i++) {
      if (usuarios[i].email && usuarios[i].email.toLowerCase() === eLow) {
        if (isSomenteLeitura) {
          usuarios[i].perfil = "Visualizador";
        } else if (isAdminEmail || usuarios[i].perfil === "Administrador") {
          usuarios[i].perfil = "Administrador";
        }
        usuarios[i].espaco = resolverEspacoUsuario(usuarios[i].email, usuarios[i].espaco);
        usuarios[i].isSuperAdmin = isSuperAdminEmail(usuarios[i].email);
        return usuarios[i];
      }
    }
  }

  if (emailLogado) {
    return {
      id: "USR-LOGADO",
      nome: emailLogado.split("@")[0].replace(/[._]/g, " "),
      email: emailLogado,
      cargo: "RH Corporativo",
      perfil: isSomenteLeitura ? "Visualizador" : (isAdminEmail ? "Administrador" : "Colaborador"),
      espaco: resolverEspacoUsuario(emailLogado, ""),
      isSuperAdmin: isSuperAdminEmail(emailLogado)
    };
  }

  if (usuarios && usuarios.length > 0) {
    return {
      id: "USR-VISITANTE",
      nome: "Visitante",
      email: "",
      cargo: "RH Corporativo",
      perfil: "Administrador",
      espaco: CONFIG.ESPACO_PADRAO,
      isSuperAdmin: false
    };
  }

  return {
    id: "USR-001",
    nome: "Gustavo Joaquim",
    email: "gustavo_joaquim@carrefour.com",
    cargo: "RH Corporativo",
    perfil: "Administrador",
    espaco: CONFIG.ESPACO_PADRAO,
    isSuperAdmin: true
  };
}

/**
 * Lê as tarefas da aba "Tarefas" no Google Sheets (opcionalmente filtrando por espaço)
 */
function obterTarefas(ss, espacoFiltro) {
  if (!ss) ss = getSpreadsheet(false);
  var sheet = ss.getSheetByName(CONFIG.SHEET_TAREFAS);
  if (!sheet) return [];

  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  var maxCols = Math.max(sheet.getLastColumn(), 14);
  var range = sheet.getRange(2, 1, lastRow - 1, maxCols);
  var values = range.getValues();
  var tarefas = [];
  var chaveFiltro = espacoFiltro ? normalizarChaveEspaco(espacoFiltro) : "";

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[0] && !row[1]) continue;

    var espacoTarefa = normalizarEspaco(row[13]);
    if (chaveFiltro && normalizarChaveEspaco(espacoTarefa) !== chaveFiltro) {
      continue;
    }

    var dataEntregaFormatada = "";
    if (row[4]) {
      if (row[4] instanceof Date) {
        dataEntregaFormatada = Utilities.formatDate(row[4], "GMT-3", "yyyy-MM-dd");
      } else {
        dataEntregaFormatada = String(row[4]).split("T")[0];
      }
    }

    var alertaDiasVal = null;
    if (row[12] !== undefined && row[12] !== null && String(row[12]).trim() !== "") {
      var numAlerta = Number(row[12]);
      if (!isNaN(numAlerta)) alertaDiasVal = numAlerta;
    }

    var descRaw = String(row[5] || "");
    var descFinal = descRaw;

    tarefas.push({
      id: String(row[0] || ("TSK-" + (i + 1))),
      nome: String(row[1] || ""),
      responsavel: String(row[2] || ""),
      emailResponsavel: String(row[3] || ""),
      dataEntrega: dataEntregaFormatada,
      descricao: descFinal,
      status: String(row[6] || "Pendente"),
      criadoPor: row[7] ? String(row[7]) : "",
      criadoEm: row[8] ? String(row[8]) : "",
      editadoPor: row[9] ? String(row[9]) : "",
      editadoEm: row[10] ? String(row[10]) : "",
      criticidade: String(row[11] || "Média").trim() || "Média",
      alertaDias: alertaDiasVal,
      espaco: espacoTarefa
    });
  }

  return tarefas;
}

/**
 * Localiza a aba de Responsáveis ("Responsaveis" ou "Usuarios")
 */
function obterSheetResponsaveis(ss) {
  if (!ss) ss = getSpreadsheet(false);
  var sheet = ss.getSheetByName(CONFIG.SHEET_USUARIOS);
  if (!sheet) sheet = ss.getSheetByName("Usuarios");
  return sheet;
}

/**
 * Lê os responsáveis da aba "Responsaveis" no Google Sheets (opcionalmente filtrando por espaço)
 */
function obterUsuarios(ss, espacoFiltro) {
  if (!ss) ss = getSpreadsheet(false);
  var sheet = obterSheetResponsaveis(ss);
  if (!sheet) return [];

  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return [];
  }

  var maxCols = Math.max(sheet.getLastColumn(), 7);
  var range = sheet.getRange(2, 1, lastRow - 1, maxCols);
  var values = range.getValues();
  var usuarios = [];
  var chaveFiltro = espacoFiltro ? normalizarChaveEspaco(espacoFiltro) : "";

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var colA = String(row[0] || "").trim();
    var colB = String(row[1] || "").trim();
    var colEmail = String(row[2] || "").trim();

    if (!colA && !colB && !colEmail) continue;

    var id = colB ? (colA || ("USR-" + ("00" + (i + 1)).slice(-3))) : ("USR-" + ("00" + (i + 1)).slice(-3));
    var nome = colB ? colB : colA;
    var espacoUsuario = resolverEspacoUsuario(colEmail, row[6]);

    if (chaveFiltro && normalizarChaveEspaco(espacoUsuario) !== chaveFiltro) {
      continue;
    }

    usuarios.push({
      id: id,
      nome: nome,
      email: colEmail,
      cargo: String(row[3] || "").trim(),
      perfil: String(row[4] || "Colaborador").trim() || "Colaborador",
      ativo: row[5] !== false && String(row[5]).toLowerCase() !== "não",
      espaco: espacoUsuario
    });
  }

  return usuarios;
}

/**
 * Grava uma nova tarefa ou atualiza uma existente na aba "Tarefas" do Google Sheets
 */
function salvarTarefa(dados, emailSolicitante) {
  try {
    var ss = getSpreadsheet(false);
    garantirEstruturaPlanilha(ss);
    var sheet = ss.getSheetByName(CONFIG.SHEET_TAREFAS);
    if (!sheet) throw new Error("Aba de tarefas não encontrada.");

    var emailLogado = "";
    try {
      emailLogado = Session.getActiveUser().getEmail();
    } catch (e) {}
    var adminsFixos = CONFIG.EMAILS_ADMINS;
    var emailReal = emailLogado || String(emailSolicitante || "").trim();
    var isSuperAdmin = isSuperAdminEmail(emailReal);
    var eRealLow = emailReal.toLowerCase();
    var isGerenteConfigurado = !!resolverEspacoGerente(eRealLow);
    var isAdminPorEmail = isSuperAdmin || isGerenteConfigurado ||
                          (emailLogado && adminsFixos.indexOf(emailLogado.toLowerCase()) !== -1) ||
                          (emailSolicitante && adminsFixos.indexOf(String(emailSolicitante).toLowerCase()) !== -1);

    var usuarios = obterUsuarios(ss);
    var solicitante = null;
    for (var u = 0; u < usuarios.length; u++) {
      if (
        (usuarios[u].email && usuarios[u].email.toLowerCase() === String(emailSolicitante || "").toLowerCase()) ||
        (usuarios[u].nome && usuarios[u].nome.toLowerCase() === String(emailSolicitante || "").toLowerCase()) ||
        (emailLogado && usuarios[u].email && usuarios[u].email.toLowerCase() === emailLogado.toLowerCase())
      ) {
        solicitante = usuarios[u];
        break;
      }
    }

    var espacoSolicitante = normalizarEspaco(
      solicitante ? solicitante.espaco : resolverEspacoUsuario(emailReal, "")
    );

    if (isUsuarioApenasLeitura(emailReal, solicitante ? solicitante.nome : "")) {
      return {
        sucesso: false,
        mensagem: "Acesso Negado: Seu perfil possui permissão exclusiva de visualização (somente leitura) e não pode criar ou editar tarefas."
      };
    }

    var dataHoraFormatada = Utilities.formatDate(new Date(), "GMT-3", "dd/MM/yyyy HH:mm:ss");
    var emailAuditoria = emailReal || (solicitante && solicitante.email ? solicitante.email : "desconhecido");

    var isEdicao = !!(dados.id && String(dados.id).trim() !== "");
    var lastRow = sheet.getLastRow();
    var descParam = String(dados.descricao || "").trim();
    var descricaoTratada = descParam;

    if (isEdicao && lastRow > 1) {
      var data = sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), 14)).getValues();
      var rowIndex = -1;
      var tarefaAtual = null;

      for (var i = 0; i < data.length; i++) {
        if (String(data[i][0]) === String(dados.id)) {
          rowIndex = i + 2;
          tarefaAtual = data[i];
          break;
        }
      }

      if (rowIndex === -1) {
        throw new Error("Tarefa não encontrada na planilha.");
      }

      var espacoTarefaAtual = normalizarEspaco(tarefaAtual[13]);
      if (!isSuperAdmin && normalizarChaveEspaco(espacoTarefaAtual) !== normalizarChaveEspaco(espacoSolicitante)) {
        return {
          sucesso: false,
          mensagem: "Acesso Negado: esta tarefa pertence a outro espaço/gerência."
        };
      }

      var responsavelAtual = String(tarefaAtual[2] || "").trim();
      var emailResponsavelAtual = String(tarefaAtual[3] || "").trim().toLowerCase();
      var listaEmailsAtuais = emailResponsavelAtual.split(",").map(function(s) { return s.trim(); });
      var listaNomesAtuais = responsavelAtual.toLowerCase().split(",").map(function(s) { return s.trim(); });

      var podeEditar = isAdminPorEmail;
      if (!podeEditar && solicitante) {
        if (solicitante.perfil === "Administrador") {
          podeEditar = true;
        } else if (
          (solicitante.email && listaEmailsAtuais.indexOf(solicitante.email.toLowerCase()) !== -1) ||
          (solicitante.nome && listaNomesAtuais.indexOf(solicitante.nome.toLowerCase()) !== -1)
        ) {
          podeEditar = true;
        }
      } else if (
        !podeEditar && (
          (emailSolicitante && listaEmailsAtuais.indexOf(String(emailSolicitante).toLowerCase()) !== -1) ||
          (emailLogado && listaEmailsAtuais.indexOf(emailLogado.toLowerCase()) !== -1)
        )
      ) {
        podeEditar = true;
      }

      // O criador da tarefa sempre tem permissão para editá-la
      var criadoPorAtual = String(tarefaAtual[7] || "").trim().toLowerCase();
      if (!podeEditar && criadoPorAtual && (
        (emailLogado && criadoPorAtual === emailLogado.toLowerCase()) ||
        (emailSolicitante && criadoPorAtual === String(emailSolicitante).toLowerCase())
      )) {
        podeEditar = true;
      }

      if (!podeEditar) {
        return {
          sucesso: false,
          mensagem: "Acesso Negado: Apenas o responsável (" + responsavelAtual + "), o criador da tarefa ou Administrador pode editar."
        };
      }

      var criticidadeTratada = String(dados.criticidade || "Média").trim() || "Média";
      var espacoFinalEdicao = (isSuperAdmin && dados.espaco) ? normalizarEspaco(dados.espaco) : espacoTarefaAtual;
      sheet.getRange(rowIndex, 2).setValue(dados.nome);
      sheet.getRange(rowIndex, 3).setValue(dados.responsavel);
      sheet.getRange(rowIndex, 4).setValue(dados.emailResponsavel || "");
      sheet.getRange(rowIndex, 5).setValue(dados.dataEntrega);
      sheet.getRange(rowIndex, 6).setValue(descricaoTratada);
      sheet.getRange(rowIndex, 7).setValue(dados.status || "Pendente");
      sheet.getRange(rowIndex, 10).setValue(emailAuditoria);
      sheet.getRange(rowIndex, 11).setValue(dataHoraFormatada);
      sheet.getRange(rowIndex, 12).setValue(criticidadeTratada);
      if (dados.alertaDias !== undefined && dados.alertaDias !== null && dados.alertaDias !== "") {
        sheet.getRange(rowIndex, 13).setValue(Number(dados.alertaDias));
      } else {
        sheet.getRange(rowIndex, 13).setValue("");
      }
      sheet.getRange(rowIndex, 14).setValue(espacoFinalEdicao);
      atualizarLogSessaoOuRegistrar(ss, {
        idSessaoLog: dados.idSessaoLog,
        email: emailAuditoria,
        nome: solicitante ? solicitante.nome : emailAuditoria,
        perfil: solicitante ? solicitante.perfil : (isAdminPorEmail ? "Administrador" : "Colaborador"),
        acao: "Editou tarefa",
        criouTarefa: null,
        editouTarefa: "Sim",
        excluiuTarefa: null,
        detalhes: "Editou: " + dados.id + " - " + dados.nome
      });
      SpreadsheetApp.flush();

      return {
        sucesso: true,
        mensagem: "Tarefa atualizada na planilha!",
        id: dados.id,
        tarefas: obterTarefas(ss, isSuperAdmin ? "" : espacoSolicitante)
      };
    } else {
      var criticidadeTratada = String(dados.criticidade || "Média").trim() || "Média";
      var novoId = "TSK-" + Utilities.formatDate(new Date(), "GMT-3", "yyMMdd") + "-" + Math.floor(1000 + Math.random() * 9000);
      var espacoNovaTarefa = (isSuperAdmin && dados.espaco) ? normalizarEspaco(dados.espaco) : espacoSolicitante;

      // Garante que todos os e-mails dos responsáveis estejam presentes e sanitizados
      var listaEmailsResp = [];
      if (dados.emailResponsavel) {
        var pedacos = String(dados.emailResponsavel).split(/[,;]+/);
        for (var p = 0; p < pedacos.length; p++) {
          var em = pedacos[p].trim().toLowerCase();
          if (em && listaEmailsResp.indexOf(em) === -1) {
            listaEmailsResp.push(em);
          }
        }
      }

      // Se não vieram todos os e-mails ou vieram incompletos, busca por nome na aba de usuários/responsáveis
      var nomesResp = String(dados.responsavel || "").split(/[,;]+/);
      for (var nr = 0; nr < nomesResp.length; nr++) {
        var nBusca = nomesResp[nr].trim().toLowerCase();
        if (!nBusca) continue;
        for (var u = 0; u < usuarios.length; u++) {
          var usrNome = String(usuarios[u].nome || "").trim().toLowerCase();
          if (usrNome === nBusca || usrNome.indexOf(nBusca) === 0) {
            var usrEmail = String(usuarios[u].email || "").trim().toLowerCase();
            if (usrEmail && listaEmailsResp.indexOf(usrEmail) === -1) {
              listaEmailsResp.push(usrEmail);
            }
          }
        }
      }

      var emailResponsavelFinal = listaEmailsResp.join(", ");

      var alertaDiasNum = (dados.alertaDias !== undefined && dados.alertaDias !== null && dados.alertaDias !== "") ? Number(dados.alertaDias) : "";

      sheet.appendRow([
        novoId,
        dados.nome,
        dados.responsavel,
        emailResponsavelFinal,
        dados.dataEntrega,
        descricaoTratada,
        dados.status || "Pendente",
        emailAuditoria,
        dataHoraFormatada,
        emailAuditoria,
        dataHoraFormatada,
        criticidadeTratada,
        alertaDiasNum,
        espacoNovaTarefa
      ]);
      atualizarLogSessaoOuRegistrar(ss, {
        idSessaoLog: dados.idSessaoLog,
        email: emailAuditoria,
        nome: solicitante ? solicitante.nome : emailAuditoria,
        perfil: solicitante ? solicitante.perfil : (isAdminPorEmail ? "Administrador" : "Colaborador"),
        acao: "Criou tarefa",
        criouTarefa: "Sim",
        editouTarefa: null,
        excluiuTarefa: null,
        detalhes: "Criou: " + novoId + " - " + dados.nome
      });
      SpreadsheetApp.flush();

      // Envia notificação por E-mail e Google Chat para todos os responsáveis selecionados
      enfileirarOuEnviarNotificacaoChat(ss, {
        id: novoId,
        nome: dados.nome,
        responsavel: dados.responsavel,
        emailResponsavel: emailResponsavelFinal,
        dataEntrega: dados.dataEntrega,
        descricao: descricaoTratada,
        status: dados.status || "Pendente",
        criticidade: criticidadeTratada,
        alertaDias: alertaDiasNum !== "" ? alertaDiasNum : null,
        espaco: espacoNovaTarefa,
        criadoPor: emailAuditoria,
        criadoEm: dataHoraFormatada
      });

      return {
        sucesso: true,
        mensagem: "Tarefa salva na planilha com sucesso!",
        id: novoId,
        tarefas: obterTarefas(ss, isSuperAdmin ? "" : espacoSolicitante)
      };
    }
  } catch (erro) {
    return {
      sucesso: false,
      mensagem: "Erro ao gravar na planilha: " + erro.message
    };
  }
}

/**
 * Alterna rapidamente o status da tarefa entre "Concluída" e "Pendente" com 1 clique,
 * mantendo as mesmas regras de segurança e auditoria da edição completa.
 */
function alternarConclusaoTarefa(id, emailSolicitante, idSessaoLog) {
  try {
    var ss = getSpreadsheet(false);
    garantirEstruturaPlanilha(ss);
    var sheet = ss.getSheetByName(CONFIG.SHEET_TAREFAS);
    if (!sheet) throw new Error("Aba de tarefas não encontrada.");

    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) throw new Error("Tarefa não encontrada.");

    var data = sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), 14)).getValues();
    var rowIndex = -1;
    var tarefaAtual = null;

    for (var i = 0; i < data.length; i++) {
      if (String(data[i][0]) === String(id)) {
        rowIndex = i + 2;
        tarefaAtual = data[i];
        break;
      }
    }

    if (rowIndex === -1) throw new Error("Tarefa não encontrada na planilha.");

    var emailLogado = "";
    try { emailLogado = Session.getActiveUser().getEmail(); } catch (e) {}
    var adminsFixos = CONFIG.EMAILS_ADMINS;
    var emailReal = emailLogado || String(emailSolicitante || "").trim();
    var isSuperAdmin = isSuperAdminEmail(emailReal);
    var eRealLow = emailReal.toLowerCase();
    var isGerenteConfigurado = !!resolverEspacoGerente(eRealLow);
    var isAdminPorEmail = isSuperAdmin || isGerenteConfigurado ||
                          (emailLogado && adminsFixos.indexOf(emailLogado.toLowerCase()) !== -1) ||
                          (emailSolicitante && adminsFixos.indexOf(String(emailSolicitante).toLowerCase()) !== -1);

    var usuarios = obterUsuarios(ss);
    var solicitante = null;
    for (var u = 0; u < usuarios.length; u++) {
      if (
        (usuarios[u].email && usuarios[u].email.toLowerCase() === String(emailSolicitante || "").toLowerCase()) ||
        (usuarios[u].nome && usuarios[u].nome.toLowerCase() === String(emailSolicitante || "").toLowerCase()) ||
        (emailLogado && usuarios[u].email && usuarios[u].email.toLowerCase() === emailLogado.toLowerCase())
      ) {
        solicitante = usuarios[u];
        break;
      }
    }

    var espacoSolicitante = normalizarEspaco(
      solicitante ? solicitante.espaco : resolverEspacoUsuario(emailReal, "")
    );
    var espacoTarefaAtual = normalizarEspaco(tarefaAtual[13]);
    if (!isSuperAdmin && normalizarChaveEspaco(espacoTarefaAtual) !== normalizarChaveEspaco(espacoSolicitante)) {
      return {
        sucesso: false,
        mensagem: "Acesso Negado: esta tarefa pertence a outro espaço/gerência."
      };
    }

    if (isUsuarioApenasLeitura(emailReal, solicitante ? solicitante.nome : "")) {
      return {
        sucesso: false,
        mensagem: "Acesso Negado: Seu perfil possui permissão exclusiva de visualização (somente leitura) e não pode alterar o status das tarefas."
      };
    }

    var responsavelAtual = String(tarefaAtual[2] || "").trim();
    var emailResponsavelAtual = String(tarefaAtual[3] || "").trim().toLowerCase();
    var listaEmailsAtuais = emailResponsavelAtual.split(",").map(function(s) { return s.trim(); });
    var listaNomesAtuais = responsavelAtual.toLowerCase().split(",").map(function(s) { return s.trim(); });

    var podeAlterar = isAdminPorEmail;
    if (!podeAlterar && solicitante) {
      if (solicitante.perfil === "Administrador") {
        podeAlterar = true;
      } else if (
        (solicitante.email && listaEmailsAtuais.indexOf(solicitante.email.toLowerCase()) !== -1) ||
        (solicitante.nome && listaNomesAtuais.indexOf(solicitante.nome.toLowerCase()) !== -1)
      ) {
        podeAlterar = true;
      }
    } else if (
      !podeAlterar && (
        (emailSolicitante && listaEmailsAtuais.indexOf(String(emailSolicitante).toLowerCase()) !== -1) ||
        (emailLogado && listaEmailsAtuais.indexOf(emailLogado.toLowerCase()) !== -1)
      )
    ) {
      podeAlterar = true;
    }

    var criadoPorAlt = String(tarefaAtual[7] || "").trim().toLowerCase();
    if (!podeAlterar && criadoPorAlt && (
      (emailLogado && criadoPorAlt === emailLogado.toLowerCase()) ||
      (emailSolicitante && criadoPorAlt === String(emailSolicitante).toLowerCase())
    )) {
      podeAlterar = true;
    }

    if (!podeAlterar) {
      return {
        sucesso: false,
        mensagem: "Acesso Negado: Apenas " + responsavelAtual + " ou Administrador pode alterar o status desta tarefa."
      };
    }

    var statusAtual = String(tarefaAtual[6] || "Pendente").trim();
    var novoStatus = statusAtual === "Concluída" ? "Pendente" : "Concluída";
    var dataHoraFormatada = Utilities.formatDate(new Date(), "GMT-3", "dd/MM/yyyy HH:mm:ss");
    var emailAuditoria = emailReal || (solicitante && solicitante.email ? solicitante.email : "desconhecido");

    sheet.getRange(rowIndex, 7).setValue(novoStatus);
    sheet.getRange(rowIndex, 10).setValue(emailAuditoria);
    sheet.getRange(rowIndex, 11).setValue(dataHoraFormatada);

    atualizarLogSessaoOuRegistrar(ss, {
      idSessaoLog: idSessaoLog,
      email: emailAuditoria,
      nome: solicitante ? solicitante.nome : emailAuditoria,
      perfil: solicitante ? solicitante.perfil : (isAdminPorEmail ? "Administrador" : "Colaborador"),
      acao: novoStatus === "Concluída" ? "Concluiu tarefa" : "Reabriu tarefa",
      criouTarefa: null,
      editouTarefa: "Sim",
      excluiuTarefa: null,
      detalhes: (novoStatus === "Concluída" ? "Concluiu" : "Reabriu") + ": " + id + " - " + String(tarefaAtual[1] || "")
    });
    SpreadsheetApp.flush();

    return {
      sucesso: true,
      mensagem: novoStatus === "Concluída" ? "Tarefa concluída com sucesso!" : "Tarefa reaberta como pendente!",
      novoStatus: novoStatus,
      id: id,
      tarefas: obterTarefas(ss, isSuperAdmin ? "" : espacoSolicitante)
    };
  } catch (erro) {
    return {
      sucesso: false,
      mensagem: "Erro ao atualizar status: " + erro.message
    };
  }
}

/**
 * Exclui uma tarefa da aba "Tarefas" do Google Sheets
 */
function excluirTarefa(id, emailSolicitante, idSessaoLog) {
  try {
    var ss = getSpreadsheet(false);
    var sheet = ss.getSheetByName(CONFIG.SHEET_TAREFAS);
    if (!sheet) throw new Error("Aba de tarefas não encontrada.");

    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) throw new Error("Nenhuma tarefa para excluir.");

    var data = sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), 14)).getValues();
    var rowIndex = -1;
    var tarefaAtual = null;

    for (var i = 0; i < data.length; i++) {
      if (String(data[i][0]) === String(id)) {
        rowIndex = i + 2;
        tarefaAtual = data[i];
        break;
      }
    }

    if (rowIndex === -1) {
      throw new Error("Tarefa não encontrada na planilha.");
    }

    var emailLogado = "";
    try {
      emailLogado = Session.getActiveUser().getEmail();
    } catch (e) {}
    var adminsFixos = CONFIG.EMAILS_ADMINS;
    var emailRealExclusao = emailLogado || String(emailSolicitante || "").trim();
    var isSuperAdmin = isSuperAdminEmail(emailRealExclusao);
    var eRealLow = emailRealExclusao.toLowerCase();
    var isGerenteConfigurado = !!resolverEspacoGerente(eRealLow);
    var isAdminPorEmail = isSuperAdmin || isGerenteConfigurado ||
                          (emailLogado && adminsFixos.indexOf(emailLogado.toLowerCase()) !== -1) ||
                          (emailSolicitante && adminsFixos.indexOf(String(emailSolicitante).toLowerCase()) !== -1);

    var usuarios = obterUsuarios(ss);
    var solicitante = null;
    for (var u = 0; u < usuarios.length; u++) {
      if (
        (usuarios[u].email && usuarios[u].email.toLowerCase() === String(emailSolicitante || "").toLowerCase()) ||
        (usuarios[u].nome && usuarios[u].nome.toLowerCase() === String(emailSolicitante || "").toLowerCase()) ||
        (emailLogado && usuarios[u].email && usuarios[u].email.toLowerCase() === emailLogado.toLowerCase())
      ) {
        solicitante = usuarios[u];
        break;
      }
    }

    var espacoSolicitante = normalizarEspaco(
      solicitante ? solicitante.espaco : resolverEspacoUsuario(emailRealExclusao, "")
    );
    var espacoTarefaAtual = normalizarEspaco(tarefaAtual[13]);
    if (!isSuperAdmin && normalizarChaveEspaco(espacoTarefaAtual) !== normalizarChaveEspaco(espacoSolicitante)) {
      return {
        sucesso: false,
        mensagem: "Acesso Negado: esta tarefa pertence a outro espaço/gerência."
      };
    }

    if (isUsuarioApenasLeitura(emailRealExclusao, solicitante ? solicitante.nome : "")) {
      return {
        sucesso: false,
        mensagem: "Acesso Negado: Seu perfil possui permissão exclusiva de visualização (somente leitura) e não pode excluir tarefas."
      };
    }

    var responsavelAtual = String(tarefaAtual[2] || "").trim();
    var emailResponsavelAtual = String(tarefaAtual[3] || "").trim().toLowerCase();
    var listaEmailsAtuais = emailResponsavelAtual.split(",").map(function(s) { return s.trim(); });
    var listaNomesAtuais = responsavelAtual.toLowerCase().split(",").map(function(s) { return s.trim(); });

    var podeExcluir = isAdminPorEmail;
    if (!podeExcluir && solicitante) {
      if (
        solicitante.perfil === "Administrador" ||
        (solicitante.email && listaEmailsAtuais.indexOf(solicitante.email.toLowerCase()) !== -1) ||
        (solicitante.nome && listaNomesAtuais.indexOf(solicitante.nome.toLowerCase()) !== -1)
      ) {
        podeExcluir = true;
      }
    } else if (
      !podeExcluir && (
        (emailSolicitante && listaEmailsAtuais.indexOf(String(emailSolicitante).toLowerCase()) !== -1) ||
        (emailLogado && listaEmailsAtuais.indexOf(emailLogado.toLowerCase()) !== -1)
      )
    ) {
      podeExcluir = true;
    }

    // O criador da tarefa sempre tem permissão para excluí-la
    var criadoPorAtualExc = String(tarefaAtual[7] || "").trim().toLowerCase();
    if (!podeExcluir && criadoPorAtualExc && (
      (emailLogado && criadoPorAtualExc === emailLogado.toLowerCase()) ||
      (emailSolicitante && criadoPorAtualExc === String(emailSolicitante).toLowerCase())
    )) {
      podeExcluir = true;
    }

    if (!podeExcluir) {
      return {
        sucesso: false,
        mensagem: "Acesso Negado: Apenas o responsável (" + responsavelAtual + "), o criador da tarefa ou Administrador pode excluir."
      };
    }

    var nomeTarefaExcluida = String(tarefaAtual[1] || "");
    var emailAuditoriaExclusao = emailLogado || String(emailSolicitante || "").trim() || "desconhecido";
    sheet.deleteRow(rowIndex);
    atualizarLogSessaoOuRegistrar(ss, {
      idSessaoLog: idSessaoLog,
      email: emailAuditoriaExclusao,
      nome: solicitante ? solicitante.nome : emailAuditoriaExclusao,
      perfil: solicitante ? solicitante.perfil : (isAdminPorEmail ? "Administrador" : "Colaborador"),
      acao: "Excluiu tarefa",
      criouTarefa: null,
      editouTarefa: null,
      excluiuTarefa: "Sim",
      detalhes: "Excluiu: " + id + " - " + nomeTarefaExcluida
    });
    SpreadsheetApp.flush();

    return {
      sucesso: true,
      mensagem: "Tarefa excluída da planilha!",
      tarefas: obterTarefas(ss, isSuperAdmin ? "" : espacoSolicitante)
    };
  } catch (erro) {
    return {
      sucesso: false,
      mensagem: "Erro ao excluir da planilha: " + erro.message
    };
  }
}

/**
 * Grava ou atualiza um responsável na aba "Responsaveis" do Google Sheets
 */
function salvarUsuario(dados, emailSolicitante) {
  try {
    var ss = getSpreadsheet(false);
    garantirEstruturaPlanilha(ss);
    var sheet = obterSheetResponsaveis(ss);
    if (!sheet) throw new Error("Aba de responsáveis não encontrada.");

    var emailLogado = "";
    try { emailLogado = Session.getActiveUser().getEmail(); } catch (e) {}
    var emailReal = emailLogado || String(emailSolicitante || "").trim();
    var usuariosExistentes = obterUsuarios(ss);
    var usuarioLogado = detectarUsuarioLogado(usuariosExistentes);
    var isSuperAdmin = isSuperAdminEmail(emailReal);
    var isCallerAdmin = isSuperAdmin || usuarioLogado.perfil === "Administrador";

    if (!isCallerAdmin) {
      return {
        sucesso: false,
        mensagem: "Acesso Negado: apenas administradores podem gerenciar responsáveis."
      };
    }

    var espacoCaller = normalizarEspaco(usuarioLogado.espaco);
    var espacoFinal = isSuperAdmin
      ? normalizarEspaco(dados.espaco || espacoCaller)
      : espacoCaller;

    var isEdicao = !!((dados.id && String(dados.id).trim() !== "") || (dados.emailOriginal && String(dados.emailOriginal).trim() !== ""));
    var lastRow = sheet.getLastRow();

    if (isEdicao && lastRow > 1) {
      var data = sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), 7)).getValues();
      var rowIndex = -1;
      var emailBusca = String(dados.emailOriginal || dados.email || "").trim().toLowerCase();
      var idBusca = String(dados.id || "").trim();

      // 1. Busca prioritária por E-mail original para evitar colisões
      if (emailBusca) {
        for (var i = 0; i < data.length; i++) {
          if (String(data[i][2] || "").trim().toLowerCase() === emailBusca) {
            rowIndex = i + 2;
            break;
          }
        }
      }
      // 2. Fallback para ID
      if (rowIndex === -1 && idBusca) {
        for (var i = 0; i < data.length; i++) {
          var idLinha = String(data[i][0] || ("USR-" + ("00" + (i + 1)).slice(-3)));
          if (idLinha === idBusca) {
            rowIndex = i + 2;
            break;
          }
        }
      }

      if (rowIndex === -1) throw new Error("Responsável não encontrado na planilha.");

      var espacoAlvoAtual = resolverEspacoUsuario(data[rowIndex - 2][2], data[rowIndex - 2][6]);
      if (!isSuperAdmin && normalizarChaveEspaco(espacoAlvoAtual) !== normalizarChaveEspaco(espacoCaller)) {
        return {
          sucesso: false,
          mensagem: "Acesso Negado: você só pode editar responsáveis do seu próprio espaço."
        };
      }

      sheet.getRange(rowIndex, 1).setValue(dados.id || ("USR-" + ("00" + (rowIndex - 1)).slice(-3)));
      sheet.getRange(rowIndex, 2).setValue(dados.nome);
      sheet.getRange(rowIndex, 3).setValue(dados.email || "");
      sheet.getRange(rowIndex, 4).setValue(dados.cargo || "RH Corporativo");
      sheet.getRange(rowIndex, 5).setValue(dados.perfil || "Colaborador");
      sheet.getRange(rowIndex, 6).setValue("Sim");
      sheet.getRange(rowIndex, 7).setValue(espacoFinal);
      SpreadsheetApp.flush();

      var todosAtribuiveisEd = montarListaUsuariosAtribuiveis(obterUsuarios(ss), usuarioLogado, espacoCaller);
      return {
        sucesso: true,
        mensagem: "Responsável atualizado na planilha!",
        usuarios: isSuperAdmin ? obterUsuarios(ss) : obterUsuarios(ss, espacoCaller),
        usuariosAtribuiveis: todosAtribuiveisEd
      };
    } else {
      var novoId = "USR-" + ("00" + (lastRow)).slice(-3);
      sheet.appendRow([
        novoId,
        dados.nome,
        dados.email || "",
        dados.cargo || "RH Corporativo",
        dados.perfil || "Colaborador",
        "Sim",
        espacoFinal
      ]);
      SpreadsheetApp.flush();

      var todosAtribuiveisNov = montarListaUsuariosAtribuiveis(obterUsuarios(ss), usuarioLogado, espacoCaller);
      return {
        sucesso: true,
        mensagem: "Responsável salvo na planilha!",
        id: novoId,
        usuarios: isSuperAdmin ? obterUsuarios(ss) : obterUsuarios(ss, espacoCaller),
        usuariosAtribuiveis: todosAtribuiveisNov
      };
    }
  } catch (e) {
    return {
      sucesso: false,
      mensagem: "Erro ao salvar responsável na planilha: " + e.message
    };
  }
}

/**
 * Exclui um responsável da aba "Responsaveis" do Google Sheets
 * Busca com precisão cirúrgica por E-mail (identificador corporativo único)
 * ou por ID + Nome, garantindo que nunca exclua o colaborador errado!
 */
function excluirUsuario(id, email, nome, emailSolicitante) {
  try {
    var ss = getSpreadsheet(false);
    var sheet = obterSheetResponsaveis(ss);
    if (!sheet) throw new Error("Aba de responsáveis não encontrada.");

    var emailLogado = "";
    try { emailLogado = Session.getActiveUser().getEmail(); } catch (e) {}
    var emailReal = emailLogado || String(emailSolicitante || "").trim();
    var usuariosExistentes = obterUsuarios(ss);
    var usuarioLogado = detectarUsuarioLogado(usuariosExistentes);
    var isSuperAdmin = isSuperAdminEmail(emailReal);
    var isCallerAdmin = isSuperAdmin || usuarioLogado.perfil === "Administrador";

    if (!isCallerAdmin) {
      return {
        sucesso: false,
        mensagem: "Acesso Negado: apenas administradores podem remover responsáveis."
      };
    }
    var espacoCaller = normalizarEspaco(usuarioLogado.espaco);

    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) throw new Error("Nenhum responsável para excluir.");

    var data = sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), 7)).getValues();
    var rowIndex = -1;
    var emailBusca = String(email || "").trim().toLowerCase();
    var idBusca = String(id || "").trim();
    var nomeBusca = String(nome || "").trim().toLowerCase();

    // 1. Prioridade Máxima: busca por E-mail exato
    if (emailBusca) {
      for (var i = 0; i < data.length; i++) {
        var emailLinha = String(data[i][2] || "").trim().toLowerCase();
        if (emailLinha === emailBusca) {
          rowIndex = i + 2;
          break;
        }
      }
    }

    // 2. Segunda prioridade: busca combinada por ID e Nome
    if (rowIndex === -1 && idBusca && nomeBusca) {
      for (var i = 0; i < data.length; i++) {
        var idLinha = String(data[i][0] || ("USR-" + ("00" + (i + 1)).slice(-3)));
        var nomeLinha = String(data[i][1] || "").trim().toLowerCase();
        if (idLinha === idBusca && nomeLinha === nomeBusca) {
          rowIndex = i + 2;
          break;
        }
      }
    }

    // 3. Terceira prioridade: busca por ID exato
    if (rowIndex === -1 && idBusca) {
      for (var i = 0; i < data.length; i++) {
        var idLinha = String(data[i][0] || ("USR-" + ("00" + (i + 1)).slice(-3)));
        if (idLinha === idBusca) {
          rowIndex = i + 2;
          break;
        }
      }
    }

    // 4. Quarta prioridade: busca por Nome exato
    if (rowIndex === -1 && nomeBusca) {
      for (var i = 0; i < data.length; i++) {
        var nomeLinha = String(data[i][1] || "").trim().toLowerCase();
        if (nomeLinha === nomeBusca) {
          rowIndex = i + 2;
          break;
        }
      }
    }

    if (rowIndex === -1) throw new Error("Responsável não encontrado na planilha.");

    var espacoAlvoAtual = resolverEspacoUsuario(data[rowIndex - 2][2], data[rowIndex - 2][6]);
    if (!isSuperAdmin && normalizarChaveEspaco(espacoAlvoAtual) !== normalizarChaveEspaco(espacoCaller)) {
      return {
        sucesso: false,
        mensagem: "Acesso Negado: você só pode remover responsáveis do seu próprio espaço."
      };
    }

    // Proteção de integridade: se o usuário a ser excluído não for o Kleber, bloqueia exclusão acidental da linha do Kleber
    var emailExcluido = String(data[rowIndex - 2][2] || "").trim().toLowerCase();
    if (emailBusca && emailBusca !== "kleber_de_souza_lucena@carrefour.com" && emailExcluido === "kleber_de_souza_lucena@carrefour.com") {
      throw new Error("Ação cancelada por segurança: tentativa de exclusão do Kleber ao invés do usuário selecionado (" + emailBusca + ").");
    }

    sheet.deleteRow(rowIndex);
    SpreadsheetApp.flush();

    var todosAtribuiveisExc = montarListaUsuariosAtribuiveis(obterUsuarios(ss), usuarioLogado, espacoCaller);
    return {
      sucesso: true,
      mensagem: "Responsável removido da planilha com sucesso!",
      usuarios: isSuperAdmin ? obterUsuarios(ss) : obterUsuarios(ss, espacoCaller),
      usuariosAtribuiveis: todosAtribuiveisExc
    };
  } catch (e) {
    return {
      sucesso: false,
      mensagem: "Erro ao remover responsável: " + e.message
    };
  }
}

/**
 * Garante que a planilha possui as abas "Tarefas" e "Responsaveis"
 */
function garantirEstruturaPlanilha(ss) {
  var sheetTarefas = ss.getSheetByName(CONFIG.SHEET_TAREFAS);
  var cabecalhoTarefas = [
    "ID",
    "Nome do Projeto / Atividade",
    "Responsável",
    "Email Responsável",
    "Data de Entrega",
    "Descrição",
    "Status",
    "Criado Por (E-mail)",
    "Data/Hora Criação",
    "Editado Por (E-mail)",
    "Data/Hora Edição",
    "Criticidade",
    "Alerta Prévio (Dias)",
    "Espaço / Gerência"
  ];
  if (!sheetTarefas) {
    sheetTarefas = ss.insertSheet(CONFIG.SHEET_TAREFAS);
    sheetTarefas.appendRow(cabecalhoTarefas);
    formatarCabecalho(sheetTarefas);
  } else {
    if (sheetTarefas.getLastColumn() < cabecalhoTarefas.length) {
      sheetTarefas.getRange(1, 1, 1, cabecalhoTarefas.length).setValues([cabecalhoTarefas]);
      formatarCabecalho(sheetTarefas);
    }
  }

  var cabecalhoUsuarios = [
    "ID",
    "Nome Completo",
    "E-mail Corporativo",
    "Cargo / Área RH",
    "Perfil de Acesso",
    "Ativo",
    "Espaço / Gerência"
  ];
  var sheetUsuarios = obterSheetResponsaveis(ss);
  if (!sheetUsuarios) {
    sheetUsuarios = ss.insertSheet(CONFIG.SHEET_USUARIOS);
    sheetUsuarios.appendRow(cabecalhoUsuarios);
    formatarCabecalho(sheetUsuarios);
  } else if (sheetUsuarios.getLastRow() === 0) {
    sheetUsuarios.appendRow(cabecalhoUsuarios);
    formatarCabecalho(sheetUsuarios);
  } else if (sheetUsuarios.getLastColumn() < cabecalhoUsuarios.length) {
    sheetUsuarios.getRange(1, 1, 1, cabecalhoUsuarios.length).setValues([cabecalhoUsuarios]);
    formatarCabecalho(sheetUsuarios);
  }

  var sheetLogs = ss.getSheetByName(CONFIG.SHEET_LOGS);
  if (!sheetLogs) {
    sheetLogs = ss.insertSheet(CONFIG.SHEET_LOGS);
    sheetLogs.appendRow([
      "ID Sessão",
      "E-mail Logado",
      "Nome",
      "Perfil",
      "Data/Hora Acesso",
      "Criou Tarefa?",
      "Editou Tarefa?",
      "Excluiu Tarefa?",
      "Última Ação / Detalhes",
      "Data/Hora Última Ação"
    ]);
    formatarCabecalho(sheetLogs);
  }
}

/**
 * Registra o acesso inicial ao site na aba "LogsAcesso"
 */
function registrarLogAcesso(ss, info) {
  try {
    if (!ss) ss = getSpreadsheet(false);
    var sheetLogs = ss.getSheetByName(CONFIG.SHEET_LOGS);
    if (!sheetLogs) return "";

    var agora = Utilities.formatDate(new Date(), "GMT-3", "dd/MM/yyyy HH:mm:ss");
    var idSessao = "LOG-" + Utilities.formatDate(new Date(), "GMT-3", "yyMMddHHmmss") + "-" + Math.floor(100 + Math.random() * 899);
    var u = info.usuario || {};
    var emailReal = "";
    try { emailReal = Session.getActiveUser().getEmail(); } catch (e) {}
    var emailGravar = emailReal || u.email || "desconhecido";

    sheetLogs.appendRow([
      idSessao,
      emailGravar,
      u.nome || emailGravar,
      u.perfil || "Colaborador",
      agora,
      info.criouTarefa || "Não",
      info.editouTarefa || "Não",
      info.excluiuTarefa || "Não",
      info.detalhes || "Acesso ao site",
      agora
    ]);
    return idSessao;
  } catch (e) {
    return "";
  }
}

/**
 * Atualiza a linha da sessão atual na aba "LogsAcesso" quando o usuário cria, edita ou exclui tarefa
 */
function atualizarLogSessaoOuRegistrar(ss, dadosLog) {
  try {
    if (!ss) ss = getSpreadsheet(false);
    var sheetLogs = ss.getSheetByName(CONFIG.SHEET_LOGS);
    if (!sheetLogs) return;

    var agora = Utilities.formatDate(new Date(), "GMT-3", "dd/MM/yyyy HH:mm:ss");
    var lastRow = sheetLogs.getLastRow();

    if (dadosLog.idSessaoLog && lastRow > 1) {
      var ids = sheetLogs.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = ids.length - 1; i >= 0; i--) {
        if (String(ids[i][0]) === String(dadosLog.idSessaoLog)) {
          var rowIdx = i + 2;
          if (dadosLog.criouTarefa === "Sim") sheetLogs.getRange(rowIdx, 6).setValue("Sim");
          if (dadosLog.editouTarefa === "Sim") sheetLogs.getRange(rowIdx, 7).setValue("Sim");
          if (dadosLog.excluiuTarefa === "Sim") sheetLogs.getRange(rowIdx, 8).setValue("Sim");
          var detalheAnterior = String(sheetLogs.getRange(rowIdx, 9).getValue() || "");
          var novoDetalhe = detalheAnterior && detalheAnterior !== "Abriu o painel de tarefas"
            ? (detalheAnterior + " | " + dadosLog.detalhes)
            : dadosLog.detalhes;
          sheetLogs.getRange(rowIdx, 9).setValue(novoDetalhe);
          sheetLogs.getRange(rowIdx, 10).setValue(agora);
          return;
        }
      }
    }

    // Caso não tenha idSessaoLog localizado, cria uma nova linha de log
    var novoId = "LOG-" + Utilities.formatDate(new Date(), "GMT-3", "yyMMddHHmmss") + "-" + Math.floor(100 + Math.random() * 899);
    sheetLogs.appendRow([
      novoId,
      dadosLog.email || "desconhecido",
      dadosLog.nome || dadosLog.email || "desconhecido",
      dadosLog.perfil || "Colaborador",
      agora,
      dadosLog.criouTarefa || "Não",
      dadosLog.editouTarefa || "Não",
      dadosLog.excluiuTarefa || "Não",
      dadosLog.detalhes || dadosLog.acao || "",
      agora
    ]);
  } catch (e) {}
}

/**
 * Retorna os logs de acesso (restrito exclusivamente ao e-mail gustavo_joaquim@carrefour.com)
 * Pronto para quando a visão de logs for criada no site!
 */
function obterLogsAcesso() {
  try {
    var emailLogado = "";
    try { emailLogado = Session.getActiveUser().getEmail(); } catch (e) {}

    var superAdmins = CONFIG.EMAILS_ADMINS;

    if (!emailLogado || superAdmins.indexOf(emailLogado.toLowerCase()) === -1) {
      return {
        sucesso: false,
        mensagem: "Acesso restrito."
      };
    }

    var ss = getSpreadsheet(false);
    var sheet = ss.getSheetByName(CONFIG.SHEET_LOGS);
    if (!sheet || sheet.getLastRow() <= 1) {
      return { sucesso: true, logs: [] };
    }

    var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
    var logs = [];
    for (var i = data.length - 1; i >= 0; i--) {
      var r = data[i];
      logs.push({
        idSessao: String(r[0] || ""),
        email: String(r[1] || ""),
        nome: String(r[2] || ""),
        perfil: String(r[3] || ""),
        dataHoraAcesso: String(r[4] || ""),
        criouTarefa: String(r[5] || "Não"),
        editouTarefa: String(r[6] || "Não"),
        excluiuTarefa: String(r[7] || "Não"),
        detalhes: String(r[8] || ""),
        dataHoraUltimaAcao: String(r[9] || "")
      });
    }

    return { sucesso: true, logs: logs };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

/**
 * Obtém as regras de prazo (dias para amarelo/atenção e vermelho/atrasado) por espaço
 */
function obterRegrasPrazo(espaco) {
  var props = PropertiesService.getScriptProperties();
  var keyMax = obterChavePropriedadeEspaco("REGRA_DIAS_ATENCAO_MAX", espaco);
  var keyMin = obterChavePropriedadeEspaco("REGRA_DIAS_ATENCAO_MIN", espaco);
  var rawMax = props.getProperty(keyMax);
  var rawMin = props.getProperty(keyMin);
  if (rawMax === null) rawMax = props.getProperty("REGRA_DIAS_ATENCAO_MAX");
  if (rawMin === null) rawMin = props.getProperty("REGRA_DIAS_ATENCAO_MIN");

  var diasAtencaoMax = parseInt(rawMax, 10);
  var diasAtencaoMin = parseInt(rawMin, 10);
  if (isNaN(diasAtencaoMax) || diasAtencaoMax < 0) diasAtencaoMax = 2;
  if (isNaN(diasAtencaoMin)) diasAtencaoMin = 0;

  return {
    diasAtencaoMin: diasAtencaoMin,
    diasAtencaoMax: diasAtencaoMax
  };
}

/**
 * Salva as regras de dias (Verde, Amarelo e Vermelho) por espaço — apenas Admin
 */
function salvarRegrasPrazo(novasRegras, emailSolicitante, espacoParam) {
  try {
    var ss = getSpreadsheet(false);
    var usuarios = obterUsuarios(ss);
    var usuarioLogado = detectarUsuarioLogado(usuarios);
    var emailLogado = usuarioLogado.email || "";
    var emailReal = emailLogado || String(emailSolicitante || "").trim();
    var isSuperAdmin = isSuperAdminEmail(emailReal);
    var isAdmin = isSuperAdmin || usuarioLogado.perfil === "Administrador";

    if (!isAdmin) {
      return {
        sucesso: false,
        mensagem: "Apenas perfis com visão Todos podem alterar as regras de prazo."
      };
    }

    var espacoAlvo = (isSuperAdmin && espacoParam)
      ? normalizarEspaco(espacoParam)
      : normalizarEspaco(usuarioLogado.espaco);

    var minVal = parseInt(novasRegras.diasAtencaoMin, 10);
    var maxVal = parseInt(novasRegras.diasAtencaoMax, 10);
    if (isNaN(minVal)) minVal = 0;
    if (isNaN(maxVal) || maxVal < minVal) maxVal = Math.max(minVal, 2);

    var props = PropertiesService.getScriptProperties();
    props.setProperty(obterChavePropriedadeEspaco("REGRA_DIAS_ATENCAO_MIN", espacoAlvo), String(minVal));
    props.setProperty(obterChavePropriedadeEspaco("REGRA_DIAS_ATENCAO_MAX", espacoAlvo), String(maxVal));

    return {
      sucesso: true,
      regrasPrazo: obterRegrasPrazo(espacoAlvo),
      mensagem: "Regra de prazos atualizada com sucesso!"
    };
  } catch (e) {
    return {
      sucesso: false,
      mensagem: "Erro ao salvar regra de prazo: " + e.message
    };
  }
}

/**
 * Limpa completamente as tarefas de teste e a base de logs de acesso,
 * mantendo apenas as linhas de cabeçalho na planilha.
 * Execute esta função diretamente pelo menu do Apps Script (Run) para iniciar a produção!
 */
function limparBaseLogsETarefas() {
  var ss = getSpreadsheet(false);

  // 1. Limpa a aba de Tarefas (mantendo apenas a linha 1 do cabeçalho)
  var sheetTarefas = ss.getSheetByName(CONFIG.SHEET_TAREFAS);
  if (sheetTarefas && sheetTarefas.getLastRow() > 1) {
    sheetTarefas.deleteRows(2, sheetTarefas.getLastRow() - 1);
    Logger.log("Aba 'Tarefas' limpa com sucesso!");
  }

  // 2. Limpa a aba de Logs de Acesso (mantendo apenas a linha 1 do cabeçalho)
  var sheetLogs = ss.getSheetByName(CONFIG.SHEET_LOGS);
  if (sheetLogs && sheetLogs.getLastRow() > 1) {
    sheetLogs.deleteRows(2, sheetLogs.getLastRow() - 1);
    Logger.log("Aba 'LogsAcesso' limpa com sucesso!");
  }

  // 3. Limpa a aba FilaChat (se existir)
  var sheetFila = ss.getSheetByName("FilaChat");
  if (sheetFila && sheetFila.getLastRow() > 1) {
    sheetFila.deleteRows(2, sheetFila.getLastRow() - 1);
    Logger.log("Aba 'FilaChat' limpa com sucesso!");
  }

  Logger.log("==================================================");
  Logger.log("BASE LIMPA COM SUCESSO PARA O INÍCIO DE PRODUÇÃO!");
  Logger.log("==================================================");
  return "Bases de Tarefas e Logs limpas com sucesso!";
}

/**
 * Mantido por compatibilidade, mas desativado:
 * Os responsáveis e e-mails são gerenciados exclusivamente pelos dados
 * já preenchidos na aba "Responsaveis" da planilha, sem recriar ou sobrescrever via código.
 */
function sincronizarAcessosCorporativos(sheet) {
  // Desativado: preserva estritamente os dados manuais da aba
  return;
}

/**
 * Remove tarefas fakes (@rhbanco.com.br ou TSK-101..TSK-110 antigas)
 * e garante as 3 tasks de simulação (1 para cada usuário comum) se a planilha ficar vazia
 */
function sincronizarTarefasSimulacao(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    popularTarefasSimulacao(sheet);
    return;
  }

  var idsFakesAntigos = ["TSK-101", "TSK-102", "TSK-103", "TSK-104", "TSK-105", "TSK-106", "TSK-107", "TSK-108", "TSK-109", "TSK-110"];
  var data = sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), 4)).getValues();
  var deletouAlguma = false;

  for (var r = data.length - 1; r >= 0; r--) {
    var idTask = String(data[r][0] || "").trim();
    var emailResp = String(data[r][3] || "").toLowerCase();
    if (emailResp.indexOf("@rhbanco.com.br") !== -1 || idsFakesAntigos.indexOf(idTask) !== -1) {
      sheet.deleteRow(r + 2);
      deletouAlguma = true;
    }
  }

  if (sheet.getLastRow() <= 1) {
    popularTarefasSimulacao(sheet);
  }
}

/**
 * Cria 1 task de simulação para cada um dos 3 usuários comuns
 */
function popularTarefasSimulacao(sheet) {
  var hoje = new Date();
  function getDataRelativa(dias) {
    var d = new Date(hoje.getTime() + dias * 24 * 60 * 60 * 1000);
    return Utilities.formatDate(d, "GMT-3", "yyyy-MM-dd");
  }

  var dataHoraInicial = Utilities.formatDate(hoje, "GMT-3", "dd/MM/yyyy HH:mm:ss");
  var emailCriador = "gustavo_joaquim@carrefour.com";

  var tarefasSimulacao = [
    [
      "TSK-001",
      "Simulação - Iris Almeida",
      "Iris Almeida Miranda",
      "iris_almeida_miranda@carrefour.com",
      getDataRelativa(5),
      "Tarefa de simulação da Iris",
      "Pendente",
      emailCriador,
      dataHoraInicial,
      emailCriador,
      dataHoraInicial
    ],
    [
      "TSK-002",
      "Simulação - Kleber Lucena",
      "Kleber de Souza Lucena",
      "kleber_de_souza_lucena@carrefour.com",
      getDataRelativa(2),
      "Tarefa de simulação do Kleber",
      "Em Andamento",
      emailCriador,
      dataHoraInicial,
      emailCriador,
      dataHoraInicial
    ],
    [
      "TSK-003",
      "Simulação - Sofia Oliveira",
      "Sofia Oliveira Viriato de Freitas",
      "sofia_oliveira_viriato_de_freitas@atacadao.com.br",
      getDataRelativa(-1),
      "Tarefa de simulação da Sofia",
      "Pendente",
      emailCriador,
      dataHoraInicial,
      emailCriador,
      dataHoraInicial
    ]
  ];

  for (var i = 0; i < tarefasSimulacao.length; i++) {
    sheet.appendRow(tarefasSimulacao[i]);
  }
}

/**
 * Formata o cabeçalho das abas no Google Sheets
 */
function formatarCabecalho(sheet) {
  var headerRange = sheet.getRange(1, 1, 1, sheet.getLastColumn() || 6);
  headerRange.setBackground("#1E3A8A")
             .setFontColor("#FFFFFF")
             .setFontWeight("bold")
             .setFontFamily("Segoe UI")
             .setHorizontalAlignment("center");
  sheet.setFrozenRows(1);
}

/**
 * Lista oficial de acessos (Admins e Usuários Comuns)
 */
function obterListaUsuariosOficiais() {
  return [
    ["USR-001", "Iris Almeida Miranda", "iris_almeida_miranda@carrefour.com", "HRBP DVA", "Colaborador", "Sim"],
    ["USR-002", "Kleber de Souza Lucena", "kleber_de_souza_lucena@carrefour.com", "HRBP BANCO", "Colaborador", "Sim"],
    ["USR-003", "Sofia Oliveira Viriato de Freitas", "sofia_oliveira_viriato_de_freitas@atacadao.com.br", "HRBP JURIDICO, ASSUNTOS CORPORATIVOS E CDO", "Colaborador", "Sim"],
    ["USR-004", "Jessica Pinto", "jessica_matos@carrefour.com", "RH Corporativo", "Administrador", "Sim"]
  ];
}

/**
 * Utilitário opcional: remove linha duplicada da Jéssica com o e-mail antigo (jessica_pinto_3)
 * diretamente na aba "Responsaveis" caso ainda exista.
 */
function removerDuplicataEmailJessica() {
  var ss = getSpreadsheet(false);
  var sheet = obterSheetResponsaveis(ss);
  if (!sheet) return "Aba de responsáveis não encontrada.";
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return "Aba vazia.";
  var data = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  var removidos = 0;
  for (var r = data.length - 1; r >= 0; r--) {
    var email = String(data[r][2] || "").trim().toLowerCase();
    if (email === "jessica_pinto_3@carrefour.com") {
      sheet.deleteRow(r + 2);
      removidos++;
    }
  }
  return "Linhas removidas: " + removidos;
}

/**
 * Popula os colaboradores oficiais na aba "Responsaveis"
 */
function popularUsuariosPadrao(sheet) {
  var usuariosIniciais = obterListaUsuariosOficiais();

  for (var i = 0; i < usuariosIniciais.length; i++) {
    sheet.appendRow(usuariosIniciais[i]);
  }
}

/**
 * Execute esta função 1 vez pelo botão "Run" no editor do Apps Script.
 * Ela grava o ID da planilha automaticamente para todos os usuários!
 */
function configurarPlanilha() {
  var ss = getSpreadsheet(true);
  garantirEstruturaPlanilha(ss);

  Logger.log("==========================================");
  Logger.log("PLANILHA VINCULADA COM SUCESSO!");
  Logger.log("ID gravado automaticamente: " + ss.getId());
  Logger.log("URL da Planilha: " + ss.getUrl());
  Logger.log("IMPORTANTE: Abra a URL acima, clique em 'Compartilhar' e libere 'Editor' para Carrefour!");
  Logger.log("==========================================");
  return "Planilha configurada! URL: " + ss.getUrl();
}

/**
 * Envia notificação por E-mail imediatamente para qualquer usuário logado
 * e despacha a notificação individual no Google Chat para todos os responsáveis selecionados
 */
function enfileirarOuEnviarNotificacaoChat(ss, tarefa) {
  try {
    // 1. Envia sempre o E-mail em formato HTML Card estilizado para todos os responsáveis
    enviarEmailHtmlNovaTarefa(tarefa);

    // 2. Dispara o envio no Google Chat para os responsáveis selecionados
    var enviouAgora = false;
    try {
      enviouAgora = notificarCriacaoTarefaGoogleChat(tarefa);
    } catch (eEnvio) {
      Logger.log("Aviso ao tentar envio imediato no Chat: " + eEnvio.message);
    }

    if (enviouAgora) return true;

    // Caso não tenha enviado agora (ex: Chat indisponível neste contexto síncrono), salva na fila da planilha para o Trigger despachar no Chat
    if (!ss) ss = getSpreadsheet(false);
    var sheetFila = ss.getSheetByName("FilaChat");
    if (!sheetFila) {
      sheetFila = ss.insertSheet("FilaChat");
      sheetFila.appendRow(["ID Tarefa", "JSON Payload", "Status", "Data/Hora"]);
      formatarCabecalho(sheetFila);
    }
    sheetFila.appendRow([
      tarefa.id,
      JSON.stringify(tarefa),
      "PENDENTE",
      Utilities.formatDate(new Date(), "GMT-3", "dd/MM/yyyy HH:mm:ss")
    ]);
    return true;
  } catch (e) {
    Logger.log("Erro ao enfileirar/enviar notificação: " + e.message);
    return false;
  }
}

/**
 * Envia um E-mail 100% em HTML (Card moderno idêntico ao site)
 * para todos os responsáveis selecionados na tarefa
 */
function enviarEmailHtmlNovaTarefa(tarefa) {
  try {
    var partesData = String(tarefa.dataEntrega || "").split("-");
    var dataBr = partesData.length === 3 ? (partesData[2] + "/" + partesData[1] + "/" + partesData[0]) : (tarefa.dataEntrega || "-");
    
    var listaNomes = String(tarefa.responsavel || "").split(/[,;]+/).map(function(s) { return s.trim(); }).filter(Boolean);
    var nomesFormatados = listaNomes.join(", ") || "-";
    var primeiroNomeResp = listaNomes.length > 0 ? (listaNomes[0].split(/\s+/)[0]) : "-";
    var rotuloRespEmail = listaNomes.length > 1 ? (listaNomes.map(function(n) { return n.split(/\s+/)[0]; }).join(", ")) : primeiroNomeResp;

    var regras = obterRegrasPrazo();
    var minAtencao = Number(regras.diasAtencaoMin || 0);
    var maxAtencao = (tarefa && tarefa.alertaDias !== undefined && tarefa.alertaDias !== null && tarefa.alertaDias !== "" && !isNaN(Number(tarefa.alertaDias)))
      ? Number(tarefa.alertaDias)
      : Number(regras.diasAtencaoMax || 2);
    var pillBg = "#DCFCE7";
    var pillText = "#15803D";
    var pillBorder = "#BBF7D0";
    var pillLabel = "Em Dia";

    if (partesData.length === 3) {
      var dataAlvo = new Date(Number(partesData[0]), Number(partesData[1]) - 1, Number(partesData[2]), 0, 0, 0);
      var hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      var diffDias = Math.round((dataAlvo.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));

      if (diffDias < minAtencao) {
        pillBg = "#FEE2E2";
        pillText = "#B91C1C";
        pillBorder = "#FECACA";
        pillLabel = "Atrasado (" + Math.abs(diffDias) + "d)";
      } else if (diffDias >= minAtencao && diffDias <= maxAtencao) {
        pillBg = "#FEF3C7";
        pillText = "#B45309";
        pillBorder = "#FDE68A";
        pillLabel = "Atenção (" + diffDias + "d restantes)";
      } else {
        pillBg = "#DCFCE7";
        pillText = "#15803D";
        pillBorder = "#BBF7D0";
        pillLabel = "Em Dia (" + diffDias + "d restantes)";
      }
    }

    var crit = String(tarefa.criticidade || "Média").trim() || "Média";
    var critBg = "#FEF3C7";
    var critText = "#B45309";
    var critBorder = "#FDE68A";
    var critIcon = "⚡";

    if (crit.toLowerCase() === "alta") {
      critBg = "#FEE2E2";
      critText = "#B91C1C";
      critBorder = "#FECACA";
      critIcon = "🔥";
    } else if (crit.toLowerCase() === "baixa") {
      critBg = "#F1F5F9";
      critText = "#475569";
      critBorder = "#CBD5E1";
      critIcon = "🟢";
    }

    var webAppUrl = "";
    try {
      webAppUrl = CONFIG.URL_PLATAFORMA || ScriptApp.getService().getUrl();
    } catch (e) {}

    var isEncrypted = String(tarefa.nome || "").indexOf("ENC:") === 0;
    var nomeExibir = isEncrypted ? ("🔒 Tarefa Confidencial RH (" + tarefa.id + ")") : tarefa.nome;
    var descExibir = isEncrypted 
      ? "<i>Conteúdo protegido pela chave de segurança do RH. Acesse a plataforma para visualizar os detalhes.</i>"
      : (tarefa.descricao ? tarefa.descricao : "<i>Sem descrição informada</i>");
    var assuntoEmail = isEncrypted
      ? ("📋 Nova Tarefa: [Confidencial RH] (" + rotuloRespEmail + " - " + dataBr + ")")
      : ("📋 Nova Tarefa: " + tarefa.nome + " (" + rotuloRespEmail + " - " + dataBr + ")");

    var htmlCard =
      "<div style=\"font-family:'Segoe UI',Inter,Arial,sans-serif;background-color:#F3F4F6;padding:28px 16px;\">" +
        "<div style=\"max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid #E5E7EB;overflow:hidden;box-shadow:0 4px 12px rgba(17,24,39,0.06);\">" +
          "<div style=\"background:linear-gradient(135deg,#1E3A8A,#2563EB);padding:20px 24px;color:#FFFFFF;\">" +
            "<div style=\"font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;\">PEOPLE ANALYTICS PLATFORM</div>" +
            "<div style=\"font-size:18px;font-weight:700;margin-top:4px;\">Nova Tarefa Cadastrada</div>" +
          "</div>" +
          "<div style=\"padding:24px;\">" +
            "<div style=\"margin-bottom:18px;\">" +
              "<div style=\"font-size:11px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:0.05em;\">PROJETO / ATIVIDADE</div>" +
              "<div style=\"font-size:17px;font-weight:700;color:#2563EB;margin-top:4px;\">" + nomeExibir + "</div>" +
              "<div style=\"font-size:12px;color:#9CA3AF;margin-top:2px;\">Código: " + tarefa.id + "</div>" +
            "</div>" +
            "<table style=\"width:100%;border-collapse:collapse;margin-bottom:18px;\">" +
              "<tr>" +
                "<td style=\"width:50%;padding:12px;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;\">" +
                  "<div style=\"font-size:11px;font-weight:700;color:#6B7280;text-transform:uppercase;\">RESPONSÁVEL</div>" +
                  "<div style=\"font-size:14px;font-weight:700;color:#111827;margin-top:4px;\">👤 " + primeiroNomeResp + "</div>" +
                "</td>" +
                "<td style=\"width:12px;\"></td>" +
                "<td style=\"width:50%;padding:12px;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;\">" +
                  "<div style=\"font-size:11px;font-weight:700;color:#6B7280;text-transform:uppercase;\">DATA DE ENTREGA</div>" +
                  "<div style=\"font-size:14px;font-weight:700;color:#111827;margin-top:4px;\">📅 " + dataBr + "</div>" +
                "</td>" +
              "</tr>" +
              "<tr><td colspan=\"3\" style=\"height:12px;\"></td></tr>" +
              "<tr>" +
                "<td style=\"width:50%;padding:12px;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;\">" +
                  "<div style=\"font-size:11px;font-weight:700;color:#6B7280;text-transform:uppercase;\">CRITICIDADE</div>" +
                  "<div style=\"margin-top:5px;\">" +
                    "<span style=\"display:inline-block;padding:4px 10px;border-radius:9999px;font-size:12px;font-weight:700;background:" + critBg + ";color:" + critText + ";border:1px solid " + critBorder + ";\">" + critIcon + " " + crit + "</span>" +
                  "</div>" +
                "</td>" +
                "<td style=\"width:12px;\"></td>" +
                "<td style=\"width:50%;padding:12px;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;\">" +
                  "<div style=\"font-size:11px;font-weight:700;color:#6B7280;text-transform:uppercase;\">STATUS DO PRAZO</div>" +
                  "<div style=\"margin-top:5px;\">" +
                    "<span style=\"display:inline-block;padding:4px 10px;border-radius:9999px;font-size:12px;font-weight:700;background:" + pillBg + ";color:" + pillText + ";border:1px solid " + pillBorder + ";\">" + pillLabel + "</span>" +
                  "</div>" +
                "</td>" +
              "</tr>" +
            "</table>" +
            "<div style=\"margin-bottom:20px;padding:12px 14px;background:#F9FAFB;border-left:3px solid #2563EB;border-radius:6px;\">" +
              "<div style=\"font-size:11px;font-weight:700;color:#6B7280;text-transform:uppercase;\">DESCRIÇÃO DO PROJETO</div>" +
              "<div style=\"font-size:13px;color:#374151;margin-top:4px;\">" + descExibir + "</div>" +
            "</div>" +
            (webAppUrl ? (
              "<div style=\"text-align:center;margin:22px 0 8px;\">" +
                "<a href=\"" + webAppUrl + "\" target=\"_blank\" style=\"display:inline-block;background:#2563EB;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:13px;padding:10px 22px;border-radius:9999px;\">Abrir Painel de Tarefas</a>" +
              "</div>"
            ) : "") +
          "</div>" +
          "<div style=\"background:#F9FAFB;border-top:1px solid #E5E7EB;padding:12px 24px;font-size:11px;color:#6B7280;text-align:center;\">" +
            "Criado por <b>" + (tarefa.criadoPor || "-") + "</b> em " + (tarefa.criadoEm || "-") +
          "</div>" +
        "</div>" +
      "</div>";

    var emailsDestinoEmail = [];

    // Extrai individualmente todos os e-mails dos responsáveis da tarefa
    if (tarefa.emailResponsavel) {
      var partesE = String(tarefa.emailResponsavel).split(/[,;]+/);
      for (var pe = 0; pe < partesE.length; pe++) {
        var eL = partesE[pe].trim().toLowerCase();
        if (eL && emailsDestinoEmail.indexOf(eL) === -1) {
          emailsDestinoEmail.push(eL);
        }
      }
    }

    // Se houver e-mail de monitoramento fixo
    if (CONFIG.EMAIL_NOTIFICACAO_CHAT && CONFIG.EMAIL_NOTIFICACAO_CHAT.trim() !== "") {
      var emailMonit = CONFIG.EMAIL_NOTIFICACAO_CHAT.toLowerCase().trim();
      if (emailsDestinoEmail.indexOf(emailMonit) === -1) {
        emailsDestinoEmail.push(emailMonit);
      }
    }

    if (emailsDestinoEmail.length > 0) {
      var destinatariosStr = emailsDestinoEmail.join(",");
      MailApp.sendEmail({
        to: destinatariosStr,
        subject: assuntoEmail,
        htmlBody: htmlCard
      });
      Logger.log("E-mail HTML enviado com sucesso para: " + destinatariosStr);
      return true;
    }
    return false;
  } catch (err) {
    Logger.log("Aviso ao enviar e-mail HTML: " + err.message);
    return false;
  }
}

/**
 * Função executada automaticamente a cada 1 minuto na conta do Gustavo
 * para despachar no Google Chat as tarefas criadas pelos demais usuários
 */
function processarFilaChatPendente() {
  try {
    var ss = getSpreadsheet(false);
    var sheetFila = ss.getSheetByName("FilaChat");
    if (!sheetFila || sheetFila.getLastRow() <= 1) return;

    var lastRow = sheetFila.getLastRow();
    var data = sheetFila.getRange(2, 1, lastRow - 1, 3).getValues();

    for (var i = 0; i < data.length; i++) {
      var status = String(data[i][2] || "");
      if (status === "PENDENTE") {
        var tarefaObj = JSON.parse(String(data[i][1] || "{}"));
        var ok = notificarCriacaoTarefaGoogleChat(tarefaObj);
        if (ok) {
          sheetFila.getRange(i + 2, 3).setValue("ENVIADO");
        }
      }
    }
  } catch (e) {
    Logger.log("Erro ao processar fila do Chat: " + e.message);
  }
}

/**
 * Instala automaticamente o gatilho de 1 em 1 minuto na conta do Gustavo
 * (executado automaticamente quando você roda testarEnvioChat)
 */
function ativarEnvioAutomaticoEmSegundoPlano() {
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === "processarFilaChatPendente") {
        return; // Já está ativo
      }
    }
    ScriptApp.newTrigger("processarFilaChatPendente")
      .timeBased()
      .everyMinutes(1)
      .create();
    Logger.log("Gatilho automático de envio em segundo plano ativado na sua conta!");
  } catch (e) {
    Logger.log("Aviso ao criar trigger: " + e.message);
  }
}

/**
 * Envia uma mensagem estilizada com Card HTML (cardsV2) no Google Chat
 * e envia DM individual para TODOS os responsáveis selecionados na tarefa
 */
function notificarCriacaoTarefaGoogleChat(tarefa) {
  try {
    var partesData = String(tarefa.dataEntrega || "").split("-");
    var dataBr = partesData.length === 3 ? (partesData[2] + "/" + partesData[1] + "/" + partesData[0]) : (tarefa.dataEntrega || "-");

    // Tratamento dos nomes dos responsáveis (suporta 1 ou mais selecionados)
    var listaNomes = String(tarefa.responsavel || "").split(/[,;]+/).map(function(s) { return s.trim(); }).filter(Boolean);
    var nomesFormatados = listaNomes.join(", ") || "-";
    var labelResp = listaNomes.length > 1 ? "RESPONSÁVEIS" : "RESPONSÁVEL";
    var labelRespDm = listaNomes.length > 1 ? "*Responsáveis:*" : "*Responsável:*";

    // Calcula o semáforo da tarefa com base nas regras configuradas no espaço
    var regras = obterRegrasPrazo(tarefa ? tarefa.espaco : "");
    var minAtencao = Number(regras.diasAtencaoMin || 0);
    var maxAtencao = (tarefa && tarefa.alertaDias !== undefined && tarefa.alertaDias !== null && tarefa.alertaDias !== "" && !isNaN(Number(tarefa.alertaDias)))
      ? Number(tarefa.alertaDias)
      : Number(regras.diasAtencaoMax || 2);
    var badgePrazoHtml = "🟢 <font color=\"#16A34A\"><b>Em Dia</b></font>";

    if (partesData.length === 3) {
      var dataAlvo = new Date(Number(partesData[0]), Number(partesData[1]) - 1, Number(partesData[2]), 0, 0, 0);
      var hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      var diffDias = Math.round((dataAlvo.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));

      if (diffDias < minAtencao) {
        badgePrazoHtml = "🔴 <font color=\"#DC2626\"><b>Atrasado (" + Math.abs(diffDias) + "d)</b></font>";
      } else if (diffDias >= minAtencao && diffDias <= maxAtencao) {
        badgePrazoHtml = "🟡 <font color=\"#D97706\"><b>Atenção (" + diffDias + "d restantes)</b></font>";
      } else {
        badgePrazoHtml = "🟢 <font color=\"#16A34A\"><b>Em Dia (" + diffDias + "d restantes)</b></font>";
      }
    }

    var webAppUrl = "";
    try {
      webAppUrl = CONFIG.URL_PLATAFORMA || ScriptApp.getService().getUrl();
    } catch (e) {}

    var criadorLimpo = String(tarefa.criadoPor || "-").trim();

    var widgetsPrincipais = [
      {
        decoratedText: {
          topLabel: "CRIADO POR",
          text: "<b><font color=\"#2563EB\">" + criadorLimpo + "</font></b>",
          bottomLabel: "Código: " + tarefa.id,
          startIcon: { knownIcon: "PERSON" }
        }
      },
      {
        decoratedText: {
          topLabel: labelResp,
          text: "<b><font color=\"#111827\">" + nomesFormatados + "</font></b>",
          startIcon: { knownIcon: "MEMBERSHIP" }
        }
      },
      {
        decoratedText: {
          topLabel: "CRITICIDADE",
          text: "<b>" + (tarefa.criticidade || "Média") + "</b>",
          startIcon: { knownIcon: "STAR" }
        }
      },
      {
        decoratedText: {
          topLabel: "ENTREGA & STATUS DO PRAZO",
          text: "<b>" + dataBr + "</b>  ·  " + badgePrazoHtml,
          startIcon: { knownIcon: "CLOCK" }
        }
      }
    ];

    var secoesCard = [
      {
        header: "📌 Nova Tarefa Cadastrada",
        widgets: widgetsPrincipais
      },
      {
        widgets: [
          {
            decoratedText: {
              topLabel: "REGISTRO DE AUDITORIA",
              text: "<font color=\"#6B7280\">Data/Hora de criação: " + (tarefa.criadoEm || "-") + "<br><i>Por motivos de privacidade, o nome e descrição da tarefa devem ser consultados no sistema.</i></font>",
              wrapText: true
            }
          }
        ]
      }
    ];

    if (webAppUrl) {
      secoesCard.push({
        widgets: [
          {
            buttonList: {
              buttons: [
                {
                  text: "Abrir Gestão de Tarefas",
                  color: {
                    red: 0.145,
                    green: 0.388,
                    blue: 0.921,
                    alpha: 1
                  },
                  onClick: {
                    openLink: {
                      url: webAppUrl
                    }
                  }
                }
              ]
            }
          }
        ]
      });
    }

    var isEncryptedChat = String(tarefa.nome || "").indexOf("ENC:") === 0;
    var nomeExibirChat = isEncryptedChat ? ("🔒 [Confidencial RH - Consulte no Painel] (" + tarefa.id + ")") : (tarefa.nome || "-");

    var payloadMensagem = {
      text: "📋 *Nova tarefa criada no sistema*\n\n" +
            "*Tarefa:* " + nomeExibirChat + "\n" +
            labelRespDm + " " + nomesFormatados + "\n" +
            "*Criticidade:* " + (tarefa.criticidade || "Média") + "\n" +
            "*Entrega:* " + dataBr + "\n" +
            "*Status:* " + (tarefa.status || "Pendente") + "\n\n" +
            "🔒 _Acesse a plataforma com a chave de segurança para visualizar os detalhes:_ " + (CONFIG.URL_PLATAFORMA || ""),
      cardsV2: [
        {
          cardId: "card_nova_tarefa_" + tarefa.id,
          card: {
            header: {
              title: "People Analytics Platform",
              subtitle: "Gestão de Tarefas · Nova Tarefa Atribuída",
              imageUrl: "https://fonts.gstatic.com/s/i/short-term/release/googlesymbols/assignment_add/default/48px.svg",
              imageType: "CIRCLE"
            },
            sections: secoesCard
          }
        }
      ]
    };

    // 1. Se tiver Webhook configurado (no CONFIG.CHAT_WEBHOOK_URL ou ScriptProperties)
    var props = PropertiesService.getScriptProperties();
    var webhookUrl = (CONFIG.CHAT_WEBHOOK_URL && CONFIG.CHAT_WEBHOOK_URL.trim() !== "")
      ? CONFIG.CHAT_WEBHOOK_URL.trim()
      : props.getProperty("CHAT_WEBHOOK_URL");

    if (webhookUrl) {
      try {
        UrlFetchApp.fetch(webhookUrl, {
          method: "post",
          contentType: "application/json; charset=UTF-8",
          payload: JSON.stringify(payloadMensagem),
          muteHttpExceptions: true
        });
      } catch (eWh) {
        Logger.log("Aviso ao enviar Webhook do Chat: " + eWh.message);
      }
    }

    // 2. Extrai individualmente todos os e-mails dos responsáveis da tarefa
    var emailsDestino = [];

    if (tarefa.emailResponsavel) {
      var partesResp = String(tarefa.emailResponsavel).split(/[,;]+/);
      for (var p = 0; p < partesResp.length; p++) {
        var eItem = partesResp[p].trim().toLowerCase();
        if (eItem && emailsDestino.indexOf(eItem) === -1) {
          emailsDestino.push(eItem);
        }
      }
    }

    // Se tarefa.emailResponsavel estiver vazio ou incompleto, busca os e-mails na aba de responsáveis pelo nome
    if (emailsDestino.length === 0 && tarefa.responsavel) {
      try {
        var ssAux = getSpreadsheet(false);
        var usuariosAux = obterUsuarios(ssAux);
        for (var n = 0; n < listaNomes.length; n++) {
          var nBusca = listaNomes[n].toLowerCase();
          for (var u = 0; u < usuariosAux.length; u++) {
            var usrNome = String(usuariosAux[u].nome || "").trim().toLowerCase();
            if (usrNome === nBusca || usrNome.indexOf(nBusca) === 0) {
              var usrEmail = String(usuariosAux[u].email || "").trim().toLowerCase();
              if (usrEmail && emailsDestino.indexOf(usrEmail) === -1) {
                emailsDestino.push(usrEmail);
              }
            }
          }
        }
      } catch (errBusca) {
        Logger.log("Aviso ao buscar e-mails na planilha: " + errBusca.message);
      }
    }

    // Se houver e-mail adicional de monitoramento configurado em CONFIG.EMAIL_NOTIFICACAO_CHAT
    if (CONFIG.EMAIL_NOTIFICACAO_CHAT && CONFIG.EMAIL_NOTIFICACAO_CHAT.trim() !== "") {
      var emailFixo = CONFIG.EMAIL_NOTIFICACAO_CHAT.toLowerCase().trim();
      if (emailsDestino.indexOf(emailFixo) === -1) {
        emailsDestino.push(emailFixo);
      }
    }

    Logger.log("Destinatários para notificação Google Chat: " + JSON.stringify(emailsDestino));

    // 3. Envia DM direto para cada responsável via Google Chat API
    if (typeof Chat !== "undefined" && Chat.Spaces && emailsDestino.length > 0) {
      var criadorLimpoDm = String(tarefa.criadoPor || "-").trim();
      var linkAcesso = webAppUrl || CONFIG.URL_PLATAFORMA || "";
      var textoDmFormatado =
        "📋 *Nova tarefa atribuída a você no sistema*\n\n" +
        "*Tarefa:* " + nomeExibirChat + "\n" +
        labelRespDm + " " + nomesFormatados + "\n" +
        "*Criticidade:* " + (tarefa.criticidade || "Média") + "\n" +
        "*Entrega:* " + dataBr + "\n" +
        "*Criado por:* " + criadorLimpoDm + "\n\n" +
        (linkAcesso ? ("🔒 _Acesse a plataforma com a chave de segurança para visualizar os detalhes:_ " + linkAcesso) : "");

      var enviouPeloMenosUm = false;
      for (var d = 0; d < emailsDestino.length; d++) {
        var emailDest = emailsDestino[d];
        if (!emailDest) continue;

        try {
          var spaceDm = Chat.Spaces.setup({
            space: {
              spaceType: "DIRECT_MESSAGE",
              singleUserBotDm: false
            },
            memberships: [
              {
                member: {
                  name: "users/" + emailDest,
                  type: "HUMAN"
                }
              }
            ]
          });

          if (spaceDm && spaceDm.name) {
            Chat.Spaces.Messages.create({ text: textoDmFormatado }, spaceDm.name);
            Logger.log("Mensagem enviada no Google Chat com sucesso para: " + emailDest);
            enviouPeloMenosUm = true;
          }
        } catch (errDm) {
          Logger.log("Aviso ao enviar DM para " + emailDest + ": " + errDm.message);
        }
      }

      if (enviouPeloMenosUm) return true;
    }
  } catch (err) {
    Logger.log("Aviso Google Chat: " + err.message);
  }
  return false;
}

/**
 * Selecione "testarEnvioChat" no menu superior do Apps Script e clique em "Run"
 * para testar o envio direto para os responsáveis selecionados e ver o resultado no Execution Log!
 */
function testarEnvioChat() {
  ativarEnvioAutomaticoEmSegundoPlano();
  var hoje = Utilities.formatDate(new Date(), "GMT-3", "yyyy-MM-dd");
  var agora = Utilities.formatDate(new Date(), "GMT-3", "dd/MM/yyyy HH:mm:ss");
  var payloadTeste = {
    id: "TSK-TESTE",
    nome: "Teste de Notificação Automática (Multi-responsáveis)",
    responsavel: "Iris Almeida Miranda, Sofia Oliveira",
    emailResponsavel: "iris_almeida_miranda@carrefour.com, sofia_oliveira_viriato_de_freitas@atacadao.com.br",
    dataEntrega: hoje,
    descricao: "Teste de Card HTML por E-mail e Chat",
    status: "Pendente",
    criticidade: "Alta",
    criadoPor: "gustavo_joaquim@carrefour.com",
    criadoEm: agora
  };
  var okEmail = enviarEmailHtmlNovaTarefa(payloadTeste);
  var okChat = notificarCriacaoTarefaGoogleChat(payloadTeste);
  Logger.log("Resultado E-mail HTML: " + (okEmail ? "ENVIADO!" : "FALHOU") + " | Chat: " + (okChat ? "ENVIADO!" : "NÃO ATIVO"));
}
