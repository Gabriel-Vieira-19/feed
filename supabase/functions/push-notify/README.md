Função `push-notify` (Supabase Edge Function, sem JWT; autentica pelo cabeçalho `x-push-secret`).
Lê as chaves VAPID e o segredo com `public.get_push_config()` (só service_role), busca as inscrições em
`push_subscriptions` e envia com `web-push`. Eventos: `post` (avisa quem ligou "novas publicações", menos o autor)
e `like` (avisa só o dono da publicação). Inscrições expiradas (404/410) são apagadas.
