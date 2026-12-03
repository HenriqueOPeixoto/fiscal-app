// fetch com tratamento padronizado de erro: lança Error com mensagem legível

export async function apiFetch<T = any>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, init)
  } catch {
    throw new Error('Falha de conexão com o servidor')
  }

  const text = await res.text()
  let data: any = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    throw new Error(data?.error || `Erro ${res.status} ao comunicar com o servidor`)
  }
  return data as T
}

export function jsonBody(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

export function errMsg(e: unknown, fallback = 'Erro inesperado'): string {
  return e instanceof Error && e.message ? e.message : fallback
}
