# Roteiro de teste manual: voz

Para repetir a cada plano que mexe na voz (câmera e tela chegam nos Planos 4 e 5). Os testes
automáticos cobrem as regras puras (mutar e ensurdecer, lista de quem está em cada canal,
dispositivos salvos, atalho); este roteiro cobre o que só aparece com áudio de verdade.

## Montagem

1. Fones de ouvido. No mesmo PC, a caixa de som realimenta o microfone e vira eco.
2. Em terminais separados, na raiz do repositório:

   ```
   npm run livekit                          # LiveKit em ws://localhost:7880
   npm run dev -w @discordia/server         # API em http://localhost:4000
   npm run dev -w @discordia/desktop        # instância da Ana
   npm run dev:second -w @discordia/desktop # instância da Bia (perfil "b")
   ```

   Na primeira vez, `npm run livekit:download` baixa o LiveKit para `tools/`.

3. Ana e Bia logadas, as duas no mesmo servidor, que tem os canais de voz "Geral" e "Jogos".
   Quem é dono do servidor é a Ana.

Só uma das instâncias consegue o atalho global (o Windows não deixa dois programas
registrarem a mesma combinação). Na outra aparece o aviso "O atalho de mutar está em uso por
outro programa."; troque o atalho dela em Configurações de voz para testar o passo 3.

## Roteiro

| # | Ação | Esperado |
| --- | --- | --- |
| 1 | Ana clica em "Geral". | Em cerca de 1 s, a Ana aparece abaixo de "Geral" nas duas instâncias. O painel da Ana mostra "Voz conectada" e "Geral / <servidor>". A conversa aberta continua na tela (a rota não muda). |
| 2 | Bia clica em "Geral". Cada uma fala um pouco. | Uma ouve a outra. Quem fala ganha o anel verde no avatar, nas duas instâncias. |
| 3 | Bia muta pelo botão. Depois desmuta e muta pelo atalho (padrão Ctrl+Shift+M) com o app minimizado. | Nas duas vezes, a Ana vê o ícone de microfone cortado ao lado da Bia e deixa de ouvi-la. O botão de mutar da Bia fica marcado. |
| 4 | Bia (desmutada) ensurdece. Depois desensurdece. Repete partindo de mutada. | Ensurdecida, a Bia não ouve a Ana, o microfone dela muta e a Ana vê o fone cortado ao lado da Bia. Ao desensurdecer, o microfone volta ao estado de antes (desmutado ou mutado). Desmutar estando ensurdecida também desensurdece. |
| 5 | Durante a chamada, Bia troca o microfone e a saída de áudio em Configurações de voz. Sai e entra de novo. | A troca acontece sem sair da chamada. Ao entrar de novo, a escolha continua (fica salva no PC). |
| 6 | Bia clica em "Jogos". | A Bia sai de "Geral" e aparece em "Jogos", nas duas instâncias. Se estava mutada, continua mutada. |
| 7 | Fechar a instância da Bia pelo Gerenciador de Tarefas. | A Bia some da lista da Ana em até 1 min. |
| 8 | Com gente nos canais, reiniciar a API (Ctrl+C e `npm run dev -w @discordia/server`). | Quando o app reconecta, a lista de quem está em cada canal volta certa. |
| 9 | Bia entra em "Jogos". Ana (dona) apaga "Jogos". | A Bia sai da chamada com o aviso "O canal de voz foi apagado.". O canal some da lista. |
| 10 | No Windows, desligar o acesso ao microfone (Privacidade > Microfone) ou desconectar o microfone. Bia entra em "Geral". | A Bia entra mutada, com o aviso "Não foi possível usar o microfone. Você entrou mutado.". |
| 11 | Bia fecha a janela (X) durante a chamada. | Em alguns segundos, a Bia some do canal na instância da Ana. |
| 12 | Bia sai da conta (logout) durante a chamada. | A Ana deixa de ver a Bia no canal e o painel de voz da Bia desaparece. |
| 13 | Em Configurações, trocar o endereço da API para um que não responde (por exemplo `http://10.255.255.1:4000`) e reiniciar o app. | A janela abre em cerca de 3 s, sem ficar travada esperando a API. |
| 14 | Bia entra em "Geral" com o som de uma TV ligado ao fundo. Em Configurações de voz, deixa a supressão em GTCRN e liga a sensibilidade de entrada; sobe o controle até o ruído de fundo parar de passar. Depois desliga e liga o botão "Supressão de ruído" do painel. | A Ana ouve a Bia limpa, sem voz abafada. Com a sensibilidade mais alta, o ruído baixo some quando a Bia cala. O botão fica marcado quando ligado. A escolha continua ao entrar de novo. Limite conhecido: a TV ainda passa enquanto a Bia fala. |
| 15 | Gerar o app empacotado (`npm run build -w @discordia/desktop` e o instalador) e instalar. Repetir o passo 14 nele, com Bia e Ana em chamada. Se possível, testar também com a saída de áudio em 44,1 kHz (Painel de Som). | App empacotado: supressão de ruído funciona. A voz da Bia chega à Ana (nunca em silêncio), limpa e sem abafar, e a sensibilidade de entrada age. Sem erros de CSP no console. |

## Conferências extras

- O aviso aparece acima do painel de voz e tem um botão "Fechar aviso".
- O canal de voz atual fica destacado na lista.
- Fora de uma chamada, o Ctrl+Shift+M volta a funcionar nos outros programas (VS Code, Chrome).
- Em Configurações de voz, o campo "Atalho para mutar" aceita só combinações com Ctrl ou Alt
  e mostra o erro abaixo do campo se a combinação estiver em uso por outro programa.
