# Como publicar o Carteira Lab na internet (GitHub + Vercel)

Guia passo a passo para quem nunca usou GitHub nem Vercel. Leva uns 20 minutos e é **gratuito**.

- **GitHub** guarda o código do projeto (e é o que recrutadores vão olhar).
- **Vercel** pega o código do GitHub, monta o site e o coloca no ar com um endereço `https://...vercel.app`. A cada atualização que você enviar ao GitHub, a Vercel publica a nova versão sozinha.

> Todos os comandos abaixo são digitados no **PowerShell**, dentro da pasta do projeto.
> Para abrir o PowerShell já na pasta: abra a pasta do projeto (ex.: `C:\Users\SeuUsuario\carteira-lab`) no Explorador de Arquivos, clique na barra de endereço, digite `powershell` e aperte Enter.

---

## 0. Pré-requisitos (uma vez só)

1. **Node.js e Git** já estão instalados neste computador. Confira:
   ```powershell
   node -v      # deve mostrar v26.x
   git --version
   ```
2. **Liberar o npm no PowerShell** (o Windows bloqueia scripts por padrão). Rode uma vez:
   ```powershell
   Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
   ```
   Responda `S` (Sim) se perguntar. Isso não precisa de administrador e vale só para o seu usuário.
3. Confira que o projeto funciona no seu computador:
   ```powershell
   npm install
   npm run dev
   ```
   Abra o endereço que aparecer (normalmente http://localhost:5173). Para parar, aperte `Ctrl + C`.

---

## 1. Criar a conta no GitHub

1. Acesse https://github.com/signup e crie sua conta (use um nome de usuário profissional, ele aparece nos links do portfólio).
2. **Proteja seu e-mail** (recomendado): vá em **Settings → Emails**, marque **"Keep my email addresses private"** e copie o e-mail que termina em `@users.noreply.github.com`. Ele será usado no passo 2.

## 2. Configurar seu nome no Git (uma vez só)

O Git registra o autor de cada versão ("commit"). Use seu nome real e o e-mail *noreply* do passo anterior:

```powershell
git config --global user.name "Seu Nome Sobrenome"
git config --global user.email "123456+seu-usuario@users.noreply.github.com"
```

## 3. Criar o repositório no GitHub

1. Clique no **+** no canto superior direito → **New repository**.
2. **Repository name:** `carteira-lab`
3. **Description:** `Simulador de carteiras com análise de risco para o mercado brasileiro (B3).`
4. Marque **Public** (para recrutadores verem).
5. **NÃO** marque "Add a README", ".gitignore" nem "license" (o projeto já tem tudo isso).
6. Clique em **Create repository**. Deixe essa página aberta: ela mostra o endereço do repositório, algo como `https://github.com/seu-usuario/carteira-lab.git`.

## 4. Enviar o código para o GitHub

Na pasta do projeto, rode (troque `seu-usuario` pelo seu usuário do GitHub):

```powershell
# 1) O histórico foi criado com uma identidade provisória: este comando passa todos os commits para o seu nome
git rebase --root --exec "git commit --amend --no-edit --reset-author"
# 2) Liga a pasta ao seu repositório e envia
git remote add origin https://github.com/seu-usuario/carteira-lab.git
git push -u origin main
```

Se você editou algum arquivo antes disso (por exemplo `src/content/autor.ts`), salve a mudança antes do passo 1 com `git add -A` e `git commit -m "Atualiza dados do autor"`.

Na primeira vez, vai abrir uma janela pedindo para **entrar no GitHub pelo navegador**. Autorize, e o envio continua sozinho.
Atualize a página do repositório no GitHub: o código e o README devem aparecer.


## 5. Publicar na Vercel

1. Acesse https://vercel.com/signup e escolha **Continue with GitHub** (plano **Hobby**, gratuito).
2. No painel, clique em **Add New… → Project**.
3. Na lista "Import Git Repository", encontre `carteira-lab` e clique em **Import**.
   (Se não aparecer, clique em **Adjust GitHub App Permissions** e dê acesso ao repositório.)
4. A Vercel detecta tudo sozinha. Confira:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
5. **Environment Variables** (opcional, já é o padrão): `PRICE_PROVIDER` = `yahoo`.
6. Clique em **Deploy** e espere ~1 minuto.
7. Pronto! Clique na imagem do site para abrir. O endereço será algo como `https://carteira-lab-seu-usuario.vercel.app`.

### Conferir se está tudo funcionando
- Abra o site: a carteira de exemplo deve carregar os gráficos em poucos segundos.
- Abra `https://SEU-ENDERECO.vercel.app/api/historico?ticker=PETR4`: deve aparecer um texto JSON com preços.
- Abra a página **Sobre** e o modo escuro (ícone de sol/lua).

### Deixar o endereço mais bonito
No projeto da Vercel: **Settings → Domains → Edit** no domínio `.vercel.app` e troque para algo como `carteira-lab-seunome.vercel.app`.

---

## 6. Atualizar o site depois

Sempre que mudar algo no código:

```powershell
git add -A
git commit -m "Descreva a mudança, ex.: Ajusta textos da página Sobre"
git push
```

A Vercel publica a nova versão automaticamente em ~1 minuto (acompanhe em **Deployments**).

**Primeira atualização recomendada:** coloque seu nome e links reais em `src/content/autor.ts` (LinkedIn, GitHub e repositório).

---

## 7. (Opcional) Usar a brapi.dev como fonte de preços

Por padrão os preços vêm do Yahoo Finance (gratuito, mas **não oficial**). A brapi.dev é uma API brasileira oficial e paga para 5+ anos de histórico (plano Pro). Para trocar:

1. Crie uma conta em https://brapi.dev e gere um token no painel.
2. Na Vercel: **Settings → Environment Variables** e adicione:
   - `PRICE_PROVIDER` = `brapi`
   - `BRAPI_TOKEN` = *(seu token)*: marque **Production** e **Preview**.
3. Vá em **Deployments → ⋯ → Redeploy** (variáveis novas só valem após um novo deploy).

> **Nunca** coloque o token no código nem com o prefixo `VITE_`: ele ficaria visível para qualquer visitante. Na Vercel ele fica guardado só no servidor.

---

## Problemas comuns

| Sintoma | Solução |
|---|---|
| `npm.ps1 não pode ser carregado porque a execução de scripts foi desabilitada` | Rode o comando do passo 0.2 e abra um PowerShell novo. Alternativa: use `npm.cmd` no lugar de `npm`. |
| `git` ou `node` "não é reconhecido" | Feche e abra o PowerShell (o Windows só atualiza o PATH em janelas novas). |
| `git push` pede usuário e senha | O GitHub não aceita senha no terminal: use a janela de login pelo navegador. Se ela não abrir, rode `git credential-manager configure` e tente de novo. |
| `remote origin already exists` | Rode `git remote set-url origin https://github.com/seu-usuario/carteira-lab.git`. |
| Build falhou na Vercel | Abra o deploy com erro → **Build Logs**. Rode `npm run build` no seu computador: o erro costuma aparecer igual. |
| O site abre, mas os gráficos dão erro de preços | Na Vercel, abra **Logs** e filtre por `/api/historico`. Fontes externas às vezes ficam fora do ar por alguns minutos; o app mostra um aviso e usa o cache quando possível. |
