import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { client } from '@/lib/db'
import { acoesDaCategoria } from '@/lib/logAcoes'

const PAGE_SIZE_PADRAO = 50
const PAGE_SIZE_MAX = 200
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/

/** Dia seguinte em 'YYYY-MM-DD' (para o filtro "até" incluir o dia inteiro) */
function diaSeguinte(data: string): string {
  const [y, m, d] = data.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, c => '\\' + c)
}

/**
 * GET /api/logs
 *   inicio, fim   YYYY-MM-DD (inclusive)
 *   categoria     notas | importacao | protocolos | usuarios | fazendas
 *   acao          ação específica (tem precedência sobre categoria)
 *   usuario       id do usuário
 *   q             texto livre na descrição ou no nome do usuário — várias palavras: todas precisam aparecer
 *   pagina, pageSize
 */
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session || (session.user as any).perfil !== 'admin') {
    return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
  }

  const sp = new URL(req.url).searchParams
  const inicio = sp.get('inicio') ?? ''
  const fim = sp.get('fim') ?? ''
  const categoria = sp.get('categoria') ?? ''
  const acao = sp.get('acao') ?? ''
  const usuario = sp.get('usuario') ?? ''
  const q = (sp.get('q') ?? '').trim()

  const where: string[] = []
  const args: unknown[] = []

  // criado_em é TEXT 'YYYY-MM-DD HH24:MI:SS' — comparar strings preserva a ordem cronológica
  if (DATA_RE.test(inicio)) { where.push('criado_em >= ?'); args.push(inicio) }
  if (DATA_RE.test(fim)) { where.push('criado_em < ?'); args.push(diaSeguinte(fim)) }

  if (acao) {
    where.push('acao = ?')
    args.push(acao)
  } else if (categoria) {
    const acoes = acoesDaCategoria(categoria)
    if (acoes.length) {
      where.push(`acao IN (${acoes.map(() => '?').join(', ')})`)
      args.push(...acoes)
    }
  }

  if (usuario) { where.push('usuario_id = ?'); args.push(usuario) }

  for (const palavra of q.split(/\s+/).filter(Boolean).slice(0, 8)) {
    where.push(`(descricao ILIKE ? ESCAPE '\\' OR usuario_nome ILIKE ? ESCAPE '\\')`)
    const like = `%${escapeLike(palavra)}%`
    args.push(like, like)
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const pageSize = Math.min(PAGE_SIZE_MAX, Math.max(1, Number(sp.get('pageSize')) || PAGE_SIZE_PADRAO))
  const pagina = Math.max(1, Number(sp.get('pagina')) || 1)

  const [dados, total, usuarios] = await Promise.all([
    client.execute({
      sql: `SELECT id, criado_em, usuario_id, usuario_nome, acao, descricao FROM logs ${whereSql}
            ORDER BY criado_em DESC, id LIMIT ${pageSize} OFFSET ${(pagina - 1) * pageSize}`,
      args,
    }),
    client.execute({ sql: `SELECT COUNT(*)::int AS total FROM logs ${whereSql}`, args }),
    // Usuários que aparecem nos logs (para o filtro), com o nome mais recente de cada um
    client.execute(`
      SELECT DISTINCT ON (usuario_id) usuario_id AS id, usuario_nome AS nome
      FROM logs ORDER BY usuario_id, criado_em DESC
    `),
  ])

  return NextResponse.json({
    rows: dados.rows,
    total: (total.rows[0] as any)?.total ?? 0,
    pagina,
    pageSize,
    usuarios: (usuarios.rows as any[]).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')),
  })
}
