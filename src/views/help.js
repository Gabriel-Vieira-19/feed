import { escapeHtml } from "../lib/utils.js";
import { icons } from "../ui/icons.js";

/* Central de ajuda: tudo do app explicado em linguagem simples. Para mudar um texto, edite a lista abaixo. */

const sections = [
  {
    title: "Primeiros passos",
    items: [
      ["O que é este app?", "É o feed da festa. Todo mundo tira fotos, boomerangs e colagens na hora, publica aqui e vê o que os outros publicaram. Dá para curtir as publicações."],
      ["Preciso criar conta?", "Não. Você só escreve seu nome na entrada. Depois pode trocar o nome quando quiser, tocando em Perfil."],
      ["Quem vê as minhas fotos?", "As outras pessoas da festa veem o que você publicar, junto com o seu nome. O dono da festa tem acesso a todas as publicações, inclusive aos originais. Rascunhos só você vê, porque ficam no seu aparelho."],
    ],
  },
  {
    title: "Tirar foto e boomerang",
    items: [
      ["Como tiro uma foto?", "Toque no botão redondo dourado no meio da barra de baixo. A câmera abre em tela cheia. Toque no botão grande para tirar. Depois você escolhe: Publicar na festa, Salvar sem publicar ou Tirar outra."],
      ["O que é boomerang?", "É um vídeo bem curtinho que vai e volta, sem som. Na câmera, toque em BOOMERANG embaixo do botão grande e depois no botão para gravar. Fique parado e se mexa um pouco: fica mais engraçado."],
      ["Como mudo entre câmera da frente e de trás?", "Toque no botão de setas no canto de cima, à direita da câmera. A câmera da frente fica espelhada, como no espelho. A de trás mostra do jeito real."],
      ["Como uso os filtros?", "Na câmera, toque em Filtros, na lateral direita. Deslize a fileira para os lados para ver todos e toque no que quiser. Escolha Original para ficar sem filtro. O resultado da foto fica igual ao que você vê na tela."],
      ["Como uso os efeitos?", "Toque em Efeitos, na lateral direita. Eles usam o rosto do aniversariante, por exemplo como tatuagem ou confete, e seguem o seu rosto. Deixe o rosto bem à vista e com luz. Para tirar o efeito, escolha a opção sem efeito."],
      ["Posso usar fotos da galeria?", "Não. Só valem fotos e vídeos feitos dentro do app, para o feed ser só de registros da festa."],
    ],
  },
  {
    title: "Colagens",
    items: [
      ["Como faço uma colagem?", "Toque em Colagens na barra de baixo e escolha um modelo. Vai aparecer a forma da colagem com os quadros vazios. Toque no quadro onde você quer a foto e escolha: tirar uma foto agora ou usar uma das suas fotos de Meus cliques. Quando todos os quadros estiverem preenchidos, publique."],
      ["Posso trocar uma foto depois de colocar?", "Pode. Toque no quadro de novo e escolha outra foto ou esvazie o quadro. O botão Recomeçar limpa tudo."],
      ["Posso mudar a cor da colagem?", "Sim. Embaixo da colagem há quatro cores: Noite, Ouro, Creme e Preto. A mudança aparece na hora."],
      ["Quero deixar para publicar depois.", "Use Salvar sem publicar. A colagem vai para Meus cliques, na parte de rascunhos."],
    ],
  },
  {
    title: "Meus cliques e rascunhos",
    items: [
      ["O que tem em Meus cliques?", "Tudo o que você publicou e os rascunhos que guardou. Só você pode baixar o original das suas fotos."],
      ["O que são rascunhos?", "São fotos e colagens guardadas sem publicar. Ficam só neste aparelho. Para cada uma você pode Publicar, Baixar ou Excluir. Elas aparecem também na hora de montar uma colagem, em Minhas fotos."],
      ["Os rascunhos podem sumir?", "Sim, se você limpar os dados do navegador ou trocar de aparelho. Se uma foto for importante, publique ou baixe."],
    ],
  },
  {
    title: "Feed e curtidas",
    items: [
      ["Como curto uma publicação?", "Toque no coração da publicação. Toque de novo para tirar a curtida."],
      ["Posso mudar o jeito de ver o feed?", "Pode. No alto do feed há dois botões: um mostra as publicações grandes, outro mostra em grade, com mais fotos de uma vez."],
      ["Apareceu um aviso de nova publicação.", "Toque nele para atualizar o feed e ver as novidades."],
    ],
  },
  {
    title: "Perfil e avisos",
    items: [
      ["Como troco meu nome?", "Toque no seu nome no topo ou em Perfil, na barra de baixo. Escreva o novo nome e toque em Salvar nome. Ele muda nas próximas publicações."],
      ["Como recebo avisos?", "Em Perfil, ligue Curtidas, para saber quando curtirem uma foto sua, e Novas publicações, para saber quando alguém postar. Os avisos chegam com o app aberto ou em segundo plano. Com o app fechado não chega nada."],
      ["Onde vejo quantas curtidas recebi?", "Em Perfil, no topo, aparecem o número de publicações e o total de curtidas recebidas."],
    ],
  },
  {
    title: "Deu problema?",
    items: [
      ["A câmera não abre.", "Libere a câmera para este site: toque no cadeado ao lado do endereço, procure Câmera e escolha Permitir. Depois recarregue a página. No iPhone, use o Safari. Feche outros apps que estejam usando a câmera, como chamadas de vídeo."],
      ["A câmera abre devagar.", "Na primeira vez ela demora um pouco mais. Boa luz e internet ajudam. Se ficar travada, feche a câmera e abra de novo."],
      ["Não consigo publicar.", "Veja se está com internet. Se der erro, toque em tentar de novo: a foto continua guardada e não se perde. Você também pode usar Salvar sem publicar e publicar mais tarde."],
      ["Publiquei, mas não vejo no feed.", "Volte para a aba Feed. Se ainda não aparecer, feche e abra o app. Também confira em Meus cliques."],
      ["Os avisos não chegam.", "Em Perfil, confira se os botões estão ligados e se o navegador deixou as notificações. No iPhone, os avisos do sistema só funcionam se o app estiver adicionado à tela inicial."],
    ],
  },
];

export function openHelp({ onTour = () => {} } = {}) {
  const root = document.createElement("div");
  root.className = "profile-screen help-screen";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Ajuda e dúvidas");
  root.innerHTML = `
    <header class="profile-head">
      <button class="round-btn" type="button" data-close aria-label="Fechar">${icons.close}</button>
      <strong>Ajuda</strong>
      <span style="width:2.9rem"></span>
    </header>
    <div class="profile-body">
      <p class="panel-note" style="font-size:1rem">Tudo sobre o app, passo a passo. Toque em uma pergunta para ver a resposta.</p>
      <button class="btn btn-primary" type="button" data-tour>Ver o tutorial rápido</button>
      ${sections.map(section => `
        <section class="panel">
          <h2>${escapeHtml(section.title)}</h2>
          ${section.items.map(([question, answer]) => `<details class="faq"><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`).join("")}
        </section>`).join("")}
    </div>`;
  document.body.appendChild(root);
  document.documentElement.style.overflow = "hidden";
  const close = () => {
    root.remove();
    document.documentElement.style.overflow = "";
    document.removeEventListener("keydown", onKey);
  };
  const onKey = event => { if (event.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  root.querySelector("[data-close]").addEventListener("click", close);
  root.querySelector("[data-tour]").addEventListener("click", () => { close(); onTour(); });
  return { close };
}
