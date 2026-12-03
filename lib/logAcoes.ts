// Catálogo das ações registradas em `logs` — usado pela API (filtros) e pela tela de logs (rótulos/cores).
// Ao criar um novo log(..., 'acao', ...), adicione a ação aqui.

export type Categoria = 'notas' | 'importacao' | 'protocolos' | 'usuarios' | 'fazendas'

export const CATEGORIAS: { id: Categoria; label: string }[] = [
  { id: 'notas', label: 'Notas' },
  { id: 'importacao', label: 'Importação' },
  { id: 'protocolos', label: 'Protocolos e lançamentos' },
  { id: 'usuarios', label: 'Usuários' },
  { id: 'fazendas', label: 'Fazendas' },
]

type AcaoInfo = { label: string; categoria: Categoria; cor: string }

export const ACOES: Record<string, AcaoInfo> = {
  nota_importada:        { label: 'Importação de planilha', categoria: 'importacao', cor: 'bg-emerald-500/10 text-emerald-400' },
  nota_importada_xml:    { label: 'Importação automática (XML)', categoria: 'importacao', cor: 'bg-emerald-500/10 text-emerald-400' },
  nota_xml_erro:         { label: 'Erro na importação de XML', categoria: 'importacao', cor: 'bg-amber-500/10 text-amber-400' },
  nota_manual_criada:    { label: 'Nota incluída manualmente', categoria: 'notas', cor: 'bg-emerald-500/10 text-emerald-400' },
  nota_atualizada:       { label: 'Nota editada', categoria: 'notas', cor: 'bg-slate-500/10 text-slate-300' },
  nota_cancelada:        { label: 'Nota cancelada', categoria: 'notas', cor: 'bg-red-500/10 text-red-400' },
  nota_excluida:         { label: 'Nota excluída', categoria: 'notas', cor: 'bg-red-500/10 text-red-400' },
  protocolo_criado:      { label: 'Protocolo criado', categoria: 'protocolos', cor: 'bg-blue-500/10 text-blue-400' },
  protocolo_estornado:   { label: 'Estorno', categoria: 'protocolos', cor: 'bg-orange-500/10 text-orange-400' },
  lancamento_atualizado: { label: 'Lançamento', categoria: 'protocolos', cor: 'bg-purple-500/10 text-purple-400' },
  usuario_criado:        { label: 'Usuário criado', categoria: 'usuarios', cor: 'bg-slate-500/10 text-slate-300' },
  usuario_atualizado:    { label: 'Usuário editado', categoria: 'usuarios', cor: 'bg-slate-500/10 text-slate-300' },
  fazenda_criada:        { label: 'Fazenda criada', categoria: 'fazendas', cor: 'bg-teal-500/10 text-teal-400' },
  fazenda_atualizada:    { label: 'Fazenda editada', categoria: 'fazendas', cor: 'bg-teal-500/10 text-teal-400' },
  fazenda_excluida:      { label: 'Fazenda excluída', categoria: 'fazendas', cor: 'bg-red-500/10 text-red-400' },
}

export function acoesDaCategoria(categoria: string): string[] {
  return Object.entries(ACOES).filter(([, a]) => a.categoria === categoria).map(([k]) => k)
}

export function labelAcao(acao: string): string {
  return ACOES[acao]?.label ?? acao
}
