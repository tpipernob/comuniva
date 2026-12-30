import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getPublicAppOrigin } from '@/lib/env';

export function PrivacyPolicyPage() {
  const publicOrigin = getPublicAppOrigin('https://comuniva.vercel.app');
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-8">
      <Card className="w-full max-w-2xl">
        <CardHeader className="gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-fg"
            >
              C
            </span>
            <div>
              <CardTitle>Política de Privacidade</CardTitle>
              <CardDescription>Comuniva — Igreja Missionária de Paranavaí</CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 text-sm leading-relaxed text-ink">
          <p className="text-xs text-muted">
            Última atualização: 18 de dezembro de 2026 · Aplicação:{' '}
            <span className="font-medium text-ink">{publicOrigin}</span>
          </p>

          <section className="flex flex-col gap-1.5">
            <h2 className="text-base font-semibold text-ink">1. Dados coletados</h2>
            <p>
              Para viabilizar o acesso e a organização das escalas do Ministério de Louvor da Igreja
              Missionária de Paranavaí, o Comuniva coleta apenas os dados necessários ao cadastro e
              à operação ministerial:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-muted">
              <li>
                <span className="font-medium text-ink">Autenticação:</span> nome, endereço de e-mail
                e foto de perfil (quando fornecida pelo login com Google, Microsoft ou informada via
                Magic Link/OTP).
              </li>
              <li>
                <span className="font-medium text-ink">Perfil e ministério:</span> apelido de
                exibição, telefone de contato, gênero vocal, funções/instrumentos e
                indisponibilidades ou preferências de escala.
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-1.5">
            <h2 className="text-base font-semibold text-ink">2. Finalidade de uso</h2>
            <p>
              Os dados são utilizados exclusivamente para autenticação segura dos membros,
              administração de pessoas vinculadas à igreja, geração e publicação de escalas de
              cultos e organização do repertório musical. Não vendemos, alugamos nem compartilhamos
              dados pessoais com terceiros para fins comerciais ou publicitários.
            </p>
          </section>

          <section className="flex flex-col gap-1.5">
            <h2 className="text-base font-semibold text-ink">3. Armazenamento e segurança</h2>
            <p>
              As informações são trafegadas exclusivamente via HTTPS e armazenadas com controle de
              acesso baseado em papéis (<code className="text-xs">ADMIN</code>,{' '}
              <code className="text-xs">ADMIN</code> e <code className="text-xs">MEMBER</code>) na
              infraestrutura de hospedagem utilizada pelo sistema (Supabase, Vercel e Render), com
              Row Level Security (RLS) habilitado no banco de dados.
            </p>
          </section>

          <section className="flex flex-col gap-1.5">
            <h2 className="text-base font-semibold text-ink">
              4. Direitos do titular (LGPD) e contato
            </h2>
            <p>
              Em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você pode
              atualizar seus dados diretamente na tela <strong>Meu Perfil</strong> ou solicitar
              acesso, correção ou exclusão da sua conta e dados pessoais entrando em contato com a
              liderança pelo e-mail{' '}
              <a
                href="mailto:tiagopiperno@gmail.com"
                className="font-medium text-primary underline underline-offset-2"
              >
                tiagopiperno@gmail.com
              </a>
              .
            </p>
          </section>

          <div className="border-t border-border pt-4">
            <Link
              to="/login"
              className="text-sm font-medium text-primary underline underline-offset-4 hover:opacity-80"
            >
              ← Voltar para o login
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
