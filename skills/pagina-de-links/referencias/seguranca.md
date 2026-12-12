# Segurança da página com login

Vale para o nível 2. A página sem login (nível 1) não tem senha, banco nem script: o cuidado ali é só conferir os links.

Nenhuma lista deixa um site 100% seguro. Esta reduz os erros mais comuns.

## Cinco palavras para entender o resto

| Palavra | O que é |
| --- | --- |
| Hospedagem | a empresa que mantém o site ligado na internet (aqui, a Cloudflare) |
| Banco de dados | onde ficam os botões, as cores, o e-mail de acesso e o histórico |
| Segredo | chave, senha ou token. Quem tem, entra |
| Verificação em duas etapas | além da senha, um código no celular. Senha vazada sozinha não entra |
| Teste de segurança | um programa que imita ataques conhecidos e confere que eles falham |

## Antes de publicar

- [ ] A conta da hospedagem está em nome da pessoa ou da empresa, não de terceiro.
- [ ] A verificação em duas etapas está ligada na hospedagem **e** no e-mail dessa conta.
- [ ] `npm run testar` terminou com 0 falhas, depois da última mudança no código.
- [ ] Alguém técnico olhou o projeto e disse que está bom. Anotar quem foi.
- [ ] Nenhuma senha, chave ou token aparece nos arquivos nem na conversa.
- [ ] Todos os links foram abertos e levam ao lugar certo.
- [ ] A foto pode ser pública e não mostra documento, placa, crachá ou endereço de casa.
- [ ] A página não pede dado de ninguém.
- [ ] Está combinado quem cuida do site: quem troca a senha, quem atualiza, quem chamar se der problema.
- [ ] A pessoa viu o ensaio e disse que pode publicar.

## Depois de publicar

Na mesma hora:

- [ ] Abrir o endereço numa janela anônima, no celular. O cadeado aparece e os botões funcionam.
- [ ] Rodar a conferência do site no ar: `node testes/seguranca.mjs --producao https://endereco-do-site`. Ela só lê, não muda nada.
- [ ] Criar o primeiro acesso, com senha de 12 caracteres ou mais que não é usada em outro lugar, guardada num gerenciador de senhas.
- [ ] Apagar a chave de primeiro acesso no painel da hospedagem. Ela já não serve mais, e uma nova é criada se um dia precisar recuperar a senha.
- [ ] Sair do painel e entrar de novo, para confirmar que a senha foi guardada certa.

Todo mês:

- [ ] Ler **Atividade recente** no painel. Apareceu algo que ninguém fez? Seguir a próxima seção.
- [ ] Conferir se os links ainda funcionam.
- [ ] Pedir a alguém técnico para rodar `npm audit`, atualizar as ferramentas do projeto e rodar os testes de novo.

Quando alguém sai da equipe: trocar a senha do painel e revisar quem tem acesso à hospedagem.

## Se algo parecer errado

1. Trocar a senha do painel. Os outros aparelhos conectados saem na hora.
2. Não consegue entrar? Na hospedagem, criar uma chave nova (nome `CHAVE_ADMIN`) e usar **Esqueci a senha**.
3. Trocar a senha da hospedagem e conferir a verificação em duas etapas.
4. Ainda estranho? Desligar o site no painel da hospedagem e chamar a pessoa técnica. Página fora do ar é melhor que página levando clientes a um golpe.

## O que o modelo já faz

| Risco | Defesa | Testado |
| --- | --- | --- |
| Adivinhar a senha | 5 tentativas a cada 15 minutos por endereço de internet e 50 por hora no total | sim, a trava por endereço; o limite geral não tem teste próprio |
| Roubar a senha do banco | o banco guarda só um resumo embaralhado, nunca a senha | pela leitura do código |
| Criar um segundo administrador | o banco só aceita um, e não existe tela de cadastro | sim |
| Outro site clicar em "salvar" no seu lugar | a origem do pedido e um código por sessão são conferidos | sim |
| Colar código malicioso num campo | vira texto comum; a página pública não roda nenhum script | sim |
| Link perigoso | só `https`, `http`, `mailto` e `tel` | sim |
| Comando de banco num campo | nenhum texto é colado na consulta | sim |
| Arquivo disfarçado de foto | não existe envio de arquivo | sim |
| Copiar a sessão depois de sair | a sessão é apagada no servidor; expira em 2 horas sem uso ou 12 no total | sair: sim; o prazo: pela leitura do código |
| Esconder o site dentro de outro | o navegador recusa | sim |

## O que o modelo não cobre

- Senha entregue num golpe, ou computador com vírus.
- Alguém entrar na conta da hospedagem.
- Verificação em duas etapas no login do painel: não existe neste modelo. A senha forte faz mais falta ainda.
- Falha nova nas ferramentas usadas: por isso a revisão mensal.
- Mais de uma pessoa com logins separados.
- Cópia de segurança automática dos botões. Guardar o `dados.json` e uma foto da tela do painel ajuda.
