# Página de links com login

Gerada pela skill `pagina-de-links`. Nada aqui contém senha, chave ou token, e deve continuar assim.

| Comando | O que faz |
| --- | --- |
| `npm ci` | instala as ferramentas, nas versões travadas |
| `npm run provar` | abre a página e o painel neste computador, sem publicar |
| `npm run testar` | imita ataques num servidor descartável e diz quantos falharam |
| `npm run verificar-tipos` | procura erros no código |

| Arquivo | O que é |
| --- | --- |
| `src/index.ts` | porta de entrada: endereços e cabeçalhos de segurança |
| `src/publico.ts` e `src/estilo.ts` | a página pública |
| `src/admin.ts` | o painel: telas e ações |
| `src/auth.ts` | login, sessão e trava de tentativas |
| `src/validacao.ts` e `src/cores.ts` | regras de cada campo e contraste |
| `src/dados.ts` e `migrations/` | banco de dados |
| `testes/seguranca.mjs` | testes de segurança |

Antes de publicar, siga os arquivos `seguranca.md` e `publicar.md` da skill e peça a revisão de alguém técnico.
