// Peças comuns dos relatórios em HTML: o escape de texto (nome de peça, tarefa, obra vêm do IFC,
// do CSV ou digitados e nunca podem virar HTML) e a foto aceita (só imagem embutida JPEG/PNG).
export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const FOTO_VALIDA = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/
