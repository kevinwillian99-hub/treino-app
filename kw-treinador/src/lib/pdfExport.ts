import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

const COR_FUNDO: [number, number, number] = [18, 18, 26]
const COR_FAIXA: [number, number, number] = [26, 26, 40]
const COR_DOURADO: [number, number, number] = [254, 188, 3]
const COR_TEXTO: [number, number, number] = [255, 255, 255]
const COR_TEXTO_SUAVE: [number, number, number] = [165, 165, 180]

let logoCacheDataUrl: string | null | undefined

async function carregarLogoBase64(): Promise<string | null> {
  if (logoCacheDataUrl !== undefined) return logoCacheDataUrl
  try {
    const resp = await fetch('/logo-mark.png')
    const blob = await resp.blob()
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
    logoCacheDataUrl = dataUrl
  } catch {
    logoCacheDataUrl = null
  }
  return logoCacheDataUrl
}

export interface KpiPDF {
  label: string
  valor: string
}

export interface TabelaPDF {
  titulo: string
  colunas: string[]
  linhas: (string | number)[][]
}

export interface RelatorioPDFDados {
  titulo: string
  nomeTreinador: string
  periodoLabel?: string
  kpis?: KpiPDF[]
  tabelas?: TabelaPDF[]
  observacao?: string
}

export async function gerarRelatorioPDF(dados: RelatorioPDFDados): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const w = doc.internal.pageSize.getWidth()
  const h = doc.internal.pageSize.getHeight()
  const logo = await carregarLogoBase64()
  const agora = new Date()
  const emissao = `Emitido em ${agora.toLocaleDateString('pt-BR')} às ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
  const xTexto = logo ? 40 : 15

  function desenharFundo() {
    doc.setFillColor(...COR_FUNDO)
    doc.rect(0, 0, w, h, 'F')
  }

  function desenharCabecalho() {
    doc.setFillColor(...COR_FAIXA)
    doc.rect(0, 0, w, 38, 'F')
    doc.setDrawColor(...COR_DOURADO)
    doc.setLineWidth(0.6)
    doc.line(0, 38, w, 38)
    if (logo) {
      try { doc.addImage(logo, 'PNG', 15, 9, 20, 20) } catch { /* segue sem logo */ }
    }
    doc.setTextColor(...COR_TEXTO)
    doc.setFontSize(16)
    doc.setFont('helvetica', 'bold')
    doc.text(dados.titulo, xTexto, 18)
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...COR_DOURADO)
    doc.text(dados.nomeTreinador, xTexto, 25)
    doc.setTextColor(...COR_TEXTO_SUAVE)
    doc.setFontSize(8)
    doc.text(emissao, w - 15, 12, { align: 'right' })
    if (dados.periodoLabel) doc.text(`Período: ${dados.periodoLabel}`, w - 15, 17, { align: 'right' })
  }

  function desenharRodape(pagina: number, total: number) {
    doc.setDrawColor(...COR_DOURADO)
    doc.setLineWidth(0.3)
    doc.line(15, h - 14, w - 15, h - 14)
    doc.setFontSize(7.5)
    doc.setTextColor(...COR_TEXTO_SUAVE)
    doc.text('Kevin Willian Treinador', 15, h - 9)
    doc.text(`Página ${pagina} de ${total}`, w - 15, h - 9, { align: 'right' })
  }

  // Página 1
  desenharFundo()
  desenharCabecalho()
  let y = 50

  // KPIs em grade de cartões
  if (dados.kpis && dados.kpis.length > 0) {
    const colunas = 3
    const gap = 5
    const largura = (w - 30 - gap * (colunas - 1)) / colunas
    const altura = 20
    dados.kpis.forEach((kpi, i) => {
      const col = i % colunas
      const linha = Math.floor(i / colunas)
      const x = 15 + col * (largura + gap)
      const yCard = y + linha * (altura + gap)
      doc.setFillColor(...COR_FAIXA)
      doc.roundedRect(x, yCard, largura, altura, 2, 2, 'F')
      doc.setDrawColor(70, 70, 85)
      doc.setLineWidth(0.2)
      doc.roundedRect(x, yCard, largura, altura, 2, 2, 'S')
      doc.setTextColor(...COR_TEXTO_SUAVE)
      doc.setFontSize(7)
      doc.text(kpi.label.toUpperCase(), x + 4, yCard + 7, { maxWidth: largura - 8 })
      doc.setTextColor(...COR_TEXTO)
      doc.setFontSize(13)
      doc.setFont('helvetica', 'bold')
      doc.text(kpi.valor, x + 4, yCard + 15)
      doc.setFont('helvetica', 'normal')
    })
    const linhasTotal = Math.ceil(dados.kpis.length / colunas)
    y += linhasTotal * (altura + gap) + 6
  }

  // Tabelas — willDrawPage pinta o fundo/cabeçalho ANTES do conteúdo da tabela
  // em cada página nova que o autoTable criar sozinho ao paginar
  if (dados.tabelas) {
    for (const tabela of dados.tabelas) {
      if (y > h - 50) {
        doc.addPage()
        desenharFundo()
        desenharCabecalho()
        y = 50
      }
      doc.setTextColor(...COR_DOURADO)
      doc.setFontSize(11)
      doc.setFont('helvetica', 'bold')
      doc.text(tabela.titulo, 15, y)
      y += 4

      autoTable(doc, {
        startY: y,
        head: [tabela.colunas],
        body: tabela.linhas,
        margin: { left: 15, right: 15, top: 42, bottom: 20 },
        theme: 'plain',
        styles: {
          fontSize: 8.5,
          textColor: COR_TEXTO,
          lineColor: [50, 50, 65],
          lineWidth: 0.1,
        },
        headStyles: {
          fillColor: COR_FAIXA,
          textColor: COR_DOURADO,
          fontStyle: 'bold',
        },
        alternateRowStyles: {
          fillColor: [22, 22, 32],
        },
        willDrawPage: () => {
          desenharFundo()
          desenharCabecalho()
        },
      })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      y = (doc as any).lastAutoTable.finalY + 12
    }
  }

  if (dados.observacao) {
    if (y > h - 30) {
      doc.addPage()
      desenharFundo()
      desenharCabecalho()
      y = 50
    }
    doc.setTextColor(...COR_TEXTO_SUAVE)
    doc.setFontSize(8)
    doc.setFont('helvetica', 'italic')
    doc.text(dados.observacao, 15, y, { maxWidth: w - 30 })
  }

  // Rodapé por cima de tudo, em todas as páginas, ao final
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    desenharRodape(p, total)
  }

  const nomeArquivo = `${dados.titulo.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`
  doc.save(nomeArquivo)
}
