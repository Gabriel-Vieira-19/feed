# Feed da festa

Feed de fotos e boomerangs para uma festa de aniversário. Quem entra informa só o nome, registra pela câmera do app (com filtros e efeitos de rosto da festa), publica e curte as publicações dos outros. Cada pessoa só baixa os originais das próprias publicações.

## Como funciona

```
celular ──(foto/boomerang + prévia)──> /api/drive-upload-* (Vercel) ──> Google Drive
   │                                                                      │
   └──(nome, curtidas, lista do feed)──> Supabase (Postgres + Auth anônimo)│
                                          └─ guarda só os IDs do Drive <───┘
```

- **Front-end:** Vite + Tailwind CSS v4, JavaScript modular, sem framework de UI.
- **Dados:** Supabase (login anônimo, perfis, publicações, curtidas, tempo real).
- **Arquivos:** Google Drive da conta do administrador. O arquivo passa pela Vercel em blocos de 3 MB (limite de ~4,5 MB por requisição do plano Hobby) e nunca fica no Supabase.
- **Limite do plano Hobby:** no máximo 12 funções em `api/`. Hoje são 12. Um novo recurso de servidor precisa ser encaixado numa função existente. `npm run check` avisa se passar disso.

## Câmera (`src/camera/`)

Um único canvas WebGL desenha tudo, então a prévia ao vivo é idêntica à foto gravada e funciona igual no iPhone e no Android (nada depende de `ctx.filter`).

| Arquivo | Papel |
| --- | --- |
| `filtrosConfig.js` | **Único arquivo para editar** ao adicionar filtros e efeitos |
| `CameraSession.js` | `getUserMedia`, `playsInline`/`muted`/`autoplay`, câmera frontal (espelhada) e traseira |
| `StageRenderer.js` | Shader de cor (temperatura, contraste, brilho, presets) e camada Three.js |
| `FaceTracker.js` | MediaPipe Face Landmarker com `outputFacialTransformationMatrixes` |
| `FaceScene.js` | Cena Three.js transparente, matriz 4x4 da cabeça num `THREE.Group` e malha invisível de oclusão |
| `boomerang.js` | Captura de quadros, ida e volta, gravação em MP4/WebM |
| `CameraStudio.js` | Junta tudo; a tela `views/camera.js` só conversa com ele |

### Efeitos com o rosto do aniversariante

Todos os efeitos (tatuagem, confete, órbita, gêmeo, bochechas, chamada de vídeo) usam a imagem do aniversariante. Salve o rosto recortado (PNG com fundo transparente) como `public/effects/aniversariante.png`; até lá o app usa um rosto genérico (`aniversariante.svg`). Os efeitos seguem os 478 pontos do rosto do MediaPipe, em 2D, e funcionam igual na prévia e na foto. Para criar outro, adicione um item em `effects` (`kind`: `tattoo`, `cheeks`, `confetti`, `orbit`, `twin` ou `call`) e, se precisar de um tipo novo, um bloco em `src/camera/FaceScene.js`.

### Filtros

Fixos, sem ajuste pelo usuário (original, vintage, dourado, negativo, cinema, azul e ouro, neon, rosé, sépia, gelo, lomo, P&B, noir). Para criar outro, copie um item de `colorPresets`.

### Colagens e rascunhos

Aba **Colagens** (sempre na vertical): o usuário escolhe o modelo (`src/collage/layouts.js`), vê a forma da colagem, toca no quadro desejado e escolhe a origem: câmera do app (com filtros e efeitos ou sem nada) ou suas fotos de **Meus cliques** (publicadas e rascunhos). Não há caminho para a galeria do aparelho. A colagem pode ser publicada ou guardada como rascunho. Fotos tiradas na câmera podem ser guardadas em Meus cliques sem publicar. Os rascunhos ficam só no aparelho (IndexedDB, `src/lib/drafts.js`), com limite de 60, e podem ser publicados, baixados ou excluídos em Meus cliques.

### Proteção contra prints

O navegador não permite bloquear screenshot de verdade (isso só existe em app nativo ou vídeo com DRM). O app usa o que a web oferece: publicações de **outras pessoas** ficam pretas e só aparecem enquanto o dedo segura a foto; soltar, rolar, trocar de app ou apertar atalhos de captura volta ao preto (`views/stream.js`, `ui/shield.js`). Imagens não arrastam nem abrem o menu de salvar. As suas próprias publicações aparecem normalmente. Para desligar, defina `VITE_PROTECT_POSTS=0`.

### Recuperar publicações antigas

No painel `/?admin=drive`, o botão **Recuperar publicações antigas do Drive** lê os arquivos do app no Drive (originais e prévias ligados pelo `upload_group`) e recria as linhas que faltam no banco. Nada é apagado. Publicações sem dono conhecido ficam vinculadas ao primeiro usuário existente.

## Variáveis de ambiente (Vercel)

| Variável | Uso |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Cliente do Supabase |
| `VITE_EVENT_TITLE`, `VITE_EVENT_SUBTITLE` | Título (ex.: `PEDRO 18`) e subtítulo. O número vira o destaque visual |
| `SUPABASE_SERVICE_ROLE_KEY` | Somente servidor |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_URL` | Conexão do Drive |
| `ADMIN_KEY` | Chave do painel em `/?admin=drive` |
| `CRON_SECRET` | Limpeza diária de uploads abandonados |

### Esqueci a `ADMIN_KEY`

Ela é uma variável sensível da Vercel e não pode ser lida de volta. Crie uma nova em **Project Settings, Environment Variables**, substitua `ADMIN_KEY` e faça um novo deploy.

## Desenvolvimento

```bash
npm install
npm run dev      # servidor local
npm run check    # sintaxe, limite de 12 funções, imports e segredos no front-end
npm run build    # também copia o WASM do MediaPipe e baixa o modelo (prebuild)
```

O WASM e o modelo do MediaPipe ficam em `public/mediapipe/` (ignorado pelo git, gerado no build). Se o download do modelo falhar no build, o app usa a CDN em tempo de execução.

## Boomerang e compatibilidade

O boomerang é gravado no navegador com `MediaRecorder`. O Safari e o Chrome recente gravam MP4, que toca em todos os aparelhos. Em um Chrome antigo a gravação cai para WebM, que o iPhone só toca a partir do iOS 17.4.

### Nome, perfil e avisos

O app se chama **Noite Dourada** (troque com `VITE_APP_NAME`). Tocar no nome ou em **Perfil** abre as configurações: nome, número de publicações e curtidas recebidas, e avisos de curtidas e de novas publicações. Os avisos ficam salvos no aparelho e chegam com o app aberto (aviso na tela) ou em segundo plano (notificação do sistema, via `public/sw.js`). Com o app fechado não chega nada: isso exigiria push com servidor. Na tela de entrada a pessoa precisa aceitar que suas publicações são vistas pelos outros e pelo dono da festa.
