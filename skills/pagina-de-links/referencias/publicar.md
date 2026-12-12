# Publicar a página com login

Só depois do "sim" ao aviso, dos testes sem falha, da lista "Antes de publicar" e de um novo "sim" para publicar.

Um passo por vez: explicar, esperar a pessoa confirmar, seguir. Quem cria conta, digita senha, aceita termos e autoriza acesso é sempre a pessoa, no navegador dela. As telas mudam de nome com o tempo: se um menu não estiver onde está escrito aqui, olhar com a pessoa o que aparece, sem adivinhar.

O modelo usa a Cloudflare. Este uso costuma caber no plano gratuito, mas os limites mudam: a pessoa confere na página de preços antes de criar a conta.

## 1. Conta (a pessoa faz)

1. Criar a conta em `dash.cloudflare.com`, com um e-mail dela ou da empresa.
2. Confirmar o e-mail.
3. No perfil, ligar a **verificação em duas etapas** e guardar os códigos de recuperação.

## 2. Ligar este computador à conta

Dentro da pasta do projeto:

```bash
npx wrangler login
```

O navegador abre e **a pessoa** entra e autoriza. Nenhum token é copiado. Em computador emprestado, rodar `npx wrangler logout` no fim.

Conferir com `npx wrangler whoami` se a conta é a certa.

## 3. Criar o banco

`<nome>` é o que está em `name`, no arquivo `wrangler.toml`.

```bash
npx wrangler d1 create <nome>
```

O comando mostra um `database_id`. Trocar, no `wrangler.toml`, `database_id = "local"` por esse valor. Se o comando oferecer alterar o arquivo sozinho, responder não, para não duplicar o bloco. Esse ID não é segredo.

Criar as tabelas e os botões iniciais:

```bash
npx wrangler d1 migrations apply DB --remote
```

## 4. Colocar no ar

```bash
npx wrangler deploy
```

Na primeira vez, a Cloudflare pode pedir um nome para o endereço gratuito da conta, que fica no formato `<nome>.<conta>.workers.dev`. A pessoa escolhe. Anotar o endereço que o comando mostra no fim.

Neste momento a página já abre e o painel existe, mas ninguém entra: ainda não há chave nem senha.

## 5. Chave do primeiro acesso (a pessoa faz)

1. No painel da Cloudflare, abrir **Workers e Pages**, o projeto, **Configurações**, **Variáveis e segredos**, **Adicionar**.
2. Tipo **Segredo**, nome `CHAVE_ADMIN`, valor: uma frase com 20 caracteres ou mais que ninguém adivinhe.
3. Salvar e publicar a mudança.

A frase não passa pela conversa nem por arquivo.

## 6. Criar o login (a pessoa faz)

1. Abrir `https://endereco-do-site/admin`.
2. Digitar a chave do passo 5, o e-mail e uma senha nova de 12 caracteres ou mais.
3. O painel abre. A chave não funciona uma segunda vez: apagar o segredo `CHAVE_ADMIN` no painel da Cloudflare.

## 7. Conferir

Rodar a lista "Depois de publicar" de `seguranca.md`, começando por:

```bash
node testes/seguranca.mjs --producao https://endereco-do-site
```

## Mudanças depois

- **Botões, cores, nome, frase e senha**: pelo painel, sem publicar de novo.
- **Foto**: trocar o arquivo em `public/estatico/`, com o mesmo nome e o mesmo formato, e rodar `npx wrangler deploy`.
- **Código**: mudar, rodar `npm run testar` e só então `npx wrangler deploy`.

Depois de publicado, quem manda é o banco. Gerar o projeto de novo a partir do `dados.json` não atualiza o site no ar.

## Domínio próprio

Precisa do domínio ativo na mesma conta da Cloudflare. No `wrangler.toml`, trocar `workers_dev` para `false`, ativar a linha `routes` com o endereço sem `www` e publicar de novo. Mexer no endereço de um domínio que já tem site ou e-mail pode derrubar os dois: pedir ajuda técnica.

## Tirar do ar

No painel da Cloudflare, abrir o projeto e, em **Configurações**, desligar o endereço `workers.dev` e os domínios. Apagar o projeto e o banco é definitivo: só com pedido claro da pessoa.
