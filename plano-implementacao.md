# Implementação do CinePL

## Tarefa 1 — Hero editorial

- [x] Exibir Devoradores de Estrelas, Obsessão, Sterling Point, Backrooms Um Não-Lugar e Como Roubar um Banco nessa ordem.
- [x] Abrir Sterling Point como série, com seus episódios.
- [x] Manter a versão HD de Como Roubar um Banco, conforme aprovação.
- [x] Iniciar o trailer de Devoradores de Estrelas selecionado pelo usuário automaticamente sem som, com botão de volume no canto inferior direito. Os outros destaques usam a imagem estática.
- [x] Segurar o card enquanto o trailer carrega e toca. Ao rolar para baixo, interromper o vídeo, voltar à capa e retomar o avanço a cada quatro segundos. Usar a imagem fornecida de Backrooms com enquadramento completo.
- [x] Reduzir a altura e a borda visual do cabeçalho.

## Tarefa 2 — Top 10 Filmes e Séries

- [x] Reservar largura para os números 1 a 10 e manter as capas em uma coluna independente.
- [x] Posicionar os nomes abaixo das capas com quebra de linha.
- [x] Identificar posição e título no nome acessível do link.
- [x] Conferir as duas fileiras no navegador, incluindo o número 10 e nomes longos.

## Tarefa 3 — Favoritos no mobile

- [x] Fazer Favoritos e Todos abrirem a aba Canais, assim como SBT e Futebol.
- [x] Reposicionar a lista ao mudar o filtro e preservar a estrela como ação independente.
- [x] Conferir a navegação em Chromium e manter favoritos existentes.

## Tarefa 4 — Tela de abertura

- [x] Reduzir o mínimo de 2,5 para 1,5 segundo.
- [x] Preencher a abertura em tela inteira com object-cover e recorte centralizado nas bordas, conforme ajuste solicitado.
- [x] Manter recuperação de erro e limitar a espera da requisição de sessão a 12 segundos.
- [x] Usar a imagem vertical enviada na abertura mobile em retrato.

## Tarefa 5 — Duplicatas e capas

- [x] Exibir uma entrada de 8 em Istambul e reconhecer Bir Baskadir na busca.
- [x] Reunir episódios e fontes dos dois registros. Na carga verificada, a união contém sete episódios.
- [x] Preservar ambos os IDs antigos, IDs alternativos de episódios, favoritos e progresso. Cobrir essa compatibilidade em testes.
- [x] Reconhecer a variante digitada de 30 Dias de Noite 1 sem juntar sua sequência.
- [x] Corrigir as capas reutilizadas de A Dona, 30 Dias de Noite 1 e 2035 Dimensão Proibida com arquivos locais verificados. A Dona e A Dona do Pedaço continuam acessíveis como obras distintas.
- [x] Aplicar a deduplicação antes da paginação e no preenchimento dos rankings e da Home.

## Tarefa 6 — PWA e proporções

- [x] Adicionar manifesto, ícones de 192 e 512 px e vínculo do ícone iOS.
- [x] Registrar service worker em produção, com página offline e cache restrito aos arquivos estáticos enumerados.
- [x] Excluir API, mídia e requisições Range do cache. Manter ativação padrão do novo worker, que aguarda a liberação dos clientes anteriores.
- [x] Conferir manifesto, worker controlador e navegação offline no navegador local.
- [x] Conferir proporções de 320×568 até 2560×1080, retrato e paisagem. Ajustar altura dinâmica e áreas seguras dos players.
- [x] Ajustar campos para 16 px em dispositivos de toque, desativar ampliações decorativas das capas por toque e tratar áreas seguras do PWA. A ficha mobile apresenta o backdrop em 16:9 sem recortar a cena.
- [x] Verificar a navegação por toque no perfil WebKit do iPhone 11 Pro. As páginas verificadas mantiveram escala 1 em retrato e paisagem.

## Tarefa 7 — Tela cheia

- [x] Compartilhar a implementação nos players de VOD e TV ao vivo.
- [x] Usar tela cheia do contêiner quando suportada e apresentação nativa do vídeo quando disponível como alternativa.
- [x] Sincronizar o botão com entrada e saída reais, inclusive eventos nativos WebKit.
- [x] Testar a alternativa nativa e a recusa da API padrão com objetos simulados.
- [x] Verificar entrada e saída no Chromium e continuidade com vídeo de teste local.

## Tarefa 8 — Segurança e recuperação das fontes

- [x] Fixar a conexão do proxy nos endereços públicos validados por DNS, preservando hostname e TLS.
- [x] Verificar formato e assinatura das imagens externas, com fallback local para conteúdo recusado.
- [x] Limitar conexões simultâneas e leitura de listas, EPG e imagens por bytes e prazo.
- [x] Permitir nova tentativa de fontes com falha após 30 segundos, sem reingerir as fontes bem-sucedidas.
- [x] Expor estado do catálogo e atualizar Home e Canais durante recuperação em segundo plano.
- [x] Registrar as correções em segurança.md e boaspratica.md.

## Tarefa 9 — Verificação e entrega

- [x] Executar verificação de tipos, build e suíte automatizada. A suíte contém 26 testes.
- [x] Verificar as APIs do hero, da busca por alias e dos detalhes pelos dois IDs antigos.
- [x] Conferir o manifesto e a navegação offline em produção local, além de Chromium e WebKit sem erros JavaScript na Home.
- [x] Manter o preview atualizado em http://localhost:3000.

## Validação que exige equipamento ou hospedagem

- [ ] Instalar via HTTPS em Android e iPhone físicos e repetir rotação, controles nativos, áudio e reprodução dos provedores usados nesses aparelhos.
- [ ] Conferir atualização sobre uma instalação física existente e suas preferências salvas.

Esses cenários não foram executados em dispositivos físicos nesta sessão. Os relatórios e capturas da verificação automatizada ficam em .verification/. O build ainda emite aviso sobre o tamanho do bundle e sobre __dirname no carregador nativo futuro do Vite.

## Tarefa 10 — Retorno entre telas

- [x] Revisar todas as famílias de rotas e identificar telas sem retorno visível.
- [x] Adicionar Voltar no cabeçalho das páginas internas.
- [x] Manter Voltar e Início acessíveis em Canais ao Vivo no desktop e nas três abas mobile.
- [x] Tratar acesso direto e saída do player com destino interno quando não existe histórico.
- [x] Conferir retorno à página anterior, acessos diretos, Shorts e cabeçalhos em 1024, 1280 e 1366 px, além do perfil mobile do iPhone 11 Pro no WebKit.
