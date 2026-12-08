# Cargos, imagem do servidor e mini perfil: design

Data: 2026-12-07. Complementa o spec principal (`2026-12-06-discordia-design.md`).

## Intenção

O dono quer deixar o servidor com cara de Discord:
- o servidor tem imagem;
- o dono cria cargos coloridos e dá esses cargos aos amigos;
- clicar numa pessoa abre um mini perfil com banner, foto, nome e cargos.

É identidade visual do grupo, não controle de acesso. Nas palavras do usuário: "isso é coisa visual". O público é o usuário e até uns 10 amigos.

## Objetivos

1. **Imagem do servidor:**
   - escolhida, opcionalmente, no diálogo "Criar servidor";
   - trocada ou removida depois, pelo dono, nas configurações do servidor;
   - aparece na barra de servidores no lugar da inicial.
2. **Banner do perfil:**
   - cada pessoa envia uma imagem de banner no próprio perfil, ao lado da foto;
   - sem banner, aparece uma cor lisa do tema;
   - o banner é da pessoa e vale em todos os servidores.
3. **Cargos, como no Discord (opção A, escolhida pelo usuário):**
   - nas configurações do servidor, aba "Cargos", o dono cria, renomeia, recolore, reordena e apaga cargos;
   - cada cargo tem nome, cor opcional e posição;
   - o dono atribui e remove cargos dos membros, e uma pessoa pode ter vários cargos;
   - o nome da pessoa aparece com a cor do cargo mais alto (maior posição) que tenha cor:
     - na lista de membros;
     - no autor das mensagens;
     - na lista de quem está no canal de voz;
     - sem cargo com cor, o nome usa a cor padrão.
4. **Mini perfil:**
   - abre ao clicar no nome ou na foto de alguém:
     - na lista de membros;
     - no autor de uma mensagem;
     - na lista de quem está num canal de voz;
   - mostra o banner, a foto, o nome, se está online e os cargos, cada um com uma bolinha da sua cor;
   - o dono do servidor pode acrescentar e tirar cargos ali mesmo, como no Discord.
5. **Tempo real:** toda mudança aparece na hora para os outros membros, sem recarregar:
   - imagem do servidor;
   - banner;
   - cargos;
   - atribuições.

## Não-objetivos

- **Permissões por cargo.** Dono e membro continuam sendo os únicos papéis com efeito (spec 6.4). Um cargo não libera nem bloqueia nada. O não-objetivo do spec principal muda para "cargos **com permissões**".
- Agrupar a lista de membros por cargo (os "cargos exibidos separadamente" do Discord).
- Ícone ou emoji no cargo, cargo mencionável, `@cargo` no chat.
- Modelos de servidor ao criar, descrição do servidor, privacidade.
- Banner animado (GIF) e banner por servidor.
- Bio ou "sobre mim" no mini perfil.

## Anti-objetivos

- **Membro comum conseguir criar, editar ou atribuir cargo.** Toda escrita de cargo é só do dono, checada na API. A interface escondendo o botão não basta.
- **Imagem que não é imagem ou é maior que o limite.** O upload é validado pelos bytes iniciais, como os avatares (spec 6.13).
- **Mudança que só aparece depois de recarregar o app.**

## Restrições

- **Imagens:** as do servidor e do banner seguem o caminho dos avatares (spec 6.13):
  - PNG, JPEG ou WebP;
  - validados pelos bytes iniciais (`imageType.ts`);
  - gravados na pasta `uploads` e servidos como estático;
  - a imagem do servidor tem até **2 MB**, como o avatar;
  - o banner tem até **4 MB** (minha decisão: o banner é maior que uma foto quadrada).
- **Banco:** precisa de uma migração nova:
  - tabela de cargos;
  - tabela de atribuição membro-cargo;
  - `User.bannerPath`;
  - `Server.iconPath` já existe e hoje não é usado.

  Apagar o servidor apaga os cargos. Apagar o cargo apaga as atribuições. Um membro que sai perde as dele.
- **Cor:** `#RRGGBB` ou nenhuma. No mini perfil, o nome colorido tem que continuar legível no tema escuro, e o desenho fica com quem implementa.
- **Limites (minha decisão):**
  - até **50 cargos** por servidor;
  - nome do cargo com 1 a 32 caracteres, sem espaços nas pontas;
  - nomes repetidos são permitidos, como no Discord.
