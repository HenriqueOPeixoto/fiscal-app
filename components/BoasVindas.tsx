'use client'

import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import Modal, { ModalConfirm } from '@/components/ui/Modal'
import { useTema } from '@/components/ThemeToggle'

// Pra anunciar outra versão no futuro, basta trocar o sufixo da versão
const VERSAO = 'v2-nova-interface'
const storageKey = (userId: string) => `novidade-vista:${VERSAO}:${userId}`

type Item = { titulo: string; texto: string; perfis?: string[] }

const NOVIDADES: Item[] = [
  {
    titulo: 'Tema claro',
    texto: 'Prefere fundo claro? Use o botão "Tema claro" na barra lateral, logo acima de "Sair". A escolha fica salva.',
  },
  {
    titulo: 'Protocolar mais rápido',
    texto: 'Selecione várias notas para aplicar forma de pagamento, fazenda ou vencimento a todas de uma vez. Cada nota mostra quando há alterações ainda não salvas.',
    perfis: ['compras', 'admin'],
  },
  {
    titulo: '"Marcar como cancelada" mudou de lugar',
    texto: 'Agora fica no menu ⋯ no fim de cada nota, na tela Protocolar.',
    perfis: ['compras', 'admin'],
  },
  {
    titulo: 'Tabelas mais fáceis de ler',
    texto: 'Em Lançamentos e Relatório, a coluna da NF fica fixa ao rolar a tabela para o lado.',
    perfis: ['fiscal', 'admin'],
  },
  {
    titulo: 'Dashboard com atalhos',
    texto: 'Clique nos cards do Dashboard para abrir as notas correspondentes já filtradas.',
  },
  {
    titulo: 'Avisos mais claros',
    texto: 'Confirmações e erros aparecem no canto inferior direito da tela. Se algo falhar, você fica sabendo.',
  },
]

export default function BoasVindas() {
  const { data: session } = useSession()
  const userId = (session?.user as any)?.id as string | undefined
  const perfil = (session?.user as any)?.perfil as string | undefined
  const [aberto, setAberto] = useState(false)
  const [tema, alternarTema] = useTema()

  useEffect(() => {
    if (!userId) return
    try {
      if (!localStorage.getItem(storageKey(userId))) setAberto(true)
    } catch {}
  }, [userId])

  if (!aberto || !userId) return null

  function fechar() {
    setAberto(false)
    try { localStorage.setItem(storageKey(userId!), '1') } catch {}
  }

  const itens = NOVIDADES.filter(i => !i.perfis || (perfil && i.perfis.includes(perfil)))
  const primeiroNome = session?.user?.name?.split(' ')[0]

  return (
    <Modal
      onClose={fechar}
      size="max-w-lg"
      footer={<>
        <button
          onClick={alternarTema}
          className="mr-auto text-xs text-slate-400 hover:text-white underline"
        >
          {tema === 'claro' ? 'Voltar ao tema escuro' : 'Experimentar o tema claro'}
        </button>
        <ModalConfirm onClick={fechar} autoFocus>Começar</ModalConfirm>
      </>}
    >
      <span className="self-start text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-medium">
        Nova versão
      </span>
      <h2 className="text-lg font-semibold text-white mt-3">
        {primeiroNome ? `Olá, ${primeiroNome}! ` : ''}O sistema está de cara nova
      </h2>
      <p className="text-sm text-slate-400 mt-1 mb-5">
        Fizemos algumas melhorias para deixar o dia a dia mais simples. Veja o que mudou:
      </p>
      <ul className="space-y-3.5">
        {itens.map(item => (
          <li key={item.titulo} className="flex gap-3">
            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">{item.titulo}</p>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{item.texto}</p>
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
