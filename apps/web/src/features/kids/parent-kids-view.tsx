import { AlertTriangle, Baby, Bell, Clock, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatKidsDate, formatKidsTime, getKidsErrorMessage } from './kids-helpers';
import { useMyChildrenCheckinsQuery } from './kids-hooks';

function formatCareItems(care: {
  allergies: string | null;
  medicalNotes: string | null;
  specialNeeds: string | null;
}): string[] {
  const items: string[] = [];
  if (care.allergies) items.push(`Alergia: ${care.allergies}`);
  if (care.medicalNotes) items.push(`Cuidados médicos: ${care.medicalNotes}`);
  if (care.specialNeeds) items.push(`Necessidades especiais: ${care.specialNeeds}`);
  return items;
}

export function ParentKidsView() {
  const checkinsQuery = useMyChildrenCheckinsQuery({
    enabled: true,
    refetchInterval: 15_000,
  });

  if (checkinsQuery.isPending) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted">
          Carregando informações dos seus filhos...
        </CardContent>
      </Card>
    );
  }

  if (checkinsQuery.isError) {
    return (
      <Alert variant="danger" title="Erro ao carregar dados do Infantil">
        {getKidsErrorMessage(
          checkinsQuery.error,
          'Não foi possível consultar a situação dos seus filhos no momento.',
        )}
      </Alert>
    );
  }

  const { activeCheckins, recentCheckouts, children } = checkinsQuery.data;
  const activeChildIds = new Set(activeCheckins.map((c) => c.childPersonId));
  const otherChildren = children.filter((child) => !activeChildIds.has(child.childPersonId));

  return (
    <div className="flex flex-col gap-5">
      {activeCheckins.length > 0 ? (
        <section aria-label="Crianças em sala agora" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Em sala agora</h2>
            <span className="text-xs text-muted">Atualização automática</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {activeCheckins.map((checkin) => {
              const careItems = formatCareItems(checkin.care);
              const showDisplayName =
                checkin.childDisplayName &&
                checkin.childDisplayName.trim().toLowerCase() !==
                  checkin.childFullName.trim().toLowerCase();

              return (
                <Card
                  key={checkin.id}
                  className={
                    checkin.activeAlert
                      ? 'border-2 border-warning-border bg-warning-bg/30'
                      : undefined
                  }
                >
                  <CardContent className="flex flex-col gap-4 pt-5">
                    {checkin.activeAlert ? (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 rounded-lg border border-warning-border bg-warning-bg px-3.5 py-2.5 text-warning"
                      >
                        <Bell className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-sm font-semibold">
                            A equipe do Infantil está chamando você!
                          </p>
                          <p className="text-xs text-ink">{checkin.activeAlert.displayMessage}</p>
                          <p className="text-xs text-muted">
                            Enviado às {formatKidsTime(checkin.activeAlert.triggeredAt)}
                          </p>
                        </div>
                      </div>
                    ) : null}

                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-ink">
                          {checkin.childFullName}
                        </p>
                        {showDisplayName ? (
                          <p className="text-xs text-muted">
                            Chamado(a) de {checkin.childDisplayName}
                          </p>
                        ) : null}
                      </div>
                      <Badge variant="success" dot>
                        Em sala
                      </Badge>
                    </div>

                    <div
                      className={checkin.pickupCode ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-1'}
                    >
                      <div className="flex flex-col justify-center rounded-lg border border-border bg-surface-muted/60 px-3.5 py-2.5">
                        <span className="text-xs font-medium text-muted">Sala</span>
                        <span className="text-base font-semibold text-ink">{checkin.roomName}</span>
                      </div>

                      {checkin.pickupCode ? (
                        <div className="flex flex-col justify-center rounded-lg bg-primary-soft px-3.5 py-2.5">
                          <span className="text-xs font-medium text-primary">
                            Código de retirada
                          </span>
                          <span className="text-2xl font-bold leading-tight tabular-nums text-primary">
                            #{checkin.pickupCode}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-1.5 text-xs text-muted">
                      <p>
                        <strong className="font-semibold text-ink">Culto:</strong>{' '}
                        {checkin.sessionTitle} · {formatKidsDate(checkin.sessionDate)}
                        {checkin.sessionStartTime ? ` às ${checkin.sessionStartTime}` : ''}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Entrada às {formatKidsTime(checkin.checkedInAt)}
                          {checkin.droppedOffByName ? ` por ${checkin.droppedOffByName}` : ''}
                        </span>
                      </p>
                      {checkin.checkinNotes ? (
                        <p>
                          <strong className="font-semibold text-ink">Observação:</strong>{' '}
                          {checkin.checkinNotes}
                        </p>
                      ) : null}
                    </div>

                    {careItems.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {careItems.map((item) => (
                          <Badge key={item} variant="warning">
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            <span>{item}</span>
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    {checkin.pickupCode ? (
                      <p className="border-t border-border pt-2.5 text-xs text-muted">
                        Apresente o código{' '}
                        <strong className="font-semibold text-ink">#{checkin.pickupCode}</strong> na
                        sala ao retirar a criança.
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Baby className="h-5 w-5 text-primary" aria-hidden="true" />
              <CardTitle className="text-base">Nenhuma criança em sala neste momento</CardTitle>
            </div>
            <CardDescription>
              Assim que a equipe do Ministério Infantil realizar o check-in dos seus filhos no
              culto, a sala e o código de retirada aparecerão aqui automaticamente.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {recentCheckouts.length > 0 ? (
        <section aria-label="Retiradas neste culto" className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-ink">Retiradas neste culto</h2>
          <div className="flex flex-col gap-2.5">
            {recentCheckouts.map((checkout) => (
              <Card key={checkout.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink">{checkout.childFullName}</p>
                      <Badge variant="secondary">Retirada</Badge>
                    </div>
                    <p className="text-xs text-muted">
                      {checkout.roomName}
                      {checkout.pickupCode ? ` · Código #${checkout.pickupCode}` : ''}
                      {checkout.checkedOutAt
                        ? ` · Retirada às ${formatKidsTime(checkout.checkedOutAt)}`
                        : ''}
                      {checkout.checkedOutByName ? ` por ${checkout.checkedOutByName}` : ''}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {otherChildren.length > 0 ? (
        <section aria-label="Meus filhos cadastrados" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Meus filhos cadastrados</h2>
            <Link
              to="/profile"
              className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
            >
              Gerenciar filhos e cuidados
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {otherChildren.map((child) => {
              const careItems = formatCareItems(child.care);
              return (
                <Card key={child.childPersonId}>
                  <CardContent className="flex flex-col gap-2 py-4">
                    <p className="text-sm font-semibold text-ink">{child.fullName}</p>
                    {careItems.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {careItems.map((item) => (
                          <Badge key={item} variant="warning">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            <span>{item}</span>
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted">Sem alergias informadas.</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}

      {activeCheckins.length > 0 && otherChildren.length === 0 ? (
        <div>
          <Link
            to="/profile"
            className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
          >
            Gerenciar filhos e cuidados em Meu Perfil
          </Link>
        </div>
      ) : null}
    </div>
  );
}
