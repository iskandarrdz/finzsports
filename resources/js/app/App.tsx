import { RouterProvider } from 'react-router';
import { router } from './routes';
import { useLang } from './i18n';

export default function App() {
  // Re-render every page in the new language when it is changed (components/LanguageToggle.tsx)
  const lang = useLang();
  return <RouterProvider key={lang} router={router} />;
}
