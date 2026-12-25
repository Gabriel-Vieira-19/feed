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
      ["Como uso o flash?", "Toque no raio no topo da câmera (ele fica dourado quando está ligado). Na câmera da frente, a tela acende em branco na hora da foto, e vira uma moldura clara enquanto você grava o boomerang. Quanto mais escuro o ambiente, mais forte a luz; num lugar já iluminado ela pesa menos, para não estourar o rosto. Para o flash da tela render o máximo, deixe o brilho do celular alto. Na câmera de trás, a lanterna acende só na hora do clique, nos aparelhos que deixam o navegador usar a lanterna. No iPhone o Safari não libera a lanterna, então lá o botão só aparece na câmera da frente."],
      ["O ambiente está escuro, o que fazer?", "A câmera clareia a imagem sozinha quando está escuro e volta ao normal quando a luz aumenta. Para o melhor resultado: use a câmera da frente com o flash ligado, fique perto de alguma luz e segure o celular firme. No escuro total a imagem pode ficar um pouco granulada. Para a melhor qualidade possível, use o botão Nativa (veja abaixo)."],
      ["O que é o botão Nativa?", "Fica à esquerda do botão grande, no modo Foto. Ele abre a câmera do próprio celular, com o flash de verdade e a qualidade total do aparelho. É a melhor opção no escuro, principalmente na câmera de trás do iPhone, que não tem flash no app. A foto sai sem filtros e sem efeitos. Depois de tirar, ela aparece na tela de revisão e você publica como qualquer outra."],
      ["Posso tirar a foto com o celular deitado?", "Pode. O app percebe como você segura o celular (em pé, deitado para um lado ou para o outro, ou de cabeça para baixo) e salva a foto do lado certo. Fotos deitadas aparecem no feed num cartão mais largo, com o fundo preenchido. No iPhone, aceite quando o Safari pedir acesso a movimento e orientação; sem isso o app não sabe de que lado você está segurando."],
      ["Como uso os filtros?", "Na câmera, toque em Filtros, na lateral direita. Deslize a fileira para os lados para ver todos e toque no que quiser. Escolha Original para ficar sem filtro. O resultado da foto fica igual ao que você vê na tela."],
      ["Como uso os efeitos?", "Toque em Efeitos, na lateral direita. Eles usam o rosto do aniversariante, por exemplo como tatuagem ou confete, e seguem o seu rosto. Deixe o rosto bem à vista e com luz. Para tirar o efeito, escolha a opção sem efeito."],
      ["Posso usar fotos da galeria?", "Não. Só valem fotos e vídeos feitos na hora, dentro do app ou pelo botão Nativa, para o feed ser só de registros da festa."],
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
      ["As publicações novas aparecem sozinhas?", "Sim. O feed se atualiza sozinho, quando alguém publica e quando você volta para o app. Para forçar, toque no botão de setas redondas no topo."],
    ],
  },
  {
    title: "Perfil e avisos",
    items: [
      ["Como troco meu nome?", "Toque no seu nome no topo ou em Perfil, na barra de baixo. Escreva o novo nome e toque em Salvar nome. Ele muda nas próximas publicações."],
      ["Como recebo avisos?", "Em Perfil, ligue Curtidas, para saber quando curtirem uma foto sua, e Novas publicações, para saber quando alguém postar, e permita as notificações. Os avisos aparecem no celular, fora do app, como qualquer notificação, mesmo com o app fechado."],
      ["O que é a bolinha em Meus cliques?", "Quando chegam curtidas novas nas suas publicações, aparece uma bolinha dourada em Meus cliques. Ela some assim que você abre essa aba (ou toca no aviso do celular). Dentro do app não aparece nenhum outro aviso na tela."],
      ["Onde vejo quantas curtidas recebi?", "Em Perfil, no topo, aparecem o número de publicações e o total de curtidas recebidas."],
    ],
  },
  {
    title: "Deu problema?",
    items: [
      ["A câmera não abre.", "Libere a câmera para este site: toque no cadeado ao lado do endereço, procure Câmera e escolha Permitir. Depois recarregue a página. No iPhone, use o Safari. Feche outros apps que estejam usando a câmera, como chamadas de vídeo."],
      ["A câmera abre devagar.", "Na primeira vez ela demora um pouco mais, porque o app baixa os efeitos. Boa luz e internet ajudam. Se ficar travada, feche a câmera e abra de novo."],
      ["A foto saiu muito clara ou muito escura.", "A luz é ajustada sozinha. Se saiu clara demais com o flash, diminua o brilho da tela ou afaste um pouco o celular; se saiu escura, ligue o flash (raio) ou chegue perto de uma luz. A luz fica travada do clique até o fim do registro, então a foto sai como você viu na tela."],
      ["Não consigo publicar.", "Veja se está com internet. Se der erro, toque em tentar de novo: a foto continua guardada e não se perde. Você também pode usar Salvar sem publicar e publicar mais tarde."],
      ["Publiquei, mas não vejo no feed.", "Volte para a aba Feed. Se ainda não aparecer, feche e abra o app. Também confira em Meus cliques."],
      ["Os avisos não chegam.", "Em Perfil, confira se os botões estão ligados e se o navegador deixou as notificações. No iPhone, os avisos só funcionam se o app estiver adicionado à tela inicial."],
      ["O app não atualizou.", "Toque no botão de setas redondas no topo (ou em Atualizar o app agora, em Perfil). Ele busca a versão mais nova e recarrega. Uma bolinha dourada no botão avisa quando tem versão nova. Se mesmo assim nada mudar, feche o app por completo (deslize para fora na lista de apps) e abra de novo."],
      ["No iPhone, o app pediu meu nome de novo.", "O app da tela inicial do iPhone guarda os dados separados do Safari. Por isso, no iPhone, adicione o app à tela inicial primeiro e escreva seu nome só ao abrir pelo ícone. Se você já tinha entrado no Safari, o ícone novo costuma trazer seu nome sozinho; se pedir, é só escrever de novo. Fotos publicadas antes de instalar ficam no nome antigo."],
      ["Como coloco o app na tela inicial?", "No Android, toque em Adicionar à tela inicial no cartão que aparece ao entrar (ou no menu ⋮ do navegador). No iPhone, abra no Safari, toque em Compartilhar, depois em Adicionar à Tela de Início e em Adicionar. Assim o app abre em tela cheia e recebe os avisos."],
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
