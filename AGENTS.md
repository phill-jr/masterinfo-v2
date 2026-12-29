# AGENTS.md — site MasterInfo Internet (masterinfo-v2)

Instruções para agentes de código (Codex e outros) que trabalham neste repositório.
Responda sempre em português (pt-BR).

## Projeto

- Site público da MasterInfo Internet: https://masterinfointernet.com
- Repositório: `github.com/phill-jr/masterinfo-v2`, branch `main`
- Stack: HTML + PHP 8.2 + JS vanilla, config-driven (`config.json` + `site-loader.js`)
- Leia `HANDOFF-LOCAL.md` (raiz) antes de mexer.
- Na máquina do Philipe há notas de histórico em
  `C:\Users\Philipe Alves\.claude\projects\C--Users-Philipe-Alves-Masterinfo\memory\`
  (comece por `MEMORY.md`; o fim de `gsc-nota-ctr-2026-06-27.md` tem o estado mais recente de SEO).

## Regras que não podem ser quebradas

1. **Git:** use Git Bash ou `git.exe`. Nunca o git do WSL (quebra fim de linha).
2. **Antes de push ou deploy:** `git pull --rebase --autostash origin main`. Outro dev commita no mesmo repositório.
3. **Árvore local com pendências:** se `git status` mostrar dezenas de arquivos modificados que você não alterou
   (fix das bolinhas do hero, não aprovado), não commite, não reverta e **não rode `temporarios/deploy.sh`**:
   o deploy copia a árvore de trabalho inteira para produção.
4. **`config.json`:** a fonte é a PRODUÇÃO (o admin grava lá). Baixe o do ar, edite, publique e só então commite.
   Editar só o do repositório não tem efeito e é sobrescrito no deploy.
5. **Duas homes separadas:** `index.html` (escura) e `index-light.html` (clara, a que vai ao ar em `/`).
   Mudança de conteúdo em uma precisa ser repetida na outra. CSS, JS e config são compartilhados.
6. **Textos de blog, pilares e bairros** ficam em `conteudo_blog.py`; regenere com
   `python gerar_subpaginas.py --content`. **Nunca use `--full`.** Depois de gerar, confira o `git diff`
   (o gerador pode tirar o sufixo "| MasterInfo" de `og:title`; reverta colaterais).
   Páginas de persona (`familia`, `gamer`, `home-office`, `com-1-roteador`, `com-2-roteadores`,
   `tv-streaming`, `planos-residenciais`) não regeneram: edite o HTML direto.
7. **Segredos:** nunca commitar, enviar ou exibir `secrets/`, `.env` ou credenciais.
8. **Cache de CSS:** ao editar `styles.css` ou `styles-light.css`, atualize o `?v=` nas duas homes
   e no `@import` do topo de `styles-light.css`.
9. **Correção de bug visual mantém o visual original.** Troca de visual, escala ou fornecedor só perguntando antes.
10. **Publicar em produção é ação externa:** confirme com o Philipe antes.
11. **Dev local:** `php -S localhost:8091` (com `python -m http.server` o PHP não executa e as integrações param).

## Regras de conteúdo do dono

- Prazo de instalação é sempre "até 3 dias úteis".
- Nunca escrever "rede neutra" no site. Centro, América, Glória, Bom Retiro, Vila Nova e Costa e Silva são atendidos.
- Plano residencial não é "banda dedicada": é "fibra exclusiva até a casa". Banda garantida é só do link dedicado empresarial.
- O plano de 600 Mega não tem Wi-Fi 6.
- Endereço oficial: Rua Prefeito Baltazar Buschle, 628, Comasa, Joinville, SC, CEP 89228-000.
- Telefone de atendimento: (47) 3434-1734. WhatsApp comercial (vendas): (47) 98921-2991.

## Publicação

- Fluxo normal: `wsl bash "temporarios/deploy.sh"` (script local, fora do git). Só com a árvore limpa.
- Com pendências na árvore: publique só os arquivos do commit, a partir de uma cópia limpa
  (`git worktree` no HEAD), usando como modelo `temporarios/push-seo-20261229c.sh`. Ele confere
  staging x docroot, confere o hash de cada arquivo no servidor, faz backup, envia só os arquivos
  listados e valida por HTTP.
- Depois de publicar: conferir no ar (HTTP 200 e conteúdo), e para mudanças de runtime conferir o DOM renderizado.

## Estado em 29/12/2026

- Em aberto: GA4 (o ID configurado responde 404; o fluxo de dados precisa ser recriado pelo dono);
  site sem verificação no Bing Webmaster Tools; perfil na Central de Negócios do ChatGPT
  (`chatgpt.com/business-hub`) ainda não reivindicado.

## Primeira tarefa de qualquer sessão

Leia os arquivos indicados, rode `git status` e `git log --oneline -5` e devolva um resumo do que
entendeu antes de alterar qualquer coisa.
