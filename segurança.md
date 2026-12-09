# Auditoria de segurança do CinePL

A revisão identificou quatro pontos no proxy e no carregamento das fontes. As correções abaixo foram aplicadas. O escopo incluiu código e testes locais. Infraestrutura externa e análise completa de dependências transitivas exigem uma revisão própria.

| Achado | Correção aplicada | Evidência |
|---|---|---|
| O destino verificado por DNS podia divergir do usado na conexão | openUpstreamStream fornece ao cliente HTTP somente os endereços públicos previamente validados, mantendo hostname, SNI e validação TLS. A verificação se repete nos redirecionamentos. | Teste simula troca de resolução para endereço local e confirma uso do endereço público validado. |
| O proxy de imagens aceitava SVG externo sob a origem do app | São aceitos PNG, JPEG, WebP, GIF e AVIF com assinatura compatível. Conteúdo recusado recebe monograma local. O servidor envia nosniff. | Teste verifica assinatura válida, SVG ativo e formato declarado divergente. |
| Faltava orçamento de conexões do proxy | Limite de 32 conexões por endereço de cliente e 256 por processo, compartilhado por imagens e streams. Liberação ocorre uma vez ao terminar ou desconectar. Recusa usa 429 com Retry-After. | Revisão do middleware createProxyConcurrencyLimit. Esses limites são locais ao processo. |
| Listas eram limitadas depois da leitura integral e o prazo terminava nos cabeçalhos | fetchRemoteBytes conta bytes durante a leitura e mantém prazo até o fim do corpo. Listas têm limite de 25 MiB e EPG de 40 MiB. A descompressão continua limitada. Imagens têm limite de 8 MiB e prazo de 10 s. Streams têm prazo de inatividade no corpo. | Testes com servidor local verificam corpo excessivo, corpo lento e transferência válida. |

## Proteções preservadas

- [x] Restrição de protocolos e endereços privados, incluindo verificação após redirecionamentos.
- [x] Reescrita das referências HLS e encaminhamento de Range, Content-Range e Accept-Ranges.
- [x] Cancelamento de upstream quando o cliente desconecta e transmissão com backpressure.
- [x] Cache do service worker restrito a arquivos próprios enumerados. API, respostas parciais e mídia permanecem fora do cache.
- [x] Ocultação do cabeçalho X-Powered-By e política de referência strict-origin-when-cross-origin.

## Limites da auditoria

Os testes cobrem regras de proxy, resolução controlada, formatos e recuperação das fontes. A revisão não mede capacidade em carga de produção nem configura cotas distribuídas entre múltiplas instâncias. Novas regras de limitação na hospedagem devem considerar o número de segmentos simultâneos e os clientes atendidos pelo mesmo endereço de rede.
