# Libras em Blood

Traduz português para glosa de Libras e mostra os gestos num avatar 3D. É uma
versão do `libras-server` (Node) escrita em [Blood](https://github.com/anomalyco/blood).

> **Os gestos são aproximações.** Não foram validados por um intérprete de Libras
> nem pela comunidade surda. O Blood ainda é pré-alfa: não use isto em produção.

A mesma tradução corre de três formas:

- **Página:** no navegador, em WebAssembly, sem servidor. O texto não sai do dispositivo.
- **Servidor:** um programa Linux, com a API e a página.
- **Linha de comando:** `libras "Eu não tenho férias."`

## Compilar

Precisa de Linux x86-64 (no Windows, WSL com Ubuntu 24.04), `clang`, `lld` e Blood 0.0.26.

```sh
sudo apt install clang lld curl git
curl -fsSL https://blood-lang.org/install.sh | sh -s -- --version 0.0.26
scripts/import-original.sh PASTA_DO_LIBRAS_SERVER   # avatar, gestos e dicionário
scripts/build.sh
```

O avatar e o dicionário completo não estão no repositório, porque as licenças
ainda não foram confirmadas. Sem eles, a página mostra só a glosa e usa
`public/example-dictionary.json`.

## Docker

Não precisa de instalar Blood nem Node. Funciona também no Docker Desktop para Windows.

```sh
docker build -t libras .
docker run --rm -p 127.0.0.1:4000:4000 libras        # http://localhost:4000
docker run --rm libras "Qual é o seu nome?"          # SEU NOME QUAL
```

Assim só o próprio computador lhe chega. Com `-p 4000:4000`, toda a rede chega.
Para usar outro dicionário, junte
`-v /caminho/dicionario.json:/data/d.json:ro -e DICTIONARY_PATH=/data/d.json`.

Se importou o avatar e o dicionário, eles ficam dentro da imagem: não a publique
sem confirmar as licenças.

## Usar

```sh
./libras                         # http://localhost:4000
./libras "Qual é o seu nome?"    # SEU NOME QUAL
```

| Variável | Por omissão | Para quê |
|---|---|---|
| `PORT` | `4000` | Porta |
| `HOST` | `127.0.0.1` | `0.0.0.0` aceita outras máquinas |
| `PUBLIC_DIR` | `public` | Página, avatar e gestos |
| `DICTIONARY_PATH` | `PUBLIC_DIR/dictionary.json` | Dicionário |
| `CORS_ORIGIN` | `http://localhost:3000` | Origem autorizada |

Para levar para outro servidor, copie `libras` e a pasta `public/`: não precisa de
Blood nem de Node. Precisa de glibc 2.34 ou mais recente (Ubuntu 22.04, Debian 12).
Se ficar exposto à internet, ponha o nginx ou o Caddy à frente, com HTTPS.

A página também funciona sozinha: basta publicar a pasta `public/` em qualquer
alojamento de ficheiros estáticos. O three.js vem de um CDN.

## API

| Pedido | Resposta |
|---|---|
| `GET /health` | `{"status":"ok","signs":18342}` |
| `GET /api/clips` | Gestos com animação |
| `GET /api/signs/:glosa` | Uma entrada do dicionário |
| `POST /api/translate` com `{"text":"..."}` | A tradução (até 2000 caracteres) |

## Código

- `core/`: a tradução. Sem acesso a ficheiros, rede ou relógio (`caps: []`).
- `app/`: servidor e linha de comando.
- `wasm/`: as funções que o JavaScript chama.
- `public/`: a página. `libras.js` fala com o WebAssembly e `avatar.js` com o three.js.

## Testes

```sh
blood test && blood check && blood lint
node --test tests/wasm.test.mjs
node tests/compare.mjs PASTA_DO_ORIGINAL URL_NODE URL_BLOOD
```

`compare.mjs` compara com o original: 38 904 comparações, incluindo todas as
palavras do dicionário, e 6 diferenças conhecidas:

- Um caminho malformado (`/%E0%A4%A`) ou que tenta sair da pasta (`/%2e%2e%2f…`)
  dá 400 em texto simples, sem CORS: a camada HTTP do Blood recusa-o antes da aplicação.
- `GET /api/signs/` sem glosa dá 404.
- Em JSON com o campo `text` repetido, conta o primeiro e não o último.
- Meio emoji (`"\ud83d"`) passa a `�`.

Também muda o formato da ETag, e a página inicial é nova.

## Medições

Num só computador, com o dicionário completo (18 342 gestos):

| | |
|---|---|
| Servidor: arranque até responder (mediana de 7) | 23 ms |
| Servidor: memória depois de arrancar | 13 MB |
| Programa | 1,2 MB |
| `libras.wasm` | 221 KB (79 KB com gzip) |
| Dicionário | 3,1 MB (784 KB com gzip) |
| Navegador: compilar e carregar o dicionário (mediana de 7) | 31 ms |
| Navegador: traduzir uma frase curta | 0,03 ms |

O servidor não comprime as respostas. Não há comparação de velocidade com o Node,
porque os dois não correram no mesmo sistema.
