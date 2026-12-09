# Roteiro de teste manual: cargos, imagens e mini perfil

Para repetir a cada plano que mexe em cargos, imagens do servidor e do perfil, ou no mini
perfil. Os testes automáticos cobrem as regras puras (cor do cargo mais alto, contraste no tema
escuro, reordenação, cargos que a pessoa tem e não tem) e a API (só o dono escreve, limites,
validação das imagens); este roteiro cobre o que só aparece com duas pessoas usando o app.

## Montagem

1. Em terminais separados, na raiz do repositório:

   ```
   npm run dev -w @discordia/server         # API em http://localhost:4000
   npm run dev -w @discordia/desktop        # instância da Ana
   npm run dev:second -w @discordia/desktop # instância da Bia (perfil "b")
   ```

2. Ana e Bia logadas, cada uma numa janela, lado a lado.
3. Três imagens à mão: um PNG ou JPEG pequeno (até 2 MB), uma imagem larga para banner
   (até 4 MB) e um arquivo que não é imagem renomeado para `.png`.

## Roteiro

| # | Ação | Esperado |
| --- | --- | --- |
| 1 | Ana clica em "Criar servidor", dá um nome e escolhe a imagem pequena em "Imagem do servidor (opcional)". Cria. | O servidor aparece na barra da esquerda com a imagem, no lugar da inicial. |
| 2 | Ana convida a Bia, que entra no servidor. Ana abre "Configurações do servidor" > "Visão geral" e troca a imagem. Depois tenta o arquivo falso. Depois remove a imagem. | A troca aparece na hora também na barra da Bia. O arquivo falso mostra um erro e não muda nada. Ao remover, volta a inicial nas duas janelas. |
| 3 | Bia abre "Seu perfil", escolhe o banner largo e salva. Depois remove o banner. | Nada quebra no perfil. O banner aparece no mini perfil da Bia (passo 7) e, ao remover, volta a cor lisa. |
| 4 | Ana abre a aba "Cargos" e cria três cargos: "Admin" (vermelho), "Jogador" (verde) e "Sem cor" (sem cor). | Os três aparecem na lista, o último criado no topo. A Bia não vê nada mudar ainda. |
| 5 | Ana reordena os cargos arrastando e também com os botões "Subir"/"Descer" (pelo teclado, Tab e Enter). Deixa a ordem: Admin, Jogador, Sem cor. | A ordem muda na hora e continua igual ao fechar e abrir as configurações. |
| 6 | Na seção "Membros" de "Jogador", Ana marca a Bia. Depois, na de "Admin", marca a Bia também. | Nas duas janelas, o nome da Bia fica verde e depois vermelho (o cargo mais alto com cor) em três lugares: na lista de membros, no autor das mensagens dela (inclusive as antigas) e na lista de quem está no canal de voz (Bia entra num canal de voz para conferir). |
| 7 | Bia clica no nome da Ana na lista de membros, no autor de uma mensagem da Ana e na Ana dentro do canal de voz. | Em cada lugar abre o mini perfil ao lado de quem foi clicado (ou do outro lado, se não couber): banner ou cor lisa, foto com o ponto de presença, nome na cor do cargo, "Online" e a seção "Cargos" com bolinhas de cor (ou "Sem cargos"). Clicar fora ou apertar Esc fecha. Clicar no mesmo nome de novo também fecha. |
| 8 | Bia, só pelo teclado: Tab até um nome na lista de membros, Enter, Esc. | O perfil abre com o foco nele (o leitor de tela anuncia "Perfil de …"). Esc fecha e o foco volta ao nome. |
| 9 | Bia abre o mini perfil de alguém e o próprio. | Não há "×" nos cargos nem o botão "Adicionar cargo": só o dono mexe. |
| 10 | Ana abre o mini perfil da Bia. Clica em "Adicionar cargo", escolhe "Sem cor". Depois clica no "×" de "Admin". | A lista mostra só os cargos que a Bia ainda não tem. O cargo dado aparece nos chips e o tirado some, na hora também na janela da Bia. Sem "Admin", o nome da Bia fica verde (Jogador). |
| 11 | Ana repete o passo 10 só pelo teclado (Tab, Enter). | Depois de dar um cargo, o foco volta a "Adicionar cargo". Depois de tirar, o foco fica no perfil (não se perde). |
| 12 | Com o mini perfil da Bia aberto na janela da Ana, parar a API (Ctrl+C) e tentar dar ou tirar um cargo. Depois subir a API de novo. | Aparece um erro dentro do próprio perfil ("Não foi possível dar o cargo a Bia." ou "Não foi possível tirar o cargo de Bia."). Nada muda nos chips. |
| 13 | Ana apaga o cargo "Jogador" (a confirmação diz quantas pessoas o têm). | O nome da Bia volta na hora para a cor padrão nas duas janelas (ela não tem mais cargo com cor) e "Jogador" some do mini perfil dela. |

## Conferências extras

- O dono aparece com a coroa ao lado do nome na lista de membros, também com cargo colorido.
- Offline, o nome colorido não é apagado (para manter o contraste); o ponto de presença do avatar mostra que a pessoa está offline.
- Uma cor de cargo bem escura (por exemplo `#202020`) ainda fica legível no nome, clareada.
- Perto da borda direita da janela (lista de membros), o mini perfil abre do lado esquerdo do
  nome; perto do fim da tela, abre para cima. No canto de baixo à direita (membro offline no fim
  da lista), abre à esquerda e para cima, sem sair da tela.
- Opcional, só no banco (não há rota nem tela para sair ou expulsar): apagar a linha de `Member` da
  Bia e conferir que as mensagens antigas dela aparecem como "Usuário removido", na cor padrão e sem
  abrir perfil.
- Arrastar uma linha de cargo para os campos "Nome do cargo" ou "Hex" não cola nada neles.
- Nas mensagens, só a primeira de um grupo tem nome e foto clicáveis.
