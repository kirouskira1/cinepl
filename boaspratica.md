# Auditoria de boas práticas do CinePL

As mudanças incluem correções de identidade, apresentação, navegação, recuperação de rede e reprodução. Foram preservados os dados locais existentes por compatibilidade de IDs e de títulos alternativos. A suíte automatizada contém 26 testes, incluindo regressões específicas desta implementação.

| Área | Implementação |
|---|---|
| Identidade de obras | Aliases explícitos identificam variantes confirmadas. A busca e a paginação exibem uma entrada por identidade. Os detalhes continuam resolvendo os dois IDs antigos e reúnem episódios e opções de mídia. |
| Favoritos e progresso | A leitura reconhece aliases e conserva o ID salvo. A seleção de episódios considera IDs legados e a conclusão de uma obra remove também o progresso associado ao alias. |
| Metadados | Capas locais corrigem o reaproveitamento de imagens nos casos citados. A Dona e A Dona do Pedaço mantêm seus episódios individuais. |
| Hero e rankings | Seleção editorial ordenada, avanço a cada quatro segundos nas capas estáticas, pausa durante o trailer e retorno à capa ao rolar para baixo, com início sem som e controle de volume, série com destino próprio e números com largura reservada. Links anunciam posição e título. |
| Mobile | Seleção de Favoritos muda filtro e aba. A abertura preenche a tela com recorte centralizado por um mínimo de 1,5 segundo. Players usam altura dinâmica e áreas seguras. |
| Recuperação de rede | Fontes bem-sucedidas são preservadas e falhas podem ser repetidas após 30 segundos. O endpoint de estado não expõe URLs de reprodução. Home e Canais atualizam quando novas fontes chegam. |
| Reprodução | Tela cheia compartilhada, estado derivado de eventos reais e alternativa nativa de vídeo. A proteção do proxy preserva Range, HLS e cancelamento. |
| PWA | Manifesto, ícones, worker em produção e página offline. A ativação segue o ciclo padrão do service worker para respeitar clientes em uso. |

## Verificação

- Verificação TypeScript e build concluídos.
- 26 testes automatizados aprovados, com casos de DNS, assinatura de imagens, limites de transferência, recuperação das listas, aliases, favoritos, progresso e alternativa de tela cheia.
- Home conferida em seis resoluções, de 320×568 até 2560×1080, sem rolagem horizontal acidental.
- Chromium e WebKit usados para verificar a interface. O relatório de manifesto não apresentou erros.
- Relatórios e capturas estão em .verification/. A verificação de tela cheia usa também um vídeo gerado localmente para observar continuidade sem depender de um provedor externo.

## Validação restante e observações

Instalação via HTTPS em Android e iPhone físicos, apresentação nativa de mídia nesses aparelhos e atualização sobre instalação física existente continuam sem execução nesta sessão. A emulação WebKit complementa essa validação. O build emite avisos sobre o tamanho do bundle e o uso existente de __dirname na configuração Vite.

## Origem das capas corrigidas

A capa de A Dona veio dos metadados de Soy tu dueña no TVmaze. As capas de 30 Dias de Noite e 2035 vieram das fichas do Omelete. Os arquivos são servidos localmente para conservar a correção quando o catálogo remoto repetir a arte equivocada.

[TVmaze — Soy tu dueña](https://www.tvmaze.com/shows/89420/soy-tu-duena), [Omelete — 30 Dias de Noite](https://www.omelete.com.br/filmes/ficha/30-dias-de-noite), [Omelete — 2035 Dimensão Proibida](https://www.omelete.com.br/filmes/ficha/2035-dimensao-proibida).

O trailer do primeiro destaque usa o vídeo indicado pelo usuário. A API do YouTube controla o som sem recarregar o vídeo. O teste do embed real confirmou reprodução sem som e ativação do áudio pelo botão.

[Trailer selecionado](https://www.youtube.com/watch?v=44FQc8r_8QE).

## Ajustes para iPhone 11 Pro

A abertura em retrato usa a imagem vertical enviada. Campos e seletores usam fonte mínima de 16 px em telas de toque para reduzir o zoom de foco do iOS. O layout usa text-size-adjust de 100%, mantém a largura da janela e respeita as áreas seguras. As capas não ampliam por hover em dispositivos de toque, e a ficha apresenta a cena inteira no mobile. O gesto de pinça continua disponível.

No perfil emulado do iPhone 11 Pro no WebKit, navegar por capas, busca, canais, Minha Lista e catálogo manteve escala 1 e largura de 375 px em retrato. A rotação para 812×375 manteve escala 1. A reprodução real do trailer foi verificada no Chromium. Os relatórios estão em .verification/iphone11-update.json. Os testes físicos de instalação e interação no aparelho continuam fora do ambiente desta sessão.

## Revisão da navegação

Todas as famílias de telas internas foram verificadas. O cabeçalho comum oferece um botão Voltar nas páginas internas. Em Canais ao Vivo, uma barra própria mostra Voltar e Início em desktop e mobile, acima do player e das três abas. A disposição considera as áreas seguras e o espaço disponível para a lista de canais.

| Família de telas | Retorno disponível |
|---|---|
| Catálogo, busca, Minha Lista e plataformas | Botão Voltar no cabeçalho e acesso ao início |
| Fichas de filmes, séries, animes e links compartilhados | Botão Voltar no cabeçalho, inclusive em carregamento e erro |
| Canais ao vivo | Voltar e Início permanentes nas abas Categorias, Canais e Guia |
| Canais grátis, lista de Shorts e futebol | Cabeçalho comum com Voltar |
| Liga, equipe e partida | Cabeçalho comum e retorno explícito para Futebol |
| Detalhe de Shorts | Retorno existente para a lista de Shorts |
| Player de filme ou série | Voltar preserva o encerramento da sessão e usa a ficha como destino quando falta histórico |
| Player ao vivo | Voltar usa Canais como destino quando falta histórico |

O retorno consulta o índice do histórico do BrowserRouter. No acesso direto sem uma entrada anterior do app, usa um destino interno definido. Abrir os aliases do player sem uma mídia também retorna ao início. A verificação em Chromium e WebKit está em .verification/navigation.json, com capturas dos canais em desktop e mobile.

Na navegação rápida do teste mobile, o WebKit registrou avisos ao interromper requisições pendentes da Home. A contraprova aguardando o carregamento retornou HTTP 200 e nenhum aviso. Os resultados das duas execuções foram preservados no relatório de navegação.
