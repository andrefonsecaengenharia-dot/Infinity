import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
// Chave publicável (sb_publishable_...). As chaves entram na Etapa 7.
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// Sem chaves (fase de mock), fica null em vez de quebrar o app na abertura.
export const supabase = url && key ? createClient(url, key) : null
