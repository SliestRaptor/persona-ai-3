// "Testar chave": lista os modelos da conta, que não gasta geração nenhuma.

import { cabecalhos as cabClaude } from './claude';
import { cabecalhos as cabOpenAI } from './openai';
import { erroDeHttp, fetchComPrazo, lerCorpoDeErro } from './erros';
import { ErroIA, type Lado } from './tipos';

const URLS: Record<Exclude<Lado, 'local'>, string> = {
  claude: 'https://api.anthropic.com/v1/models?limit=1',
  openai: 'https://api.openai.com/v1/models',
};

export interface ResultadoDoTeste {
  ok: boolean;
  mensagem: string;
}

export async function testarChave(lado: Exclude<Lado, 'local'>, chave: string, fetchImpl?: typeof fetch): Promise<ResultadoDoTeste> {
  const limpa = chave.trim();
  if (!limpa) return { ok: false, mensagem: 'Cole a chave primeiro.' };
  const casa = lado === 'claude' ? 'Anthropic' : 'OpenAI';
  if (lado === 'claude' && !limpa.startsWith('sk-ant-')) return { ok: false, mensagem: 'Chave da Anthropic começa com sk-ant-.' };
  if (lado === 'openai' && (!limpa.startsWith('sk-') || limpa.startsWith('sk-ant-'))) return { ok: false, mensagem: 'Chave da OpenAI começa com sk-.' };
  try {
    const resp = await fetchComPrazo(
      URLS[lado],
      { method: 'GET', headers: lado === 'claude' ? cabClaude(limpa) : cabOpenAI(limpa) },
      { nome: casa, lado, prazoMs: 15000, fetchImpl },
    );
    if (!resp.ok) throw erroDeHttp(lado, resp.status, await lerCorpoDeErro(resp));
    return { ok: true, mensagem: `Chave da ${casa} funcionando.` };
  } catch (e) {
    return { ok: false, mensagem: e instanceof ErroIA ? e.message : `Não consegui testar a chave da ${casa}.` };
  }
}
