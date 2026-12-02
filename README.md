# Feed da festa

Feed de fotos e boomerangs para uma festa de aniversário. Quem entra informa só o nome, registra pela câmera do app (com filtros, efeitos de rosto e molduras da festa), publica e curte as publicações dos outros. Cada pessoa só baixa os originais das próprias publicações.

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
| `filtrosConfig.js` | **Único arquivo para editar** ao adicionar filtros, molduras e efeitos |
| `CameraSession.js` | `getUserMedia`, `playsInline`/`muted`/`autoplay`, câmera frontal (espelhada) e traseira |
| `StageRenderer.js` | Shader de cor (temperatura, contraste, brilho, presets), camada Three.js e moldura |
| `FaceTracker.js` | MediaPipe Face Landmarker com `outputFacialTransformationMatrixes` |
| `FaceScene.js` | Cena Three.js transparente, matriz 4x4 da cabeça num `THREE.Group` e malha invisível de oclusão |
| `boomerang.js` | Captura de quadros, ida e volta, gravação em MP4/WebM |
| `CameraStudio.js` | Junta tudo; a tela `views/camera.js` só conversa com ele |

### Adicionar um efeito de rosto (meme, óculos, chapéu, rosto do aniversariante)

1. Coloque um PNG com fundo transparente em `public/effects/`.
2. Em `filtrosConfig.js`, copie um item de `effects`, mude `id`, `label` e `src`.
3. Ajuste `position` (cm a partir do centro da cabeça), `size` e `rotation`.
4. Abra o app com `?calibrar=1`: aparecem controles ao vivo (x, y, z, largura, altura, inclinação) e o botão **Copiar JSON**, que gera a linha pronta para colar em `filtrosConfig.js`. Com `?debug=1` para ver a malha de oclusão em verde e acertar o encaixe.

O efeito **Aniversariante** já está declarado, mas desligado. Salve o rosto recortado como `public/effects/aniversariante.png` e troque `enabled: false` por `true`.

### Molduras

PNG ou SVG em retrato (1080x1920) com o centro transparente em `public/frames/`, e um item novo em `frames`. A "Revelada" tem o texto "PEDRO 18" dentro do arquivo `public/frames/revelada.svg`; edite lá se o título mudar.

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
