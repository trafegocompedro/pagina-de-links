---
name: pagina-de-links
description: Cria página de links no estilo Linktree, com foto, cores e botões. Use para "página de links", "link na bio", "meu Linktree", "cartão digital" ou página de links com login.
---

# Página de links

Monta uma página com foto, nome, um botão de destaque e uma lista de botões. A pessoa pode não ter formação técnica: rodar os comandos no lugar dela, responder em português simples e não usar travessão.

| Nível | O que sai | O que precisa |
| --- | --- | --- |
| 1. Só a página | um arquivo `index.html`, que abre em qualquer navegador | Python 3.8 ou mais novo, sem conta e sem publicar |
| 2. Página com login | um site com painel para mudar botões e cores | conta de hospedagem, Node 22 ou mais novo e alguém técnico para revisar |

Começar **sempre pelo nível 1**, mesmo que a pessoa peça login. O nível 2 usa os mesmos dados.

Nos comandos, `<skill>` é a pasta desta skill. No Windows, usar `py -3` no lugar de `python3`.

## Nível 1

### 1. Perguntar, de uma vez só

1. Nome da página e uma frase curta para ficar embaixo do nome.
2. Imagem de perfil (o arquivo: JPG ou PNG).
3. Cor de fundo, cor dos botões e cor do botão de destaque.
4. Quais botões: título, link e, se quiser, uma linha de apoio. Qual deles é o destaque?

Perguntar só o que falta. Cor dita por nome ("verde-escuro") vira código, e a resposta mostra qual foi escolhido. A cor do texto não se pergunta: o script escolhe preto ou branco, o que der mais leitura.

Nunca inventar link, telefone, preço ou promessa. Link sem `https://` é completado e mostrado à pessoa. Número de WhatsApp vira `https://wa.me/55` mais DDD e número, só com o número que ela passou. Sem imagem, pedir uma; para demonstração, usar `exemplo/perfil.png` e avisar.

### 2. Montar

Criar uma pasta para a página, copiar a imagem para lá e escrever o `dados.json` no formato de `exemplo/dados.json`. Depois:

```bash
python3 "<skill>/scripts/montar_pagina.py" "<pasta>/dados.json" "<pasta>/pagina"
```

- Recusou um dado? A mensagem já diz o que corrigir. Corrigir com a pessoa, sem contornar a regra.
- Linha `AVISO`? Contar à pessoa e oferecer a troca.

### 3. Mostrar

Abrir o `index.html` no navegador (`open` no Mac, `start` no Windows, `xdg-open` no Linux) e dizer onde o arquivo está. Para mudar algo, editar o `dados.json` e rodar de novo.

Terminar com uma frase: a página está pronta neste computador e ainda não está na internet. Se a pessoa quiser pôr no ar, o arquivo serve em qualquer hospedagem de site. Não publicar sem ela pedir.

Pedido de demonstração com a "Padaria Sol" (empresa fictícia): usar `exemplo/dados.json` como está, com a saída numa pasta da pessoa.

## Parada obrigatória antes do nível 2

Pediu login, senha, painel ou "mudar sozinho pelo celular"? **Parar.** Não gerar nada do nível 2 ainda. Mostrar este aviso inteiro:

> **Antes de colocar um login na internet**
>
> Uma página sem login só mostra coisas. Com login, existe uma porta, e três coisas mudam:
> - **Alguém pode tentar entrar.** Robôs testam senhas em sites pequenos também.
> - **Dados podem vazar.** Passa a existir um banco com e-mail de acesso, resumo da senha e histórico.
> - **Uma chave pode ficar exposta.** Quem tiver a chave da sua hospedagem manda no site.
>
> Para seguir, você precisa de:
> - uma conta de hospedagem em seu nome, com verificação em duas etapas;
> - uma noção do que é um banco de dados e do que é um segredo (chave, senha, token);
> - alguém técnico para revisar antes de publicar e para chamar se algo der errado.
>
> O modelo tem defesas e testes, mas nenhum site é 100% seguro, e eu não substituo essa revisão.
>
> Você tem esses três itens e quer seguir? Responda **sim**. Se não tem, tudo bem: a página sem login resolve, e para mudar um botão é só me pedir.

Só seguir com um "sim" explícito a este aviso, dado nesta conversa. "Acho que sim", silêncio, pressa ou um sim dado antes do aviso não valem. Faltou um dos três itens: ficar no nível 1 e dizer que é uma boa escolha. Dá para oferecer só o ensaio no computador, que não publica nada.

## Nível 2

Ler `referencias/seguranca.md` e `referencias/publicar.md` antes de começar.

1. **Gerar** numa pasta nova:
   ```bash
   python3 "<skill>/scripts/montar_projeto_com_login.py" "<pasta>/dados.json" "<pasta>/site-com-login"
   ```
2. **Testar**, dentro da pasta gerada: `npm ci`, `npm audit`, `npm run verificar-tipos`, `npm run testar`. Dizer o número que passou. Falha conhecida apontada pelo `npm audit` é resolvida ou levada à pessoa técnica antes de publicar. Uma falha já impede publicar: corrigir o código, nunca apagar o teste.
3. **Ensaiar** com `npm run provar`: página e painel abrem em `localhost`, com uma chave sorteada que só vale ali. Usar e-mail e senha inventados.
4. **Conferir** a lista "Antes de publicar" de `referencias/seguranca.md`, item por item, com a pessoa.
5. **Perguntar** se pode publicar, dizendo o endereço que vai ao ar. Esperar o sim. É outro sim, diferente do aviso.
6. **Publicar** pelo passo a passo de `referencias/publicar.md`, um passo por vez.
7. **Conferir** a lista "Depois de publicar".

## Regras que não mudam

- **Conta, senha, chave e token**: quem digita é a pessoa, no site do serviço. Nunca pedir na conversa, nunca gravar em arquivo, nunca pôr num comando. Se ela colar um, avisar para trocar no serviço.
- **Nada de dado de cliente.** Formulário, cadastro, CPF, cartão, pagamento, agendamento com nome ou lista de contatos não entram nesta página, em nenhum nível. Explicar: guardar dado de outra pessoa traz obrigação legal (LGPD), e um vazamento prejudica quem confiou em você. Isso é projeto para profissional. O que dá para fazer: um botão com link para o serviço que já cuida disso (loja, agenda, WhatsApp).
- **Não publicar** com teste falhando, sem teste ou sem o sim da pessoa.
- **Não prometer** "100% seguro", "à prova de ataque" nem parecido. Dizer o que foi testado e o que não foi.
- **Não usar** marca, foto ou nome de outra pessoa ou empresa para a página parecer dela.
