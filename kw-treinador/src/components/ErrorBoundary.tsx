import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  erro: Error | null
}

/**
 * Proteção global: se qualquer erro inesperado acontecer na renderização,
 * mostra uma tela amigável em vez de deixar a página preta e silenciosa.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { erro: null }

  static getDerivedStateFromError(erro: Error): State {
    return { erro }
  }

  render() {
    if (this.state.erro) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#15151A',
            color: '#fff',
            fontFamily: 'Inter, Arial, sans-serif',
            padding: '24px',
            textAlign: 'center',
          }}
        >
          <p style={{ fontSize: 40, marginBottom: 16 }}>⚠️</p>
          <h1 style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>
            Algo deu errado ao carregar o aplicativo
          </h1>
          <p style={{ fontSize: 13, color: 'rgba(255,255,255,.5)', maxWidth: 420, marginBottom: 20 }}>
            {this.state.erro.message}
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              background: '#FEBC03',
              color: '#1a1a22',
              border: 'none',
              borderRadius: 12,
              padding: '12px 24px',
              fontSize: 14,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Recarregar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
