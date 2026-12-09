# CinePL

Aplicação de filmes, séries e TV ao vivo com catálogos selecionados e player integrado.

## Executar localmente

Requer Node.js compatível com Vite 8.

```bash
npm ci
npm run dev
```

Acesse `http://localhost:3000`. A página de canais fica em `/channels`.

O servidor Express em `server.ts` fornece a API e o aplicativo. A porta pode ser alterada pela variável `PORT`. Os catálogos locais ficam em `data/curated`.

## Vercel

Importe a raiz deste repositório como projeto Vite. O `vercel.json` publica o frontend de `dist`, direciona `/api/*` para a função Express em `api/index.ts` e encaminha as demais rotas para o aplicativo. Os arquivos de `data/` são incluídos na função para manter os catálogos locais disponíveis.

## Verificação

```bash
npm run lint
npm test
npm run build
```
