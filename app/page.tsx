import { AppProvider } from '@/components/AppContext';
import AppShell from '@/components/AppShell';

export default function HomePage() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
