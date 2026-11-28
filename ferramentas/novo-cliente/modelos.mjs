// @ts-check
// O que é fictício em cada vitrine e o que perguntar para cada tipo de negócio.

/**
 * @typedef {"nome" | "whatsapp" | "cidade" | "bairro" | "endereco" | "profissional" | "email" | "dominio"} Campo
 * @typedef {{
 *   rotulo: string,
 *   paginas: { lp: string[], completo: string[] },
 *   perguntas: Campo[],
 *   nome: { curto: string, completo: string },
 *   bairro?: string,
 *   endereco?: string,
 *   profissional?: { completo: string, primeiro: string, iniciais: string },
 *   email?: string,
 *   seoLandingPage: { titulo: string, descricao: string },
 *   ficticios: string[],
 *   palavrasParaRevisar?: string[],
 *   revisar: string[],
 * }} Modelo
 */

/** @type {Record<string, Modelo>} */
export const MODELOS = {
  barbearia: {
    rotulo: "Barbearia e estética",
    paginas: { lp: ["index.html"], completo: ["index.html", "servicos.html", "equipe.html", "galeria.html", "contato.html"] },
    perguntas: ["nome", "whatsapp", "cidade", "bairro", "endereco", "dominio"],
    nome: { curto: "Navalha Fina", completo: "Navalha Fina Barbearia" },
    bairro: "Centro",
    endereco: "Rua Exemplo, 123",
    // A landing page da vitrine tem título de demonstração; o cliente recebe o mesmo da página inicial do site completo
    seoLandingPage: {
      titulo: "Navalha Fina Barbearia | Corte e barba no Centro",
      descricao: "Barbearia no Centro com hora marcada: corte, barba, combos e clube do corte. Agende pelo WhatsApp em menos de um minuto.",
    },
    ficticios: ["Rafa", "Léo", "Dudu"],
    revisar: [
      "Preços e tempos dos serviços e do clube do corte",
      "Horários de funcionamento (rodapé, contato e dúvidas)",
      "Equipe: nomes, especialidades e dias de cada um",
      "Fotos reais nos espaços marcados",
      "Selo que gira no topo da página inicial: conferir se o nome coube no círculo",
    ],
  },
  consultoria: {
    rotulo: "Consultoria e serviços",
    paginas: { lp: ["index.html"], completo: ["index.html", "servicos.html", "como-funciona.html", "sobre.html", "contato.html"] },
    perguntas: ["nome", "profissional", "whatsapp", "email", "dominio"],
    nome: { curto: "Clara Andrade Contabilidade", completo: "Clara Andrade Contabilidade" },
    profissional: { completo: "Clara Andrade", primeiro: "Clara", iniciais: "CA" },
    email: "clara@exemplo.com.br",
    seoLandingPage: {
      titulo: "Clara Andrade Contabilidade | Contabilidade online para MEI e pequenas empresas",
      descricao: "Contabilidade online para MEI, prestadores de serviço e pequenas empresas de todo o Brasil. Preço fechado e atendimento direto no WhatsApp.",
    },
    ficticios: [],
    palavrasParaRevisar: ["contadora"],
    revisar: [
      "Profissão e gênero no texto (\"contadora\", \"a contadora\"): ajustar ao cliente",
      "Planos, preços e serviços avulsos",
      "Formação e registro profissional na página Sobre",
      "Foto da profissional no lugar de \"Sua foto aqui\"",
    ],
  },
  petshop: {
    rotulo: "Pet shop e serviços com agenda",
    paginas: { lp: ["index.html"], completo: ["index.html", "banho-e-tosa.html", "clube-do-banho.html", "cuidados.html", "contato.html"] },
    perguntas: ["nome", "whatsapp", "cidade", "bairro", "endereco", "dominio"],
    nome: { curto: "Focinho Feliz", completo: "Focinho Feliz Pet Shop" },
    bairro: "Vila Nova",
    endereco: "Rua Exemplo, 456",
    seoLandingPage: {
      titulo: "Focinho Feliz Pet Shop | Banho e tosa na Vila Nova",
      descricao: "Pet shop na Vila Nova com banho e tosa por porte, clube do banho e leva e traz grátis até 3 km. Agende pelo WhatsApp.",
    },
    ficticios: ["Bia", "Marcos", "Juliana"],
    revisar: [
      "Preços por porte (atributos data-p, data-m e data-g) e do clube do banho",
      "Regras do leva e traz (distância e valor)",
      "Horários de funcionamento",
      "Equipe e fotos dos pets (com autorização dos tutores)",
    ],
  },
  manicure: {
    rotulo: "Manicure e pedicure",
    // Nasce com o fundo fixo (data-fundo="fixo" no <body>)
    paginas: { lp: ["index.html"], completo: ["index.html", "servicos.html", "cuidados.html", "galeria.html", "contato.html"] },
    perguntas: ["nome", "whatsapp", "cidade", "bairro", "endereco", "dominio"],
    nome: { curto: "Lumi", completo: "Lumi Esmalteria" },
    bairro: "Jardim das Flores",
    endereco: "Rua Exemplo, 789",
    seoLandingPage: {
      titulo: "Lumi Esmalteria | Manicure e pedicure no Jardim das Flores",
      descricao: "Manicure, pedicure e esmaltação em gel no Jardim das Flores, com material esterilizado e kit individual. Agende pelo WhatsApp.",
    },
    ficticios: [],
    revisar: [
      "Preços e tempos dos serviços e do Clube Mãos e Pés",
      "Horários de funcionamento e regra de desmarcação",
      "Itens de biossegurança: confirmar o que o cliente usa de verdade (autoclave, kit individual)",
      "Fotos reais nos espaços marcados (com autorização das clientes)",
    ],
  },
  jiujitsu: {
    rotulo: "Jiu-jitsu e artes marciais",
    paginas: { lp: ["index.html"], completo: ["index.html", "turmas.html", "planos.html", "professores.html", "contato.html"] },
    perguntas: ["nome", "whatsapp", "cidade", "bairro", "endereco", "dominio"],
    nome: { curto: "Dojô Kaizen", completo: "Dojô Kaizen Jiu-Jitsu" },
    bairro: "Parque das Árvores",
    endereco: "Rua Exemplo, 321",
    seoLandingPage: {
      titulo: "Dojô Kaizen Jiu-Jitsu | Jiu-jitsu no Parque das Árvores",
      descricao: "Jiu-jitsu para crianças e adultos no Parque das Árvores: turmas kids, iniciantes, adulto e feminino. Primeira aula grátis pelo WhatsApp.",
    },
    ficticios: ["Diego", "Carla", "Tiago"],
    revisar: [
      "Grade de horários e turmas (idades, dias e duração)",
      "Planos, preços, desconto família e preços do kimono e acessórios",
      "Professores: nomes, graduação e textos; tempos médios de cada faixa",
      "Fotos reais do tatame e da equipe nos espaços marcados",
    ],
  },
};

/** Textos que denunciam conteúdo de demonstração em qualquer vitrine. */
export const SINAIS_DE_DEMONSTRACAO = [
  "Rua Exemplo",
  "exemplo.com",
  "Modelo de demonstração",
  "Modelo de landing page",
  "fictíci",
  "Na sua página",
  "Na página real",
  "Sua foto aqui",
];

/** Arquivos que só existem para a demonstração e não vão para o cliente. */
export const SO_DEMONSTRACAO = ["modelos/comum/demo.css", "modelos/comum/demo.js", "assets/img/favicon.png"];
