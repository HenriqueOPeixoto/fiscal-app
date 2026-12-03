import type { Metadata } from 'next'
import './globals.css'
import { Providers } from './providers'
import { THEME_INIT_SCRIPT } from '@/components/ThemeToggle'

export const metadata: Metadata = {
  title: 'Protocolo Fiscal',
  description: 'Sistema de protocolo de notas fiscais',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: a classe "light" é aplicada pelo script abaixo antes da hidratação
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-slate-950 font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
