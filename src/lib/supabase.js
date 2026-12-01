import { createClient } from '@supabase/supabase-js'

// Nos testes (Node) não há import.meta.env: fica sem servidor.
const env = import.meta.env ?? {}
const url = env.VITE_SUPABASE_URL
// Chave publicável (sb_publishable_...): pode ir no app, não é segredo.
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY

// Sem chaves (fase de mock), fica null em vez de quebrar o app na abertura.
export const supabase = url && key ? createClient(url, key) : null