- **Interface:** em pt-BR. Código e identificadores em inglês. Commits sem nenhuma menção ao Claude.
- **Contratos:** ficam em `packages/shared`, com zod, como os demais. Os membros (`memberView`) passam a trazer os ids dos cargos. O servidor (`serverSummary`) passa a trazer `iconUrl`. O usuário público (`publicUser`) passa a trazer `bannerUrl`.

## Abordagens consideradas

- **A) Vários cargos por pessoa, ordenados, com cor do mais alto (escolhida).** É o modelo do Discord. Custa mais interface: ordenação e atribuição múltipla.
- **B) Um cargo por pessoa.** É mais simples, mas não deixa somar papéis, como "Moderador" e "Jogador de CS", e mudar para A depois exige migração. O usuário escolheu A.

## O que o usuário decidiu

- Cargos são visuais, sem permissões.
- O dono cria cargos e os atribui nas configurações do servidor.
- O mini perfil tem banner, foto, nome e cargos.
- Os cargos têm cor e o nome aparece colorido, igual ao Discord.
- Opção A: vários cargos por pessoa.
- O servidor ganha imagem.

## Minhas decisões, para o usuário revisar

1. O banner é uma imagem por pessoa, com até 4 MB, e sem banner aparece uma cor lisa do tema.
2. Até 50 cargos por servidor. Nome com 1 a 32 caracteres, repetição permitida.
3. A reordenação funciona arrastando e também por botões "subir/descer", para teclado e leitor de tela.
4. O dono também pode dar e tirar cargos pelo mini perfil, não só na aba Cargos.
5. O dono pode dar cargos a si mesmo. O dono não ganha cargo automático, mas aparece com uma coroa ao lado do nome na lista de membros (sinal visual, sem regra nova).
6. Sem cargo com cor, o nome aparece na cor padrão de hoje.
7. Apagar um cargo pede confirmação e diz quantas pessoas o têm.

## Fica a cargo de quem implementa

- A forma exata dos eventos de tempo real: um evento com a lista inteira de cargos do servidor, ou eventos por mudança.
- As rotas da API e a forma de guardar a posição. A reordenação muda várias posições de uma vez, e o resultado precisa ser consistente para todos.
- O desenho do mini perfil e da aba Cargos, seguindo o tema atual. A escolha de cor pode ter paleta mais campo hex.
- Como o mini perfil se posiciona: ao lado de quem foi clicado, fecha com Esc e com clique fora, e o foco é tratado direito.
- Recorte e redimensionamento das imagens (opcional; ao menos `object-cover` na exibição).
- A ordem em relação aos planos de câmera, tela e bandeja. Este trabalho mexe em configurações do servidor, membros, chat e perfil, e pouco na voz.

## Pontos levantados pelo revisor (decididos por mim)

1. **Mini perfil:** qualquer membro abre o de qualquer pessoa e vê banner, foto, nome, se está online e cargos. Os controles de dar e tirar cargo aparecem só para o dono.
2. **Cor do nome:** é calculada no app a partir da lista de membros e cargos do servidor. Ela muda na hora, inclusive em mensagens antigas. Quem saiu do servidor aparece na cor padrão. O histórico não guarda a cor da época.
3. **Saída do servidor:** quem sai, ou é removido, perde os cargos. Se voltar, começa sem nenhum, como no Discord. Na prática, a atribuição fica presa ao registro de membro e é apagada junto com ele.
4. **Tempo real:**
   - Qualquer mudança nos cargos (criar, editar, reordenar, apagar) envia a lista inteira de cargos do servidor, já ordenada por posição.
   - Atribuir ou tirar um cargo envia os novos cargos daquele membro.
   - Quando um cargo é apagado, o app descarta, nos membros, os ids que não existem mais.
5. **Ordem:** a API sempre devolve os cargos ordenados por posição. Os ids de cargo de cada membro seguem a mesma ordem.
6. **Arquivos:** a imagem do servidor vai em `uploads/icons/` e o banner em `uploads/banners/`. A imagem antiga é apagada ao trocar, como já acontece com o avatar.
7. **Imagem ao criar o servidor:** o servidor é criado primeiro, e a imagem sobe numa segunda chamada. Se o envio da imagem falhar, o servidor continua criado e aparece um aviso.
8. **Coroa do dono:** aparece só na lista de membros.
