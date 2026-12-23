O im done mostra quais das suas sessões do Paseo estão realmente concluídas e depois as arquiva junto com o workspace, a partir de um único cartão com caixas de seleção. O cartão lista esta sessão, os subagentes dela, as outras sessões do workspace e o próprio workspace; regras fixas seguram o que ainda está ocupado ou esperando, e a IA lê o último turno das sessões que passam por elas e diz se o trabalho foi concluído.

## Como funciona

Abra o cartão pela etiqueta “im done” acima do campo de mensagem, com ⌘⇧. no macOS (Ctrl+Shift+. no Windows e no Linux) ou por “Abrir im done” na Central de comandos. Ele se abre no fim do chat. No navegador e no app para desktop, ao abrir pelo teclado ou pela Central de comandos o foco vai para Arquivar, então Enter pressiona o botão. Escape recolhe o cartão e mantém o texto que você digitou.

O cartão primeiro aplica regras fixas e depois pergunta à IA sobre esta sessão e as outras sessões que passam por elas. Os subagentes não são lidos.

- Esta sessão sempre começa marcada. A linha abaixo do título diz se ela parece concluída. Essa linha apenas avisa: o arquivamento nunca é impedido.
- Um subagente vai junto com a sessão dele, porque o Paseo o arquiva com ela. Ele fica marcado e travado enquanto a sessão estiver marcada. Um subagente aberto em uma aba própria é escolhido à parte.
- Outra sessão começa desmarcada quando ainda está trabalhando (um turno em execução, mensagens na fila, trabalho em segundo plano ou agentes que ela espera), aguarda uma permissão, parou com um erro, você conversou com ela hoje ou o workspace dela tem um pull request aberto. Ela também começa desmarcada quando o último turno não terminou, a última resposta pergunta algo a você ou diz que espera uma revisão, ou você pediu para esperar. As demais começam marcadas só quando a IA diz que estão concluídas.
- O workspace começa marcado só quando é um worktree, não está fixado, não tem batimento nem pull request aberto e todas as sessões dele foram consideradas concluídas. Um subagente não é lido, então basta não ter trabalho em andamento nem erro.

### Arquivar

Um toque arquiva o que está marcado. É preciso um segundo toque em até 5 segundos quando o workspace está incluído, quando algo marcado ainda está trabalhando ou não foi considerado concluído, ou quando o campo de mensagem desta sessão tem texto não enviado. O botão diz qual é o caso. Enquanto a IA ainda lê esta sessão, um toque basta para arquivá-la. Arquivar uma sessão que ainda está trabalhando interrompe o turno atual dela. Se algo marcado mudou depois que a lista foi lida, nada é arquivado e a lista é lida de novo.

Arquivar o workspace arquiva todas as sessões dele e fecha os terminais. O Paseo remove a pasta de um worktree criado por ele e mantém a branch; qualquer outra pasta fica. A linha do workspace diz qual é o caso e mostra terminais abertos, alterações sem commit e commits sem push.

O im done nunca força o arquivamento das suas sessões nem do seu workspace. Quando o Paseo ou outro plugin emite um aviso ao arquivar o workspace, ou esse arquivamento falha, o cartão mostra o motivo e oferece “Arquivar só as sessões”.

Uma sessão arquivada volta quando você envia uma mensagem a ela. Um workspace arquivado pode ser restaurado em Arquivados no app para desktop.

### Excluir

“Excluir…” abre uma etapa separada para remover sessões de vez. Esta sessão começa selecionada só quando foi considerada concluída; as outras você escolhe. Não é possível excluir uma sessão com trabalho em andamento. Excluir sempre exige dois toques e não dá para desfazer. Workspaces e projetos não podem ser excluídos aqui.

## Requisitos

- Paseo 0.22.0 ou posterior.
- Para a avaliação da IA, um provedor que esteja pronto no Paseo. O Claude é usado primeiro. Sem um provedor utilizável, o cartão continua funcionando e as outras sessões começam desmarcadas.
- Para excluir, o comando `paseo` no computador que executa o daemon. Sem ele, “Excluir…” fica desativado.

## Configurações

Configurações > Plugins > im done:

- Linhas do cartão: “Esta sessão”, “Os subagentes dela”, “Outras sessões do workspace” e “O workspace”. Uma linha oculta ainda é arquivada com a linha que a contém, e essa linha informa isso.
- “Avaliar esta sessão”: quando desativado, esta sessão não é lida, e só trabalho em andamento gera aviso. A linha do workspace então a considera concluída, a menos que ainda haja trabalho em andamento.

## O que a IA lê e para onde vai

Abrir o cartão inicia um agente em segundo plano quando há alguma sessão para ler. De cada sessão ele recebe o título, o final da sua última mensagem (até 400 caracteres) e o final do texto do assistente depois dela (até 1.500 caracteres), sem a saída das ferramentas. Esse texto vai para o provedor que executa o agente. O im done não envia nada para nenhum outro lugar e não grava o conteúdo das sessões no log.

- Provedor: o Claude quando está pronto; caso contrário, outro provedor integrado que esteja pronto e tenha um modo somente leitura. O Codex não tem esse modo hoje, então não é usado, nem os provedores adicionados manualmente. É usado o modelo pequeno do provedor quando houver; caso contrário, o modelo padrão. Isso consome a sua conta nesse provedor.
- O Claude é executado sem nenhuma ferramenta, sem servidores MCP e sem os seus arquivos de configuração, portanto seus hooks, plugins e CLAUDE.md não são carregados.
- Outro provedor é executado no modo somente leitura, e toda permissão que ele pedir é negada. Ainda assim, ele pode conseguir ler arquivos do computador sem perguntar.
- O agente é executado em um workspace próprio em segundo plano, sobre uma pasta vazia dentro da pasta principal do Paseo. Esse workspace é arquivado quando a resposta chega, quando você recolhe o cartão ou após 60 segundos sem resposta.

As avaliações ficam na memória até o plugin reiniciar, então abrir o cartão de novo não envia à IA uma sessão que não mudou. Uma leitura que falhou não é guardada.

## Limites

- A IA pode errar. Confira as linhas marcadas antes de arquivar.
- No máximo 30 sessões são lidas por vez: primeiro esta, depois as de conversa mais recente. As demais começam desmarcadas.
- No máximo 200 sessões são listadas. Quando há mais, o workspace nunca começa marcado.
- As regras fixas para “você pediu para esperar” e “espera uma revisão” só reconhecem expressões em inglês e coreano. Em outros idiomas, apenas a IA pode perceber.
- Enquanto a IA lê, um workspace chamado “im done” aparece na barra lateral se “Mostrar espaços em segundo plano” estiver ativado.
- Um login do Claude que só existe em um arquivo de configuração do Claude, como um auxiliar de chave de API, não fica disponível para o agente leitor.
- Um turno que começar no instante entre a última verificação e a exclusão é interrompido e excluído com a sessão.
