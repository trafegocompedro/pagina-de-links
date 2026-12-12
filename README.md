# Página de links

Uma skill do Claude que cria a sua página de links, no estilo Linktree. Você informa a foto, as cores e os botões. O Claude monta a página.

<img src="imagens/pagina.png" alt="Exemplo: página de links da Padaria Sol, empresa fictícia" width="280">

*A Padaria Sol é uma empresa fictícia. Os links do exemplo não são reais.*

**[Baixar a skill (.zip)](https://github.com/trafegocompedro/pagina-de-links/raw/main/baixar/pagina-de-links.zip)**

## O que você informa

1. Nome da página e uma frase curta
2. Foto do perfil (JPG ou PNG)
3. Cor do fundo, cor dos botões e cor do botão de destaque
4. Os botões: nome e link de cada um

## Como instalar

### No claude.ai ou no app do Claude

1. Baixe o `.zip` no link acima. Não precisa abrir o arquivo.
2. Nas **Configurações** do Claude, procure **Skills**.
3. Confira se a **execução de código e criação de arquivos** está ligada. A skill precisa dela.
4. Envie o `.zip` e ligue a skill **pagina-de-links**.

Os nomes dos menus podem mudar com o tempo.

### No Claude Code

Escreva numa conversa, uma linha por vez:

```
/plugin marketplace add trafegocompedro/pagina-de-links
```

```
/plugin install pagina-de-links@pagina-de-links
```

Depois, abra uma conversa nova.

## Como usar

Abra uma conversa nova e escreva:

> Crie minha página de links.

Para testar sem ter nada pronto:

> Use a skill pagina-de-links e monte a demonstração da Padaria Sol.

## Até onde ir sozinho

| A página tem | Quem faz | Por quê |
| --- | --- | --- |
| Só botões e links | Você, com o Claude | Não guarda dado de ninguém |
| Área de login, para trocar os botões sem o Claude | Você e alguém técnico | Senha e acesso precisam de revisão |
| Dados de clientes ou pagamento | Um profissional | Um erro expõe outras pessoas |

A versão só com botões é um arquivo `index.html`. Ela abre no computador e pode ir para qualquer hospedagem de site.

A versão com login precisa do Claude Code e de uma conta na Cloudflare, criada por você. Se você pedir o login, a skill para, explica os riscos e só segue com o seu sim.

**Nenhum site é 100% seguro.** O modelo com login vem com testes automáticos de segurança, mas eles não substituem a revisão de alguém técnico. Leia [o guia de segurança](skills/pagina-de-links/referencias/seguranca.md) antes de publicar.

## O que foi testado

- Página sem login: 50 conferências automáticas, no Mac.
- Versão com login: 143 conferências de segurança, num servidor local.
- Ainda sem teste: Windows e a publicação na Cloudflare do começo ao fim.

Achou um erro? Abra uma [issue](https://github.com/trafegocompedro/pagina-de-links/issues). Não coloque senha, chave ou dado de cliente no texto.

## Autor

Feito por Pedro Simões, da [Tráfego Com Pedro](https://trafegocompedro.com.br). Licença MIT: pode usar, mudar e compartilhar.

---

*English: a Claude skill, in Portuguese, that builds a Linktree-style page from a photo, three colors and a list of links. It stops and explains the risks before adding a login area.*
