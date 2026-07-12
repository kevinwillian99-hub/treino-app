/**
 * Converte um link comum de vídeo (YouTube "assistir", link curto, Vimeo etc.)
 * no formato "embed" que funciona dentro de um <iframe>. Se o link já for um
 * embed, ou for de outro serviço (ex: Google Drive), devolve como está.
 */
export function paraEmbedUrl(url: string): string {
  const limpo = url.trim()

  // youtu.be/ID
  const curto = limpo.match(/youtu\.be\/([a-zA-Z0-9_-]+)/)
  if (curto) return `https://www.youtube.com/embed/${curto[1]}`

  // youtube.com/watch?v=ID (com ou sem outros parâmetros)
  const watch = limpo.match(/youtube\.com\/watch\?.*v=([a-zA-Z0-9_-]+)/)
  if (watch) return `https://www.youtube.com/embed/${watch[1]}`

  // youtube.com/shorts/ID
  const shorts = limpo.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]+)/)
  if (shorts) return `https://www.youtube.com/embed/${shorts[1]}`

  // já é um link de embed do youtube
  if (limpo.includes('youtube.com/embed/')) return limpo

  // vimeo.com/ID
  const vimeo = limpo.match(/vimeo\.com\/(\d+)/)
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`

  // qualquer outro link (Google Drive, embed já pronto, etc.) — usa como está
  return limpo
}
