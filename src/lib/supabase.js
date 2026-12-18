import { createClient } from '@supabase/supabase-js'

// Nos testes (Node) não há import.meta.env: fica sem servidor.
// Sempre campo a campo: guardar o import.meta.env inteiro numa variável leva para o site
// público todas as VITE_* da publicação (autor, repositório e mensagem do commit na Vercel).
const url = import.meta.env?.VITE_SUPABASE_URL
// Chave publicável (sb_publishable_...): pode ir no app, não é segredo.
const key = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY

// Sem chaves (fase de mock), fica null em vez de quebrar o app na abertura.
export const supabase = url && key ? createClient(url, key) : null
