import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function App() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4 py-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Comuniva</CardTitle>
          <CardDescription>Gestão modular para a igreja local</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted">
            Base web pronta para autenticação e módulo do ministério de louvor.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
