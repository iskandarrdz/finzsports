import { RouterProvider } from 'react-router';
import { router } from './routes';
import { useLang } from './i18n';

export default function App() {
  // Re-render every page in the new language when it is changed on the Settings page
  const lang = useLang();
  return <RouterProvider key={lang} router={router} />;
}
